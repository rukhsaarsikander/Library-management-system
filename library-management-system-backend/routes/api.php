<?php

use App\Http\Controllers\AuthController;
use App\Http\Controllers\AuthorController;
use App\Http\Controllers\BookController;
use App\Http\Controllers\BookCopyController;
use App\Http\Controllers\BorrowingController;
use App\Http\Controllers\CategoryController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\FineController;
use App\Http\Controllers\LocationController;
use App\Http\Controllers\PasswordResetController;
use App\Http\Controllers\PaymentController;
use App\Http\Controllers\ReportController;
use App\Http\Controllers\ReservationController;
use App\Http\Controllers\UserController;
use App\Http\Controllers\WalletController;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\ActivityLogController;

Route::middleware('web')->group(function (): void {
    Route::get('/auth/csrf', [AuthController::class, 'csrfToken']);
    Route::get('/auth/captcha', [AuthController::class, 'captchaImage'])
    ->middleware('throttle:30,1');
    Route::post('/auth/register', [AuthController::class, 'register']);
    Route::post('/auth/login', [AuthController::class, 'login'])->middleware('throttle:login');
    Route::post('/auth/forgot-password', [PasswordResetController::class, 'send'])
        ->middleware('throttle:5,1');
    Route::post('/auth/reset-password', [PasswordResetController::class, 'reset'])
        ->middleware('throttle:10,1');

    Route::get('/locations/{level}', [LocationController::class, 'index'])
        ->whereIn('level', ['provinces', 'divisions', 'districts', 'tehsils']);

    Route::middleware('library.auth')->group(function (): void {
        Route::post('/auth/logout', [AuthController::class, 'logout']);
        Route::get( '/auth/me', [AuthController::class, 'me']);
        Route::put('/auth/profile', [AuthController::class, 'updateProfile']);

        Route::get('/dashboard', [DashboardController::class, 'index']);
        Route::get('/books', [BookController::class, 'index']);
        Route::get('/books/{id}', [BookController::class, 'show']);
        Route::get('/categories', [CategoryController::class, 'index']);
        Route::get('/authors', [AuthorController::class, 'index']);
        Route::get('/book-copies', [BookCopyController::class, 'index']);
        Route::get('/borrowings', [BorrowingController::class, 'index']);
        Route::put('/borrowings/{borrowing}', [BorrowingController::class, 'update']);
        Route::get('/reservations', [ReservationController::class, 'index']);
        Route::post('/reservations', [ReservationController::class, 'store']);
        Route::delete('/reservations/{id}', [ReservationController::class, 'destroy']);
        Route::get('/fines', [FineController::class, 'index']);
        Route::post('/fines/{id}/pay', [FineController::class, 'pay']);
        Route::get('/wallet', [WalletController::class, 'show']);

        Route::middleware('library.role:admin')->group(function (): void {
            Route::post('/books', [BookController::class, 'store']);
            Route::put('/books/{id}', [BookController::class, 'update']);
            Route::delete('/books/{id}', [BookController::class, 'destroy']);

            Route::apiResource('categories', CategoryController::class)->only(['store', 'update', 'destroy']);
            Route::apiResource('authors', AuthorController::class)->only(['store', 'update', 'destroy']);
            Route::apiResource('book-copies', BookCopyController::class)->only(['store', 'update', 'destroy']);
            Route::apiResource('borrowings', BorrowingController::class)->only(['store']);
            Route::put('/reservations/{id}', [ReservationController::class, 'update']);

            Route::get('/users', [UserController::class, 'index']);
            Route::post('/users', [UserController::class, 'store']);
            Route::get('/users/{id}', [UserController::class, 'show']);
            Route::put('/users/{id}', [UserController::class, 'update']);
            Route::delete('/users/{id}', [UserController::class, 'destroy']);
            Route::get('/users/{userId}/fines', [FineController::class, 'forUser']);
            Route::get('/users/{userId}/wallet', [WalletController::class, 'forUser']);
            Route::get('/administrators', [UserController::class, 'administrators']);
            Route::put('/administrators/{id}', [UserController::class, 'updateAdministrator']);

            Route::post('/fines/generate', [FineController::class, 'generate']);
            Route::get('/payments', [PaymentController::class, 'index']);
            Route::post('/payments', [PaymentController::class, 'store']);

            Route::get('/reports/{report}', [ReportController::class, 'show']);
            Route::get('/activity-logs', [ActivityLogController::class, 'index']);

        });
    });
});
