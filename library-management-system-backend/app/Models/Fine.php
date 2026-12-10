<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Fine extends Model
{
    protected $table = 'fines';

    public $timestamps = false;

    protected $appends = ['outstanding_balance'];

    protected $fillable = [
        'borrowing_id',
        'user_id',
        'amount',
        'paid_amount',
        'fine_reason',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'amount' => 'decimal:2',
            'paid_amount' => 'decimal:2',
        ];
    }

    public function getOutstandingBalanceAttribute(): string
    {
        if ($this->status === 'waived') {
            return '0.00';
        }

        $amountCents = (int) round((float) $this->amount * 100);
        $paidCents = (int) round((float) $this->paid_amount * 100);

        return number_format(max(0, $amountCents - $paidCents) / 100, 2, '.', '');
    }

    public function borrowing(): BelongsTo
    {
        return $this->belongsTo(Borrowing::class, 'borrowing_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function payments(): HasMany
    {
        return $this->hasMany(Payment::class, 'fine_id');
    }
}
