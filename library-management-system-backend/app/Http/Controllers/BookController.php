<?php

namespace App\Http\Controllers;

use App\Rules\EnglishWords;
use App\Models\Book;
use App\Models\Reservation;
use App\Services\ActivityLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class BookController extends Controller
{
    // Get all books
    public function index(): JsonResponse
    {
        return response()->json(
            Book::with(['category', 'authors'])
                ->withCount('copies')
                ->withCount([
                    'copies as available_copies_count' =>
                        fn ($query) => $query->where('status', 'available')
                ])
                ->orderByDesc('id')
                ->get()
        );
    }

    // Get individual book details
    public function show($id): JsonResponse
    {
        return response()->json(
            Book::with(['category', 'authors', 'copies'])->findOrFail($id)
        );
    }

    // Add a new book
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'title' => ['required', 'string', 'max:200', new EnglishWords],
            'category_id' => 'required|integer|exists:categories,id',
            'isbn' => 'nullable|string|max:20|unique:books,isbn',
            'publisher' => ['nullable', 'string', 'max:150', new EnglishWords],
            'publication_year' => 'nullable|integer',
            'edition' => 'nullable|string|max:50',
            'language' => 'nullable|string|max:50',
            'description' => 'nullable|string',
            'author_ids' => 'sometimes|array',
            'author_ids.*' => 'integer|distinct|exists:authors,id',
            'cover_image' => 'nullable|image|mimes:jpg,jpeg,png,webp|max:2048',
        ]);

        $authorIds = $validated['author_ids'] ?? null;
        unset($validated['author_ids']);

        // Store uploaded cover image
        if ($request->hasFile('cover_image')) {
            $validated['cover_image'] = $request->file('cover_image')
                ->store('books/covers', 'public');
        }

        $book = Book::create($validated);

        if ($authorIds !== null) {
            $book->authors()->sync($authorIds);
        }

        $book->load(['category', 'authors']);

        // Record activity
        app(ActivityLogger::class)->log(
            'Books',
            'created',
            "Book '{$book->title}' was created.",
            $book,
            null,
            [
                'title' => $book->title,
                'isbn' => $book->isbn,
                'category_id' => $book->category_id,
                'author_ids' => $book->authors->pluck('id')->all(),
            ]
        );

        return response()->json([
            'message' => 'Book added successfully!',
            'book' => $book,
        ], 201);
    }

    // Update an existing book
    public function update(Request $request, $id): JsonResponse
    {
        $book = Book::findOrFail($id);

        $validated = $request->validate([
            'title' => ['sometimes', 'required', 'string', 'max:200', new EnglishWords],
            'category_id' => 'sometimes|required|integer|exists:categories,id',
            'isbn' => 'sometimes|nullable|string|max:20|unique:books,isbn,' . $id,
            'publisher' => ['sometimes', 'nullable', 'string', 'max:150', new EnglishWords],
            'publication_year' => 'sometimes|nullable|integer',
            'edition' => 'sometimes|nullable|string|max:50',
            'language' => 'sometimes|nullable|string|max:50',
            'description' => 'sometimes|nullable|string',
            'author_ids' => 'sometimes|array',
            'author_ids.*' => 'integer|distinct|exists:authors,id',
            'cover_image' => 'nullable|image|mimes:jpg,jpeg,png,webp|max:2048',
            'remove_cover_image' => 'sometimes|boolean',
        ]);

        $authorIds = $validated['author_ids'] ?? null;
        unset($validated['author_ids']);

        $removeCover = $request->boolean('remove_cover_image');
        unset($validated['remove_cover_image']);

        // Capture old values before updating
        $oldValues = $book->only([
            'title',
            'isbn',
            'category_id',
            'publisher',
            'publication_year',
            'edition',
            'language',
            'cover_image',
        ]);

        $oldValues['author_ids'] = $book->authors()->pluck('authors.id')->all();

        $oldCover = $book->cover_image;
        $newCover = null;

        // Store replacement image
        if ($request->hasFile('cover_image')) {
            $newCover = $request->file('cover_image')
                ->store('books/covers', 'public');

            $validated['cover_image'] = $newCover;
        } elseif ($removeCover) {
            $validated['cover_image'] = null;
        }

        try {
            $book->update($validated);

            if ($authorIds !== null) {
                $book->authors()->sync($authorIds);
            }
        } catch (\Throwable $exception) {
            // Remove newly uploaded file if database update fails
            if ($newCover) {
                Storage::disk('public')->delete($newCover);
            }

            throw $exception;
        }

        // Delete old image only after successful update
        if ($oldCover && ($newCover || $removeCover)) {
            Storage::disk('public')->delete($oldCover);
        }

        $book = $book->fresh()->load(['category', 'authors']);

        // Capture new values after updating
        $newValues = $book->only([
            'title',
            'isbn',
            'category_id',
            'publisher',
            'publication_year',
            'edition',
            'language',
            'cover_image',
        ]);

        $newValues['author_ids'] = $book->authors->pluck('id')->all();

        // Record activity
        app(ActivityLogger::class)->log(
            'Books',
            'updated',
            "Book '{$book->title}' was updated.",
            $book,
            $oldValues,
            $newValues
        );

        return response()->json([
            'message' => 'Book updated successfully!',
            'book' => $book,
        ]);
    }

    // Delete an existing book
    public function destroy($id): JsonResponse
    {
        $book = Book::findOrFail($id);

        if (
            $book->copies()->exists() ||
            Reservation::where('book_id', $book->id)->exists()
        ) {
            return response()->json([
                'message' => 'This book cannot be deleted while copies or reservations exist.',
            ], 409);
        }

        // Capture book details before deletion
        $oldValues = $book->only([
            'title',
            'isbn',
            'category_id',
            'publisher',
            'publication_year',
            'edition',
            'language',
        ]);

        $oldValues['author_ids'] = $book->authors()->pluck('authors.id')->all();

        $oldCover = $book->cover_image;
        $bookTitle = $book->title;

        $book->delete();

        // Record activity after successful deletion
        app(ActivityLogger::class)->log(
            'Books',
            'deleted',
            "Book '{$bookTitle}' was deleted.",
            $book,
            $oldValues,
            null
        );

        // Delete cover after successful book deletion
        if ($oldCover) {
            Storage::disk('public')->delete($oldCover);
        }

        return response()->json([
            'message' => 'Book deleted successfully!',
        ]);
    }
}
