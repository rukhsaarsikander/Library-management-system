<?php

namespace App\Http\Controllers;

use App\Models\Admin;
use App\Models\BookCopy;
use App\Models\Borrowing;
use App\Models\User;
use App\Services\ActivityLogger;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class BorrowingController extends Controller
{
    // GET: Fetch all borrowing records
    public function index(Request $request): JsonResponse
    {
        $account = $request->user();
        $isAdmin = $account instanceof Admin || ($account instanceof User && $account->role === 'admin');

        $query = Borrowing::with(['bookCopy.book', 'borrower:id,full_name,email']);

        if ($isAdmin) {
            if ($request->filled('status')) {
                $query->where('status', $request->query('status'));
            }
            if ($request->filled('user_id')) {
                $query->where('user_id', $request->query('user_id'));
            }
        } else {
            $query->where('user_id', $account->getKey());
        }

        $borrowings = $query
            ->orderByDesc('id')
            ->paginate(min(max((int) $request->query('per_page', 15), 1), 100));

        return response()->json($borrowings);
    }

    // POST: Create a borrowing record
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'user_id' => 'required|integer|exists:users,id',
            'copy_id' => 'required|integer|exists:book_copies,id',
            'due_date' => 'required|date|after_or_equal:today',
        ]);

        $issuer = $request->user();
        $issuerId = $this->staffUserId($issuer);
        if (! $issuerId) {
            throw ValidationException::withMessages([
                'issued_by' => 'A staff account in the users table is required to issue books.',
            ]);
        }

        $borrowing = DB::transaction(function () use ($validated, $issuerId) {
            $copy = BookCopy::where('id', $validated['copy_id'])
                ->lockForUpdate()
                ->firstOrFail();

            if ($copy->status !== 'available') {
                throw ValidationException::withMessages([
                    'copy_id' => 'This book copy is not available for borrowing.',
                ]);
            }

            $borrowing = Borrowing::create([
                'user_id' => $validated['user_id'],
                'copy_id' => $validated['copy_id'],
                'issued_by' => $issuerId,
                'borrowed_at' => now(),
                'due_date' => $validated['due_date'],
                'status' => 'borrowed',
            ]);

            $copyOldStatus = $copy->status;
            $copy->update([
                'status' => 'borrowed',
            ]);

            app(ActivityLogger::class)->log(
                'Borrowings',
                'created',
                "Borrowing #{$borrowing->id} was created.",
                $borrowing,
                null,
                $borrowing->only(['copy_id', 'due_date', 'status'])
            );
            app(ActivityLogger::class)->log(
                'Book Copies',
                'status_changed',
                "Book copy #{$copy->id} status changed during borrowing #{$borrowing->id}.",
                $copy,
                ['status' => $copyOldStatus],
                ['status' => $copy->status]
            );

            return $borrowing;
        });

        return response()->json([
            'message' => 'Book borrowed successfully!',
            'borrowing' => $borrowing,
        ], 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $account = $request->user();
        $isAdmin = $account instanceof Admin || ($account instanceof User && $account->role === 'admin');
        $validated = $request->validate([
            'status' => $isAdmin ? 'required|in:returned,lost' : 'required|in:returned',
            'copy_status' => $isAdmin ? 'sometimes|nullable|in:available,damaged,maintenance' : 'prohibited',
        ]);

        $receiverId = $isAdmin ? $this->staffUserId($account) : null;
        if ($isAdmin && ! $receiverId) {
            throw ValidationException::withMessages([
                'returned_to' => 'A staff account in the users table is required to process returns.',
            ]);
        }

        $borrowing = DB::transaction(function () use ($id, $validated, $receiverId, $isAdmin, $account): Borrowing {
            $borrowing = Borrowing::whereKey($id)
                ->lockForUpdate()
                ->firstOrFail();

            if (! $isAdmin && $borrowing->user_id !== $account->getKey()) {
                throw new AuthorizationException('You can only return books borrowed by your account.');
            }

            if ($borrowing->status !== 'borrowed') {
                throw ValidationException::withMessages([
                    'status' => 'This borrowing record has already been completed.',
                ]);
            }

            $copy = BookCopy::whereKey($borrowing->copy_id)
                ->lockForUpdate()
                ->firstOrFail();
            $oldBorrowingValues = $borrowing->only(['copy_id', 'due_date', 'status']);
            $oldCopyStatus = $copy->status;

            $borrowing->update([
                'status' => $validated['status'],
                'returned_to' => $validated['status'] === 'returned' && $isAdmin ? $receiverId : null,
                'returned_at' => now(),
            ]);
            $copy->update([
                'status' => $validated['status'] === 'lost'
                    ? 'lost'
                    : ($validated['copy_status'] ?? 'available'),
            ]);

            $borrowing = $borrowing->fresh();
            app(ActivityLogger::class)->log(
                'Borrowings',
                'status_changed',
                "Borrowing #{$borrowing->id} status changed to {$borrowing->status}.",
                $borrowing,
                $oldBorrowingValues,
                $borrowing->only(['copy_id', 'due_date', 'status'])
            );
            app(ActivityLogger::class)->log(
                'Book Copies',
                'status_changed',
                "Book copy #{$copy->id} status changed during borrowing #{$borrowing->id}.",
                $copy,
                ['status' => $oldCopyStatus],
                ['status' => $copy->status]
            );

            return $borrowing;
        });

        return response()->json([
            'message' => 'Borrowing record updated successfully!',
            'borrowing' => $borrowing,
        ]);
    }

    private function staffUserId(Admin|User $account): ?int
    {
        if ($account instanceof User) {
            return $account->getKey();
        }

        return User::where('email', $account->email)
            ->where('role', 'admin')
            ->value('id');
    }
}
