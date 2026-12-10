<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Borrowing extends Model
{
    protected $table = 'borrowings';

    public $timestamps = false;

    protected $fillable = [
        'user_id',
        'copy_id',
        'issued_by',
        'returned_to',
        'borrowed_at',
        'due_date',
        'returned_at',
        'status',
    ];

    public function bookCopy(): BelongsTo
    {
        return $this->belongsTo(BookCopy::class, 'copy_id');
    }

    public function borrower(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }
}
