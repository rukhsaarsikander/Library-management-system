<?php

namespace App\Http\Controllers;

use App\Models\Admin;
use App\Models\Book;
use App\Models\BookCopy;
use App\Models\Borrowing;
use App\Models\Reservation;
use App\Models\User;
use App\Services\ActivityLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class ReservationController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $account = $request->user();
        $isAdmin = $this->isAdmin($account);

        $reservations = Reservation::with(['user:id,full_name,email', 'book:id,title,isbn'])
            ->when($request->filled('status'), fn ($query) => $query->where('status', $request->query('status')))
            ->when(! $isAdmin, fn ($query) => $query->where('user_id', $account->getKey()))
            ->when($isAdmin && $request->filled('user_id'), fn ($query) => $query->where('user_id', $request->query('user_id')))
            ->orderByDesc('id')
            ->paginate(min(max((int) $request->query('per_page', 15), 1), 100));

        return response()->json($reservations);
    }

    public function store(Request $request): JsonResponse
    {
        $account = $request->user();
        $isAdmin = $this->isAdmin($account);
        $validated = $request->validate([
            'user_id' => $isAdmin ? 'required|integer|exists:users,id' : 'prohibited',
            'book_id' => 'required|integer|exists:books,id',
        ]);
        $userId = $isAdmin ? $validated['user_id'] : $account->getKey();

        $reservation = DB::transaction(function () use ($validated, $userId): Reservation {
            Book::whereKey($validated['book_id'])->lockForUpdate()->firstOrFail();

            $hasAvailableCopy = BookCopy::where('book_id', $validated['book_id'])
                ->where('status', 'available')
                ->exists();

            if (! $hasAvailableCopy) {
                throw ValidationException::withMessages([
                    'book_id' => 'This book has no available copies to request.',
                ]);
            }

            $alreadyReserved = Reservation::where('user_id', $userId)
                ->where('book_id', $validated['book_id'])
                ->where('status', 'pending')
                ->exists();

            if ($alreadyReserved) {
                throw ValidationException::withMessages([
                    'book_id' => 'This user already has a pending reservation for this book.',
                ]);
            }

            $reservation = Reservation::create([
                'user_id' => $userId,
                'book_id' => $validated['book_id'],
                'reserved_at' => now(),
                'status' => 'pending',
            ]);

            app(ActivityLogger::class)->log(
                'Reservations',
                'created',
                "Reservation #{$reservation->id} was created.",
                $reservation,
                null,
                $reservation->only(['book_id', 'status', 'reserved_at'])
            );

            return $reservation;
        });

        return response()->json([
            'message' => 'Reservation created successfully.',
            'reservation' => $reservation->load(['user:id,full_name,email', 'book:id,title,isbn']),
        ], 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'status' => 'required|in:fulfilled,cancelled,expired',
            'copy_id' => 'required_if:status,fulfilled|nullable|integer|exists:book_copies,id',
            'due_date' => 'required_if:status,fulfilled|nullable|date|after_or_equal:today',
        ]);

        $actor = $request->user();
        $issuerId = null;
        if ($validated['status'] === 'fulfilled') {
            $issuerId = $actor instanceof User
                ? $actor->getKey()
                : User::where('email', $actor->email)->where('role', 'admin')->value('id');

            if (! $issuerId) {
                throw ValidationException::withMessages([
                    'issued_by' => 'This Admin account has no matching staff record to record the book issue.',
                ]);
            }
        }

        [$reservation, $borrowing] = DB::transaction(function () use ($id, $validated, $issuerId): array {
            $reservation = Reservation::whereKey($id)->lockForUpdate()->firstOrFail();

            if ($reservation->status !== 'pending') {
                throw ValidationException::withMessages([
                    'status' => 'Only pending requests can be updated.',
                ]);
            }

            $borrowing = null;
            $oldCopyStatus = null;
            if ($validated['status'] === 'fulfilled') {
                $copy = BookCopy::whereKey($validated['copy_id'])->lockForUpdate()->firstOrFail();

                if ($copy->book_id !== $reservation->book_id || $copy->status !== 'available') {
                    throw ValidationException::withMessages([
                        'copy_id' => 'Choose an available copy of the requested book.',
                    ]);
                }

                $borrowing = Borrowing::create([
                    'user_id' => $reservation->user_id,
                    'copy_id' => $copy->id,
                    'issued_by' => $issuerId,
                    'borrowed_at' => now(),
                    'due_date' => $validated['due_date'],
                    'status' => 'borrowed',
                ]);
                $oldCopyStatus = $copy->status;
                $copy->update(['status' => 'borrowed']);
            }

            $oldReservationStatus = $reservation->status;
            $reservation->update(['status' => $validated['status']]);

            $reservation = $reservation->fresh()->load(['user:id,full_name,email', 'book:id,title,isbn']);
            app(ActivityLogger::class)->log(
                'Reservations',
                'status_changed',
                "Reservation #{$reservation->id} status changed to {$reservation->status}.",
                $reservation,
                ['status' => $oldReservationStatus],
                ['status' => $reservation->status]
            );

            if ($borrowing) {
                app(ActivityLogger::class)->log(
                    'Borrowings',
                    'created',
                    "Borrowing #{$borrowing->id} was created from reservation #{$reservation->id}.",
                    $borrowing,
                    null,
                    $borrowing->only(['copy_id', 'due_date', 'status'])
                );
                app(ActivityLogger::class)->log(
                    'Book Copies',
                    'status_changed',
                    "Book copy #{$borrowing->copy_id} status changed during reservation #{$reservation->id}.",
                    BookCopy::findOrFail($borrowing->copy_id),
                    ['status' => $oldCopyStatus],
                    ['status' => 'borrowed']
                );
            }

            return [$reservation, $borrowing];
        });

        return response()->json([
            'message' => $borrowing ? 'Request accepted and book issued successfully.' : 'Request updated successfully.',
            'reservation' => $reservation,
            'borrowing' => $borrowing,
        ]);
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $reservation = Reservation::findOrFail($id);
        $account = $request->user();

        if ($reservation->status !== 'pending') {
            throw ValidationException::withMessages([
                'status' => 'Only pending reservations can be cancelled.',
            ]);
        }

        if (! $this->isAdmin($account) && $reservation->user_id !== $account->getKey()) {
            return response()->json(['message' => 'You are not authorized to cancel this request.'], 403);
        }

        $oldStatus = $reservation->status;
        $reservation->update(['status' => 'cancelled']);

        app(ActivityLogger::class)->log(
            'Reservations',
            'status_changed',
            "Reservation #{$reservation->id} was cancelled.",
            $reservation,
            ['status' => $oldStatus],
            ['status' => $reservation->status]
        );

        return response()->json(['message' => 'Request cancelled successfully.']);
    }

    private function isAdmin(Admin|User $account): bool
    {
        return $account instanceof Admin || $account->role === 'admin';
    }
}
