<?php

namespace App\Http\Controllers;

use App\Rules\EnglishWords;
use App\Models\Category;
use App\Services\ActivityLogger;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;

class CategoryController extends Controller
{
    // Get all categories
    public function index(): JsonResponse
    {
        return response()->json(Category::all());
    }

    // Add a category
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:100', 'unique:categories,name', new EnglishWords],
            'description' => 'nullable|string',
        ]);

        $category = Category::create($validated);

        app(ActivityLogger::class)->log(
            'Categories',
            'created',
            "Category #{$category->id} was created.",
            $category,
            null,
            $category->only(['name'])
        );

        return response()->json([
            'message' => 'Category added successfully!',
            'category' => $category
        ], 201);
    }

    // Update an existing category
    public function update(Request $request, $id): JsonResponse
    {
        $category = Category::findOrFail($id);

        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:100', 'unique:categories,name,'.$id, new EnglishWords],
            'description' => 'nullable|string',
        ]);

        $oldValues = $category->only(['name']);
        $category->update($validated);

        app(ActivityLogger::class)->log(
            'Categories',
            'updated',
            "Category #{$category->id} was updated.",
            $category,
            $oldValues,
            $category->only(['name'])
        );

        return response()->json([
            'message' => 'Category updated successfully!',
            'category' => $category
        ]);
    }
    
    // Delete an existing category
    public function destroy($id): JsonResponse
    {
        $category = Category::findOrFail($id);

        if ($category->books()->exists()) {
            return response()->json([
                'message' => 'This category cannot be deleted while books are assigned to it.',
            ], 409);
        }

        $oldValues = $category->only(['name']);
        $categoryId = $category->id;
        $category->delete();

        app(ActivityLogger::class)->log(
            'Categories',
            'deleted',
            "Category #{$categoryId} was deleted.",
            $category,
            $oldValues
        );

        return response()->json([
            'message' => 'Category deleted successfully!'
        ]);
    }

}
