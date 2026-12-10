<?php

namespace App\Services;

use App\Models\Admin;
use App\Models\Fine;
use App\Models\Payment;
use App\Models\User;
use App\Models\WalletTransaction;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class FinePaymentService
{
    /**
     * Process a fine payment (admin-received or member self-service) with wallet support.
     *
     * @param  array{amount?: float|int|string|null, payment_method?: string|null, transaction_reference?: string|null, use_wallet?: bool}  $input
     * @return array{payment: Payment, fine: Fine, wallet_balance: string, wallet_used: string, wallet_credited: string}
     */
    public function process(Fine $fineRecord, array $input, User|Admin $actor, bool $isAdmin): array
    {
        $receiverId = null;
        if ($isAdmin) {
            $receiverId = $this->resolveStaffUserId($actor);
            if (! $receiverId) {
                throw ValidationException::withMessages([
                    'received_by' => 'A staff account in the users table is required to record payments.',
                ]);
            }
        }

        return DB::transaction(function () use ($fineRecord, $input, $actor, $isAdmin, $receiverId): array {
            $fine = Fine::whereKey($fineRecord->id)->lockForUpdate()->firstOrFail();

            if (! $isAdmin && $fine->user_id !== $actor->getKey()) {
                throw new AuthorizationException('You can only pay fines belonging to your account.');
            }

            if ($fine->status === 'waived') {
                throw ValidationException::withMessages([
                    'fine_id' => 'Payments cannot be recorded against a waived fine.',
                ]);
            }

            $member = User::whereKey($fine->user_id)->lockForUpdate()->firstOrFail();

            $fineAmountCents = (int) round((float) $fine->amount * 100);
            $paidAmountCents = (int) round((float) $fine->paid_amount * 100);
            $outstandingCents = max(0, $fineAmountCents - $paidAmountCents);

            if ($outstandingCents <= 0 || $fine->status === 'paid') {
                throw ValidationException::withMessages([
                    'fine_id' => 'This fine has already been fully paid.',
                ]);
            }

            $useWallet = (bool) ($input['use_wallet'] ?? false);
            $sentCents = (int) round((float) ($input['amount'] ?? 0) * 100);

            if ($sentCents < 0) {
                throw ValidationException::withMessages([
                    'amount' => 'Payment amount cannot be negative.',
                ]);
            }

            $walletBalanceCents = (int) round((float) ($member->wallet_balance ?? 0) * 100);
            $walletUsedCents = $useWallet ? min($walletBalanceCents, $outstandingCents) : 0;
            $remainingAfterWalletCents = $outstandingCents - $walletUsedCents;

            if (($walletUsedCents + $sentCents) <= 0) {
                throw ValidationException::withMessages([
                    'amount' => $useWallet
                        ? 'Wallet balance is $0.00. Please enter a payment amount greater than zero.'
                        : 'Please enter a payment amount greater than zero.',
                ]);
            }

            $appliedFromSentCents = min($sentCents, $remainingAfterWalletCents);
            $totalAppliedToFineCents = $walletUsedCents + $appliedFromSentCents;
            $extraToWalletCents = max(0, $sentCents - $appliedFromSentCents);

            $paymentMethod = $sentCents > 0
                ? (string) ($input['payment_method'] ?: ($isAdmin ? 'cash' : 'online'))
                : 'wallet';

            if ($sentCents > 0 && $paymentMethod === 'wallet') {
                throw ValidationException::withMessages([
                    'payment_method' => 'Please select a payment method for the money being sent.',
                ]);
            }

            $oldFineValues = $fine->only(['amount', 'paid_amount', 'status']);

            $payment = Payment::create([
                'fine_id' => $fine->id,
                'received_by' => $receiverId,
                'amount' => number_format($totalAppliedToFineCents / 100, 2, '.', ''),
                'wallet_used' => number_format($walletUsedCents / 100, 2, '.', ''),
                'wallet_credited' => number_format($extraToWalletCents / 100, 2, '.', ''),
                'payment_method' => $paymentMethod,
                'transaction_reference' => $input['transaction_reference'] ?? null,
                'paid_at' => now(),
            ]);

            $newPaidAmountCents = $paidAmountCents + $totalAppliedToFineCents;
            $newStatus = $newPaidAmountCents >= $fineAmountCents ? 'paid' : 'partially_paid';

            $fine->update([
                'paid_amount' => number_format($newPaidAmountCents / 100, 2, '.', ''),
                'status' => $newStatus,
            ]);

            $runningWalletCents = $walletBalanceCents;
            $walletActorId = $isAdmin ? $receiverId : $member->id;

            if ($walletUsedCents > 0) {
                $runningWalletCents -= $walletUsedCents;
                WalletTransaction::create([
                    'user_id' => $member->id,
                    'fine_id' => $fine->id,
                    'payment_id' => $payment->id,
                    'type' => 'debit',
                    'amount' => number_format($walletUsedCents / 100, 2, '.', ''),
                    'balance_after' => number_format($runningWalletCents / 100, 2, '.', ''),
                    'description' => "Used wallet balance toward fine #{$fine->id}",
                    'created_by' => $walletActorId,
                    'created_at' => now(),
                ]);
            }

            if ($extraToWalletCents > 0) {
                $runningWalletCents += $extraToWalletCents;
                WalletTransaction::create([
                    'user_id' => $member->id,
                    'fine_id' => $fine->id,
                    'payment_id' => $payment->id,
                    'type' => 'credit',
                    'amount' => number_format($extraToWalletCents / 100, 2, '.', ''),
                    'balance_after' => number_format($runningWalletCents / 100, 2, '.', ''),
                    'description' => "Extra payment saved from fine #{$fine->id}",
                    'created_by' => $walletActorId,
                    'created_at' => now(),
                ]);
            }

            if ($walletUsedCents > 0 || $extraToWalletCents > 0) {
                $member->forceFill([
                    'wallet_balance' => number_format($runningWalletCents / 100, 2, '.', ''),
                ])->save();
            }

            $freshFine = $fine->fresh(['user:id,full_name,email,wallet_balance', 'borrowing.bookCopy.book:id,title,isbn', 'payments']);
            $freshPayment = $payment->fresh(['fine.user:id,full_name,email,wallet_balance', 'receiver:id,full_name,email']);

            app(ActivityLogger::class)->log(
                'Payments',
                'created',
                $isAdmin
                    ? "Payment #{$payment->id} was recorded for fine #{$fine->id}."
                    : "Member submitted payment #{$payment->id} for fine #{$fine->id}.",
                $payment,
                null,
                $payment->only(['fine_id', 'amount', 'wallet_used', 'wallet_credited', 'payment_method', 'paid_at'])
            );

            app(ActivityLogger::class)->log(
                'Fines',
                $oldFineValues['status'] !== $fine->status ? 'status_changed' : 'updated',
                "Fine #{$fine->id} balance was updated by payment #{$payment->id}.",
                $fine,
                $oldFineValues,
                $fine->only(['amount', 'paid_amount', 'status'])
            );

            return [
                'payment' => $freshPayment,
                'fine' => $freshFine,
                'wallet_balance' => number_format($runningWalletCents / 100, 2, '.', ''),
                'wallet_used' => number_format($walletUsedCents / 100, 2, '.', ''),
                'wallet_credited' => number_format($extraToWalletCents / 100, 2, '.', ''),
            ];
        });
    }

    private function resolveStaffUserId(User|Admin $account): ?int
    {
        if ($account instanceof User) {
            return $account->getKey();
        }

        return User::where('email', $account->email)
            ->where('role', 'admin')
            ->value('id');
    }
}
