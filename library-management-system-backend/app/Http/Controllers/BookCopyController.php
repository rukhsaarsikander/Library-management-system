<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use App\Models\BookCopy;
use App\Models\Borrowing;
use App\Services\ActivityLogger;

class BookCopyController extends Controller
{
    // GET: Fetch all book copies
    public function index(): JsonResponse
    {
        $copies = BookCopy::with('book')->get();

        return response()->json($copies);
    }

    // POST: Add a new book copy
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'book_id' => 'required|integer|exists:books,id',
            'accession_number' => 'required|string|max:50|unique:book_copies,accession_number',
            'status' => 'sometimes|in:available,borrowed,lost,damaged,maintenance',
        ]);

        $copy = BookCopy::create($validated);

        app(ActivityLogger::class)->log(
            'Book Copies',
            'created',
            "Book copy #{$copy->id} was created.",
            $copy,
            null,
            $copy->only(['book_id', 'accession_number', 'status'])
        );

        return response()->json([
            'message' => 'Book copy created successfully!',
            'copy' => $copy
        ], 201);
    }

    // PUT: Update a book copy
    public function update(Request $request, $id): JsonResponse
    {
        $copy = BookCopy::findOrFail($id);

        $validated = $request->validate([
            'book_id' => 'sometimes|required|integer|exists:books,id',
            'accession_number' => 'sometimes|required|string|max:50|unique:book_copies,accession_number,' . $id,
            'status' => 'sometimes|required|in:available,borrowed,lost,damaged,maintenance',
        ]);

        if (
            isset($validated['status'])
            && $validated['status'] === 'borrowed'
            && $copy->status !== 'borrowed'
        ) {
            return response()->json([
                'message' => 'Use the borrowing workflow to mark a copy as borrowed.',
            ], 409);
        }

        if (
            isset($validated['status'])
            && $copy->status === 'borrowed'
            && $validated['status'] !== 'borrowed'
            && Borrowing::where('copy_id', $copy->id)->where('status', 'borrowed')->exists()
        ) {
            return response()->json([
                'message' => 'Process the active borrowing before changing this copy status.',
            ], 409);
        }

        $oldValues = $copy->only(['book_id', 'accession_number', 'status']);
        $copy->update($validated);

        $action = array_key_exists('status', $validated) && $oldValues['status'] !== $copy->status
            ? 'status_changed'
            : 'updated';
        app(ActivityLogger::class)->log(
            'Book Copies',
            $action,
            "Book copy #{$copy->id} was updated.",
            $copy,
            $oldValues,
            $copy->only(['book_id', 'accession_number', 'status'])
        );

        return response()->json([
            'message' => 'Book copy updated successfully!',
            'copy' => $copy
        ]);
    }

    // DELETE: Delete a book copy
    public function destroy($id): JsonResponse
    {
        $copy = BookCopy::findOrFail($id);

        if (Borrowing::where('copy_id', $copy->id)->exists()) {
            return response()->json([
                'message' => 'This copy cannot be deleted because it has borrowing history.',
            ], 409);
        }

        $oldValues = $copy->only(['book_id', 'accession_number', 'status']);
        $copyId = $copy->id;
        $copy->delete();

        app(ActivityLogger::class)->log(
            'Book Copies',
            'deleted',
            "Book copy #{$copyId} was deleted.",
            $copy,
            $oldValues
        );

        return response()->json([
            'message' => 'Book copy deleted successfully!'
        ]);
    }
}
