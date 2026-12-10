<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

#[Fillable([
    'full_name',
    'father_name',
    'mobile_operator',
    'phone',
    'email',
    'country',
    'province',
    'division',
    'district',
    'tehsil',
    'cnic',
    'issuance_date',
    'expiry_date',
    'lifetime_cnic',
    'current_address',
    'permanent_address',
    'password_hash',
    'role',
    'profile_picture',
    'updated_by',
])]
#[Hidden([
    'password_hash',
    'remember_token',
    'province',
    'division',
    'district',
    'tehsil',
])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable;

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'issuance_date' => 'date',
            'expiry_date' => 'date',
            'lifetime_cnic' => 'boolean',
            'wallet_balance' => 'decimal:2',
        ];
    }

    public function getAuthPasswordName(): string
    {
        return 'password_hash';
    }

    public function getAuthPassword(): string
    {
        return $this->password_hash;
    }

    public function walletTransactions(): HasMany
    {
        return $this->hasMany(WalletTransaction::class, 'user_id');
    }
}
