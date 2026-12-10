<?php

namespace Tests\Unit;

use App\Models\Fine;
use PHPUnit\Framework\TestCase;

class FineBalanceTest extends TestCase
{
    public function test_outstanding_balance_accounts_for_partial_payments(): void
    {
        $fine = new Fine([
            'amount' => '12.50',
            'paid_amount' => '2.25',
        ]);

        $this->assertSame('10.25', $fine->outstanding_balance);
    }

    public function test_outstanding_balance_never_becomes_negative(): void
    {
        $fine = new Fine([
            'amount' => '10.00',
            'paid_amount' => '12.00',
        ]);

        $this->assertSame('0.00', $fine->outstanding_balance);
    }
}
