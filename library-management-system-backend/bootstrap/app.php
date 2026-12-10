<?php

use App\Http\Middleware\AuthenticateLibraryApi;
use App\Http\Middleware\LogLibraryActivity;
use App\Http\Middleware\RequireLibraryRole;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->appendToGroup('api', LogLibraryActivity::class);
        $middleware->alias([
            'library.auth' => AuthenticateLibraryApi::class,
            'library.role' => RequireLibraryRole::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        //
    })->create();
