<?php

namespace App\Http\Controllers;

use App\Models\Admin;
use App\Models\Author;
use App\Models\Book;
use App\Models\BookCopy;
use App\Models\Borrowing;
use App\Models\Category;
use App\Models\Fine;
use App\Models\Payment;
use App\Models\Reservation;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DashboardController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $account = $request->user();
        $isAdmin = $account instanceof Admin || ($account instanceof User && $account->role === 'admin');

        if (! $isAdmin && $account instanceof User) {
            $userId = $account->getKey();
            $activeBorrowings = Borrowing::where('user_id', $userId)->where('status', 'borrowed');
            $overdueBorrowings = (clone $activeBorrowings)->whereDate('due_date', '<', now()->toDateString());

            return response()->json([
                'stats' => [
                    'total_books' => Book::count(),
                    'total_book_copies' => BookCopy::count(),
                    'available_copies' => BookCopy::where('status', 'available')->count(),
                    'active_borrowings' => $activeBorrowings->count(),
                    'overdue_borrowings' => $overdueBorrowings->count(),
                    'total_reservations' => Reservation::where('user_id', $userId)->count(),
                    'outstanding_fines' => (float) Fine::where('user_id', $userId)
                        ->whereNotIn('status', ['paid', 'waived'])
                        ->selectRaw('COALESCE(SUM(amount - paid_amount), 0) as outstanding')
                        ->value('outstanding'),
                    'wallet_balance' => (float) ($account->wallet_balance ?? 0),
                ],
                'activity' => [],
                'recent_borrowings' => Borrowing::with([
                    'borrower:id,full_name',
                    'bookCopy.book:id,title',
                ])->where('user_id', $userId)->orderByDesc('borrowed_at')->limit(6)->get(),
                'overdue_borrowings' => Borrowing::with([
                    'borrower:id,full_name',
                    'bookCopy.book:id,title',
                ])->where('user_id', $userId)
                    ->where('status', 'borrowed')
                    ->whereDate('due_date', '<', now()->toDateString())
                    ->orderBy('due_date')
                    ->limit(6)
                    ->get(),
                'recent_payments' => [],
            ]);
        }

        $start = now()->subDays(6)->startOfDay();
        $end = now()->endOfDay();
        $borrowingsByDay = Borrowing::whereBetween('borrowed_at', [$start, $end])
            ->get(['borrowed_at'])
            ->groupBy(fn (Borrowing $borrowing) => Carbon::parse($borrowing->borrowed_at)->toDateString());
        $paymentsByDay = Payment::whereBetween('paid_at', [$start, $end])
            ->get(['paid_at', 'amount'])
            ->groupBy(fn (Payment $payment) => Carbon::parse($payment->paid_at)->toDateString());
        $activity = collect(range(6, 0))->map(function (int $offset) use ($borrowingsByDay, $paymentsByDay): array {
            $date = now()->subDays($offset)->toDateString();

            return [
                'date' => $date,
                'borrowings' => $borrowingsByDay->get($date, collect())->count(),
                'payments' => (float) $paymentsByDay->get($date, collect())->sum(
                    fn (Payment $payment) => (float) $payment->amount
                ),
            ];
        });

        return response()->json([
            'stats' => [
                'total_books' => Book::count(),
                'total_book_copies' => BookCopy::count(),
                'available_copies' => BookCopy::where('status', 'available')->count(),
                'borrowed_copies' => BookCopy::where('status', 'borrowed')->count(),
                'total_users' => User::count(),
                'total_authors' => Author::count(),
                'total_categories' => Category::count(),
                'active_borrowings' => Borrowing::where('status', 'borrowed')->count(),
                'overdue_borrowings' => Borrowing::where('status', 'borrowed')
                    ->whereDate('due_date', '<', now()->toDateString())
                    ->count(),
                'total_reservations' => Reservation::count(),
                'total_fines' => (float) Fine::sum('amount'),
                'outstanding_fines' => (float) Fine::whereNotIn('status', ['paid', 'waived'])
                    ->selectRaw('COALESCE(SUM(amount - paid_amount), 0) as outstanding')
                    ->value('outstanding'),
                'total_payments_collected' => (float) Payment::sum('amount'),
            ],
            'activity' => $activity,
            'recent_borrowings' => Borrowing::with([
                'borrower:id,full_name',
                'bookCopy.book:id,title',
            ])->orderByDesc('borrowed_at')->limit(8)->get(),
            'overdue_borrowings' => Borrowing::with([
                'borrower:id,full_name',
                'bookCopy.book:id,title',
            ])->where('status', 'borrowed')
                ->whereDate('due_date', '<', now()->toDateString())
                ->orderBy('due_date')
                ->limit(8)
                ->get(),
            'recent_payments' => Payment::with('fine.user:id,full_name')
                ->orderByDesc('paid_at')
                ->limit(8)
                ->get(),
        ]);
    }
}
