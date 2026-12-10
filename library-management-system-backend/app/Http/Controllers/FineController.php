<?php

namespace App\Http\Controllers;

use App\Models\Admin;
use App\Models\Borrowing;
use App\Models\Fine;
use App\Models\User;
use App\Services\ActivityLogger;
use App\Services\FinePaymentService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class FineController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $account = $request->user();
        $isAdmin = $account instanceof Admin || ($account instanceof User && $account->role === 'admin');

        $fines = Fine::with([
            'user:id,full_name,email,wallet_balance',
            'borrowing.bookCopy.book:id,title,isbn',
            'payments',
        ])
            ->when(! $isAdmin, fn ($query) => $query->where('user_id', $account->getKey()))
            ->when($isAdmin && $request->filled('user_id'), fn ($query) => $query->where('user_id', $request->query('user_id')))
            ->when($isAdmin && $request->filled('status'), fn ($query) => $query->where('status', $request->query('status')))
            ->when($isAdmin && $request->filled('from'), fn ($query) => $query->whereDate('created_at', '>=', $request->query('from')))
            ->when($isAdmin && $request->filled('to'), fn ($query) => $query->whereDate('created_at', '<=', $request->query('to')))
            ->orderByDesc('id')
            ->paginate(min(max((int) $request->query('per_page', 15), 1), 100));

        return response()->json($fines);
    }

    public function forUser(int $userId): JsonResponse
    {
        return response()->json(
            Fine::with(['borrowing.bookCopy.book:id,title,isbn', 'payments'])
                ->where('user_id', $userId)
                ->orderByDesc('id')
                ->get()
        );
    }

    public function pay(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'amount' => 'nullable|numeric|min:0',
            'use_wallet' => 'sometimes|boolean',
            'payment_method' => 'nullable|in:online,bank_transfer,wallet',
            'transaction_reference' => 'nullable|string|max:100',
        ]);

        $fine = Fine::findOrFail($id);
        $account = $request->user();

        $result = app(FinePaymentService::class)->process($fine, $validated, $account, false);

        return response()->json([
            'message' => 'Fine payment submitted successfully.',
            ...$result,
        ], 201);
    }

    public function generate(): JsonResponse
    {
        $dailyRateCents = (int) round((float) config('library.daily_fine_rate') * 100);
        if ($dailyRateCents < 0) {
            throw new \LogicException('The configured daily fine rate cannot be negative.');
        }

        $created = 0;
        $updated = 0;

        DB::transaction(function () use ($dailyRateCents, &$created, &$updated): void {
            Borrowing::query()
                ->whereIn('status', ['borrowed', 'returned'])
                ->whereDate('due_date', '<', now()->toDateString())
                ->orderBy('id')
                ->chunkById(100, function ($borrowings) use ($dailyRateCents, &$created, &$updated): void {
                    foreach ($borrowings as $borrowingSummary) {
                        $borrowing = Borrowing::whereKey($borrowingSummary->id)
                            ->lockForUpdate()
                            ->firstOrFail();
                        $dueDate = Carbon::parse($borrowing->due_date)->startOfDay();
                        $endDate = $borrowing->status === 'returned' && $borrowing->returned_at
                            ? Carbon::parse($borrowing->returned_at)->startOfDay()
                            : now()->startOfDay();

                        if (! $endDate->gt($dueDate) || $dailyRateCents <= 0) {
                            continue;
                        }

                        $overdueDays = (int) $dueDate->diffInDays($endDate);
                        $amountCents = $overdueDays * $dailyRateCents;
                        $fine = Fine::where('borrowing_id', $borrowing->id)->lockForUpdate()->first();

                        if ($fine && $fine->status === 'waived') {
                            continue;
                        }

                        $paidCents = (int) round((float) ($fine->paid_amount ?? 0) * 100);
                        $amountCents = max($amountCents, $paidCents);
                        $status = $paidCents >= $amountCents
                            ? 'paid'
                            : ($paidCents > 0 ? 'partially_paid' : 'unpaid');
                        $attributes = [
                            'user_id' => $borrowing->user_id,
                            'amount' => number_format($amountCents / 100, 2, '.', ''),
                            'paid_amount' => number_format($paidCents / 100, 2, '.', ''),
                            'fine_reason' => "Overdue book ({$overdueDays} days)",
                            'status' => $status,
                        ];

                        if ($fine) {
                            $oldValues = $fine->only(['amount', 'paid_amount', 'status']);
                            $fine->update($attributes);
                            $updated++;

                            $newValues = $fine->only(['amount', 'paid_amount', 'status']);
                            if ($oldValues !== $newValues) {
                                $action = $oldValues['status'] !== $newValues['status']
                                    ? 'status_changed'
                                    : 'updated';
                                app(ActivityLogger::class)->log(
                                    'Fines',
                                    $action,
                                    "Fine #{$fine->id} was recalculated.",
                                    $fine,
                                    $oldValues,
                                    $newValues
                                );
                            }
                        } else {
                            $fine = Fine::create([
                                ...$attributes,
                                'borrowing_id' => $borrowing->id,
                            ]);
                            $created++;

                            app(ActivityLogger::class)->log(
                                'Fines',
                                'created',
                                "Fine #{$fine->id} was generated.",
                                $fine,
                                null,
                                $fine->only(['amount', 'paid_amount', 'status'])
                            );
                        }
                    }
                });
        });

        return response()->json([
            'message' => 'Overdue fines generated successfully.',
            'created' => $created,
            'updated' => $updated,
            'daily_rate' => number_format($dailyRateCents / 100, 2, '.', ''),
        ]);
    }
}
