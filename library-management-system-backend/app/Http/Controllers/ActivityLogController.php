<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use App\Models\Admin;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ActivityLogController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'module' => 'nullable|string|max:100',
            'action' => 'nullable|string|max:100',
            'search' => 'nullable|string|max:150',
            'from' => 'nullable|date',
            'to' => 'nullable|date|after_or_equal:from',
            'per_page' => 'nullable|integer|min:1|max:100',
        ]);

        $query = ActivityLog::with(['causer', 'subject'])
            ->orderByDesc('created_at');

        // Filter by module
        if (!empty($validated['module'])) {
            $query->where('module', $validated['module']);
        }

        // Filter by action
        if (!empty($validated['action'])) {
            $query->where('action', $validated['action']);
        }

        // Filter by date range
        if (!empty($validated['from'])) {
            $query->whereDate('created_at', '>=', $validated['from']);
        }

        if (!empty($validated['to'])) {
            $query->whereDate('created_at', '<=', $validated['to']);
        }

        // Search activity description and actor details
        if (!empty($validated['search'])) {
            $search = $validated['search'];

            $query->where(function ($q) use ($search) {
                $q->where('description', 'like', "%{$search}%")
                    ->orWhere('module', 'like', "%{$search}%")
                    ->orWhere('action', 'like', "%{$search}%")
                    ->orWhereHasMorph(
                        'causer',
                        [Admin::class, User::class],
                        function ($actorQuery) use ($search) {
                            $actorQuery->where('full_name', 'like', "%{$search}%")
                                ->orWhere('email', 'like', "%{$search}%");
                        }
                    );
            });
        }

        $activities = $query->paginate(
            $validated['per_page'] ?? 15
        );

        // Format actor information for React
        $activities->getCollection()->transform(function ($activity) {
            $actor = $activity->causer;

            $activity->causer_name = $actor?->full_name ?? 'Unknown';
            $activity->causer_role = $actor instanceof Admin
                ? 'Admin'
                : ($actor instanceof User
                    ? ($actor->role === 'admin' ? 'Admin' : 'Member')
                    : 'Unknown');

            $activity->unsetRelation('causer');
            $activity->unsetRelation('subject');        

            return $activity;
        });

        return response()->json($activities);
    }
}
