<?php

namespace App\Providers;

use App\Models\Admin;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Str;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        ResetPassword::createUrlUsing(function ($notifiable, string $token): string {
            return rtrim((string) config('app.frontend_url'), '/')
                .'/reset-password?'
                .http_build_query([
                    'token' => $token,
                    'email' => $notifiable->getEmailForPasswordReset(),
                    'account_type' => $notifiable instanceof Admin ? 'admin' : 'member',
                ], '', '&', PHP_QUERY_RFC3986);
        });

        RateLimiter::for('login', function (Request $request): array {
            $email = Str::lower(trim((string) $request->input('email')));
            $ip = (string) $request->ip();

            return [
                Limit::perMinute(10)->by('login-email:'.hash('sha256', $email)),
                Limit::perMinute(30)->by('login-ip:'.hash('sha256', $ip)),
            ];
        });
    }
}
