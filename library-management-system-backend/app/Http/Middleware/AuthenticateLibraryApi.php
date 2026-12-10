<?php

namespace App\Http\Middleware;

use App\Models\Admin;
use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

class AuthenticateLibraryApi
{
    public function handle(Request $request, Closure $next): Response
    {
        $type = $request->session()->get('library_auth_type');
        $id = $request->session()->get('library_auth_id');

        $user = match ($type) {
            'admin' => Admin::find($id),
            'member' => User::find($id),
            default => null,
        };

        if (! $user) {
            $request->session()->forget(['library_auth_type', 'library_auth_id']);

            return response()->json(['message' => 'Unauthenticated.'], 401);
        }

        Auth::setUser($user);

        return $next($request);
    }
}
