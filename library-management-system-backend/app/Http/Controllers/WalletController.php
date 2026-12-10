<?php

namespace App\Http\Controllers;

use App\Models\Admin;
use App\Models\User;
use App\Models\WalletTransaction;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class WalletController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        $account = $request->user();

        if (! $account instanceof User) {
            return response()->json([
                'wallet_balance' => '0.00',
                'transactions' => [
                    'data' => [],
                    'current_page' => 1,
                    'last_page' => 1,
                    'total' => 0,
                ],
            ]);
        }

        $transactions = WalletTransaction::with(['fine.borrowing.bookCopy.book:id,title'])
            ->where('user_id', $account->getKey())
            ->orderByDesc('id')
            ->paginate(min(max((int) $request->query('per_page', 15), 1), 100));

        return response()->json([
            'wallet_balance' => number_format((float) ($account->wallet_balance ?? 0), 2, '.', ''),
            'transactions' => $transactions,
        ]);
    }

    public function forUser(Request $request, int $userId): JsonResponse
    {
        $user = User::findOrFail($userId);

        $transactions = WalletTransaction::with(['fine.borrowing.bookCopy.book:id,title'])
            ->where('user_id', $user->id)
            ->orderByDesc('id')
            ->paginate(min(max((int) $request->query('per_page', 15), 1), 100));

        return response()->json([
            'user' => [
                'id' => $user->id,
                'full_name' => $user->full_name,
                'email' => $user->email,
                'wallet_balance' => number_format((float) ($user->wallet_balance ?? 0), 2, '.', ''),
            ],
            'wallet_balance' => number_format((float) ($user->wallet_balance ?? 0), 2, '.', ''),
            'transactions' => $transactions,
        ]);
    }
}
