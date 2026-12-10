<?php

namespace App\Http\Controllers;

use App\Models\Book;
use App\Models\BookCopy;
use App\Models\Borrowing;
use App\Models\Fine;
use App\Models\Payment;
use App\Models\User;
use Barryvdh\DomPDF\Facade\Pdf;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class ReportController extends Controller
{
    public function show(Request $request, string $report)
    {
        $filters = $request->validate([
            'from' => 'nullable|date',
            'to' => 'nullable|date',
            'per_page' => 'nullable|integer|min:1|max:100',
            'format' => 'sometimes|in:json,pdf',
        ]);

        if (
            !empty($filters['from'])
            && !empty($filters['to'])
            && Carbon::parse($filters['to'])->lt(Carbon::parse($filters['from']))
        ) {
            throw ValidationException::withMessages([
                'to' => 'The end date must be on or after the start date.',
            ]);
        }

        if ($report === 'library-summary') {
            $data = $this->librarySummaryData();

            if (($filters['format'] ?? 'pdf') === 'json') {
                return response()->json($data);
            }

            return $this->downloadLibrarySummary($data);
        }

        // Existing JSON reports
        $query = match ($report) {
            'books' => Book::with(['category:id,name', 'authors:id,name'])
                ->withCount('copies'),

            'borrowings' => Borrowing::with([
                'borrower:id,full_name,email',
                'bookCopy.book:id,title,isbn'
            ]),

            'overdue' => Borrowing::with([
                'borrower:id,full_name,email',
                'bookCopy.book:id,title,isbn'
            ])
                ->where('status', 'borrowed')
                ->whereDate('due_date', '<', now()->toDateString()),

            'users' => User::query(),

            'fines' => Fine::with([
                'user:id,full_name,email',
                'borrowing.bookCopy.book:id,title,isbn'
            ]),

            'payments' => Payment::with([
                'fine.user:id,full_name,email',
                'receiver:id,full_name,email'
            ]),

            default => null,
        };

        if (!$query) {
            throw ValidationException::withMessages([
                'report' => 'Unsupported report. Use books, borrowings, overdue, users, fines, payments, or library-summary.',
            ]);
        }

        $dateColumn = match ($report) {
            'books', 'users' => 'created_at',
            'borrowings' => 'borrowed_at',
            'overdue' => 'due_date',
            'fines' => 'created_at',
            'payments' => 'paid_at',
        };

        $query->when(
            isset($filters['from']),
            fn (Builder $builder) => $builder->whereDate($dateColumn, '>=', $filters['from'])
        )->when(
            isset($filters['to']),
            fn (Builder $builder) => $builder->whereDate($dateColumn, '<=', $filters['to'])
        );

        $query->orderByDesc('id');

        return response()->json(
            $query->paginate($filters['per_page'] ?? 50)
        );
    }

    private function librarySummaryData(): array
    {
        $today = now()->toDateString();
        $fineTotals = Fine::query()
            ->selectRaw(
                'COUNT(*) as fine_count,
                COALESCE(SUM(amount), 0) as total_fines,
                COALESCE(SUM(paid_amount), 0) as paid_fines,
                COALESCE(SUM(CASE
                    WHEN status = ? THEN 0
                    WHEN amount > paid_amount THEN amount - paid_amount
                    ELSE 0
                END), 0) as outstanding_fines',
                ['waived']
            )
            ->first();
        $paymentMethods = Payment::query()
            ->select('payment_method')
            ->selectRaw('COUNT(*) as payment_count, COALESCE(SUM(amount), 0) as total_amount')
            ->groupBy('payment_method')
            ->orderBy('payment_method')
            ->get();

        $recentBorrowings = Borrowing::with([
            'borrower:id,full_name',
            'bookCopy.book:id,title',
        ])
            ->orderByDesc('borrowed_at')
            ->limit(15)
            ->get();
        $overdueRecords = Borrowing::with([
            'borrower:id,full_name',
            'bookCopy.book:id,title',
        ])
            ->where('status', 'borrowed')
            ->whereDate('due_date', '<', $today)
            ->orderBy('due_date')
            ->get();

        return [
            'generatedAt' => now(),
            'totalTitles' => Book::count(),
            'totalCopies' => BookCopy::count(),
            'availableCopies' => BookCopy::where('status', 'available')->count(),
            'borrowedCopies' => BookCopy::where('status', 'borrowed')->count(),
            'totalBorrowings' => Borrowing::count(),
            'activeBorrowings' => Borrowing::where('status', 'borrowed')->count(),
            'overdueBorrowings' => $overdueRecords->count(),
            'recentBorrowings' => $recentBorrowings,
            'overdueRecords' => $overdueRecords,
            'fineCount' => (int) $fineTotals->fine_count,
            'totalFines' => (float) $fineTotals->total_fines,
            'paidFines' => (float) $fineTotals->paid_fines,
            'outstandingFines' => (float) $fineTotals->outstanding_fines,
            'paymentCount' => Payment::count(),
            'totalPayments' => (float) Payment::sum('amount'),
            'paymentMethods' => $paymentMethods,
        ];
    }

    private function downloadLibrarySummary(array $data)
    {
        $pdf = Pdf::loadView('reports.library-summary', $data)
            ->setPaper('a4', 'landscape');

        return $pdf->download('library-management-summary.pdf');
    }
}
