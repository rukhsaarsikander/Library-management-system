<?php

namespace App\Http\Middleware;

use App\Models\Admin;
use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

class LogLibraryActivity
{
    public function handle(Request $request, Closure $next): Response
    {
        try {
            $response = $next($request);
        } catch (Throwable $exception) {
            Log::error('Library API request failed', [
                ...$this->context($request),
                'exception_class' => $exception::class,
            ]);

            throw $exception;
        }

        $status = $response->getStatusCode();
        $context = [...$this->context($request), 'status' => $status];

        if (in_array($status, [401, 403, 429], true)) {
            Log::warning('Library API request rejected', $context);
        } elseif ($status >= 500) {
            Log::error('Library API request failed', $context);
        } elseif (in_array($request->method(), ['POST', 'PUT', 'PATCH', 'DELETE'], true) || $context['actor_role'] === 'admin') {
            Log::info('Library API activity', $context);
        }

        return $response;
    }

    private function context(Request $request): array
    {
        $actor = $request->user();
        $role = $actor instanceof Admin || ($actor instanceof User && $actor->role === 'admin')
            ? 'admin'
            : ($actor instanceof User ? 'member' : null);

        return [
            'method' => $request->method(),
            'route' => $request->route()?->uri() ?? $request->path(),
            'actor_id' => $actor?->getAuthIdentifier(),
            'actor_role' => $role,
            'actor_type' => $actor instanceof Admin ? 'administrator' : ($actor instanceof User ? 'member' : null),
        ];
    }
}
