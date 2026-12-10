<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Payment extends Model
{
    protected $table = 'payments';

    public $timestamps = false;

    protected $fillable = [
        'fine_id',
        'received_by',
        'amount',
        'wallet_used',
        'wallet_credited',
        'payment_method',
        'transaction_reference',
        'paid_at',
    ];

    protected function casts(): array
    {
        return [
            'amount' => 'decimal:2',
            'wallet_used' => 'decimal:2',
            'wallet_credited' => 'decimal:2',
            'paid_at' => 'datetime',
        ];
    }

    public function fine(): BelongsTo
    {
        return $this->belongsTo(Fine::class, 'fine_id');
    }

    public function receiver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'received_by');
    }
}
