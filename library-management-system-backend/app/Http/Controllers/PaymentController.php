<?php

namespace App\Http\Controllers;

use App\Models\Fine;
use App\Models\Payment;
use App\Services\FinePaymentService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PaymentController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $payments = Payment::with([
            'fine.user:id,full_name,email,wallet_balance',
            'receiver:id,full_name,email',
        ])
            ->when($request->filled('fine_id'), fn ($query) => $query->where('fine_id', $request->query('fine_id')))
            ->when($request->filled('from'), fn ($query) => $query->whereDate('paid_at', '>=', $request->query('from')))
            ->when($request->filled('to'), fn ($query) => $query->whereDate('paid_at', '<=', $request->query('to')))
            ->orderByDesc('paid_at')
            ->orderByDesc('id')
            ->paginate(min(max((int) $request->query('per_page', 15), 1), 100));

        return response()->json($payments);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'fine_id' => 'required|integer|exists:fines,id',
            'amount' => 'nullable|numeric|min:0',
            'use_wallet' => 'sometimes|boolean',
            'payment_method' => 'nullable|in:cash,bank_transfer,online,wallet',
            'transaction_reference' => 'nullable|string|max:100',
        ]);

        $fine = Fine::findOrFail($validated['fine_id']);
        $account = $request->user();

        $result = app(FinePaymentService::class)->process($fine, $validated, $account, true);

        return response()->json([
            'message' => 'Payment recorded successfully.',
            ...$result,
        ], 201);
    }
}
