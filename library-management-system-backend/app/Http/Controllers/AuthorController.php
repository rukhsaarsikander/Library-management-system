<?php

namespace App\Http\Controllers;

use App\Rules\EnglishWords;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use App\Models\Author;
use App\Services\ActivityLogger;

class AuthorController extends Controller
{
    // GET: Fetch all authors
    public function index(): JsonResponse
    {
        $authors = Author::with('books:id,title,isbn')->orderBy('name')->get();

        return response()->json($authors);
    }

    // POST: Create a new author
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:150', new EnglishWords],
            'biography' => 'nullable|string',
        ]);

        $author = Author::create($validated);

        app(ActivityLogger::class)->log(
            'Authors',
            'created',
            "Author #{$author->id} was created.",
            $author,
            null,
            $author->only(['name'])
        );

        return response()->json([
            'message' => 'Author created successfully!',
            'author' => $author
        ], 201);
    }

    // PUT: Update an existing author
    public function update(Request $request, $id): JsonResponse
    {
        $author = Author::findOrFail($id);

        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:150', new EnglishWords],
            'biography' => 'nullable|string',
        ]);

        $oldValues = $author->only(['name']);
        $author->update($validated);

        app(ActivityLogger::class)->log(
            'Authors',
            'updated',
            "Author #{$author->id} was updated.",
            $author,
            $oldValues,
            $author->only(['name'])
        );

        return response()->json([
            'message' => 'Author updated successfully!',
            'author' => $author
        ]);
    }

    // DELETE: Delete an author
    public function destroy($id): JsonResponse
    {
        $author = Author::findOrFail($id);

        if ($author->books()->exists()) {
            return response()->json([
                'message' => 'Remove this author from assigned books before deleting the author.',
            ], 409);
        }

        $oldValues = $author->only(['name']);
        $authorId = $author->id;
        $author->delete();

        app(ActivityLogger::class)->log(
            'Authors',
            'deleted',
            "Author #{$authorId} was deleted.",
            $author,
            $oldValues
        );

        return response()->json([
            'message' => 'Author deleted successfully!'
        ]);
    }
}
