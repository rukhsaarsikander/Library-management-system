<?php

namespace App\Http\Controllers;

use App\Models\Admin;
use App\Models\User;
use Illuminate\Auth\Events\PasswordReset;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;

class PasswordResetController extends Controller
{
    public function send(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'email' => 'required|email|max:150',
            'account_type' => 'required|in:member,admin',
        ]);

        $status = Password::broker($this->brokerFor($validated['account_type']))
            ->sendResetLink(['email' => $validated['email']]);

        if ($status === Password::RESET_THROTTLED) {
            return response()->json([
                'message' => 'A reset link was recently requested. Please wait before trying again.',
            ], 429);
        }

        return response()->json([
            'message' => 'If an account matches that email, a password reset link will be sent.',
        ]);
    }

    public function reset(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'email' => 'required|email|max:150',
            'account_type' => 'required|in:member,admin',
            'token' => 'required|string',
            'password' => 'required|string|min:8|confirmed',
        ]);

        $status = Password::broker($this->brokerFor($validated['account_type']))
            ->reset(
                [
                    'email' => $validated['email'],
                    'token' => $validated['token'],
                    'password' => $validated['password'],
                    'password_confirmation' => $request->input('password_confirmation'),
                ],
                function (User|Admin $account, string $password): void {
                    $account->forceFill([
                        'password_hash' => Hash::make($password),
                    ])->save();

                    event(new PasswordReset($account));
                }
            );

        if ($status === Password::PASSWORD_RESET) {
            return response()->json([
                'message' => 'Your password has been reset. You can now sign in.',
            ]);
        }

        return response()->json([
            'message' => 'This password reset link is invalid or has expired. Request a new one.',
        ], 422);
    }

    private function brokerFor(string $accountType): string
    {
        return $accountType === 'admin' ? 'admins' : 'users';
    }
}
