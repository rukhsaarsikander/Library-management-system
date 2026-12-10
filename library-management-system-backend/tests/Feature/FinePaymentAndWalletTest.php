<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class FinePaymentAndWalletTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        Schema::create('users', function (Blueprint $table): void {
            $table->id();
            $table->string('full_name', 100);
            $table->string('father_name', 100);
            $table->string('mobile_operator', 20);
            $table->string('phone', 11)->unique();
            $table->string('email', 150)->unique();
            $table->char('cnic', 13)->unique();
            $table->date('issuance_date');
            $table->date('expiry_date')->nullable();
            $table->boolean('lifetime_cnic')->default(false);
            $table->text('current_address');
            $table->text('permanent_address');
            $table->string('password_hash');
            $table->string('role')->default('user');
            $table->decimal('wallet_balance', 10, 2)->default(0.00);
            $table->timestamps();
        });

        Schema::create('admins', function (Blueprint $table): void {
            $table->id();
            $table->string('full_name');
            $table->string('email');
            $table->string('password_hash');
            $table->string('cnic')->nullable();
            $table->timestamps();
        });

        Schema::create('categories', function (Blueprint $table): void {
            $table->id();
            $table->string('name');
        });

        Schema::create('books', function (Blueprint $table): void {
            $table->id();
            $table->string('title');
            $table->string('isbn')->nullable();
            $table->unsignedBigInteger('category_id');
            $table->timestamps();
        });

        Schema::create('book_copies', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('book_id');
            $table->string('accession_number');
            $table->string('status');
        });

        Schema::create('borrowings', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('user_id');
            $table->unsignedBigInteger('copy_id');
            $table->unsignedBigInteger('issued_by');
            $table->dateTime('borrowed_at');
            $table->date('due_date');
            $table->dateTime('returned_at')->nullable();
            $table->string('status');
        });

        Schema::create('fines', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('borrowing_id');
            $table->unsignedBigInteger('user_id');
            $table->decimal('amount', 10, 2);
            $table->decimal('paid_amount', 10, 2)->default(0);
            $table->string('fine_reason');
            $table->string('status');
        });

        Schema::create('payments', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('fine_id');
            $table->unsignedBigInteger('received_by')->nullable();
            $table->decimal('amount', 10, 2);
            $table->decimal('wallet_used', 10, 2)->default(0.00);
            $table->decimal('wallet_credited', 10, 2)->default(0.00);
            $table->string('payment_method', 50);
            $table->string('transaction_reference')->nullable();
            $table->dateTime('paid_at');
        });

        Schema::create('wallet_transactions', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('user_id')->index();
            $table->unsignedBigInteger('fine_id')->nullable();
            $table->unsignedBigInteger('payment_id')->nullable();
            $table->string('type', 20);
            $table->decimal('amount', 10, 2);
            $table->decimal('balance_after', 10, 2);
            $table->string('description', 255);
            $table->unsignedBigInteger('created_by')->nullable();
            $table->timestamp('created_at')->useCurrent();
        });

        Schema::create('activity_logs', function (Blueprint $table): void {
            $table->id();
            $table->nullableMorphs('causer');
            $table->string('module', 100)->index();
            $table->string('action', 100)->index();
            $table->text('description');
            $table->nullableMorphs('subject');
            $table->json('old_values')->nullable();
            $table->json('new_values')->nullable();
            $table->string('ip_address', 45)->nullable();
            $table->text('user_agent')->nullable();
            $table->timestamp('created_at')->useCurrent();
        });
    }

    protected function tearDown(): void
    {
        foreach ([
            'activity_logs',
            'wallet_transactions',
            'payments',
            'fines',
            'borrowings',
            'book_copies',
            'books',
            'categories',
            'admins',
            'users',
        ] as $table) {
            Schema::dropIfExists($table);
        }

        parent::tearDown();
    }

    public function test_member_can_pay_partial_and_overpay_fine_saving_extra_to_wallet_and_reusing_it(): void
    {
        $member = $this->createUser('Member One');
        $otherMember = $this->createUser('Member Two');

        $fineOne = $this->createFine($member, 10.00);
        $fineTwo = $this->createFine($member, 12.00);
        $otherFine = $this->createFine($otherMember, 8.00);

        $this->withSession([
            'library_auth_type' => 'member',
            'library_auth_id' => $member->id,
        ]);

        // Cannot pay someone else's fine
        $this->postJson("/api/fines/{$otherFine}/pay", [
            'amount' => 5.00,
            'payment_method' => 'online',
        ])->assertForbidden();

        // Partial payment on fine #1
        $this->postJson("/api/fines/{$fineOne}/pay", [
            'amount' => 4.00,
            'payment_method' => 'online',
        ])
            ->assertCreated()
            ->assertJsonPath('fine.status', 'partially_paid')
            ->assertJsonPath('fine.paid_amount', '4.00')
            ->assertJsonPath('wallet_balance', '0.00');

        // Overpay remaining $6.00 by sending $11.00 -> $5.00 saved in wallet
        $this->postJson("/api/fines/{$fineOne}/pay", [
            'amount' => 11.00,
            'payment_method' => 'bank_transfer',
        ])
            ->assertCreated()
            ->assertJsonPath('fine.status', 'paid')
            ->assertJsonPath('fine.paid_amount', '10.00')
            ->assertJsonPath('wallet_credited', '5.00')
            ->assertJsonPath('wallet_balance', '5.00');

        // Reuse $5.00 wallet + $7.00 online on fine #2 ($12.00)
        $this->postJson("/api/fines/{$fineTwo}/pay", [
            'amount' => 7.00,
            'use_wallet' => true,
            'payment_method' => 'online',
        ])
            ->assertCreated()
            ->assertJsonPath('fine.status', 'paid')
            ->assertJsonPath('fine.paid_amount', '12.00')
            ->assertJsonPath('wallet_used', '5.00')
            ->assertJsonPath('wallet_balance', '0.00');

        $this->getJson('/api/wallet')
            ->assertOk()
            ->assertJsonPath('wallet_balance', '0.00')
            ->assertJsonCount(2, 'transactions.data');
    }

    public function test_admin_can_receive_fine_for_particular_user_and_credit_extra_to_wallet(): void
    {
        $member = $this->createUser('Member Fine');
        $admin = $this->createUser('Admin Staff', 'admin');
        $fineId = $this->createFine($member, 15.00);

        $this->withSession([
            'library_auth_type' => 'member',
            'library_auth_id' => $admin->id,
        ]);

        // Admin receives partial payment -> partially_paid
        $this->postJson('/api/payments', [
            'fine_id' => $fineId,
            'amount' => 5.00,
            'payment_method' => 'cash',
        ])
            ->assertCreated()
            ->assertJsonPath('fine.status', 'partially_paid')
            ->assertJsonPath('fine.paid_amount', '5.00')
            ->assertJsonPath('payment.received_by', $admin->id);

        // Admin receives $15.00 against remaining $10.00 -> paid + $5.00 wallet credit
        $this->postJson('/api/payments', [
            'fine_id' => $fineId,
            'amount' => 15.00,
            'payment_method' => 'cash',
        ])
            ->assertCreated()
            ->assertJsonPath('fine.status', 'paid')
            ->assertJsonPath('fine.paid_amount', '15.00')
            ->assertJsonPath('wallet_credited', '5.00')
            ->assertJsonPath('wallet_balance', '5.00');

        $this->getJson("/api/users/{$member->id}/wallet")
            ->assertOk()
            ->assertJsonPath('wallet_balance', '5.00')
            ->assertJsonCount(1, 'transactions.data');
    }

    private function createUser(string $name, string $role = 'user'): User
    {
        return User::create([
            'full_name' => $name,
            'father_name' => 'Parent',
            'mobile_operator' => 'Example Telco',
            'phone' => '030'.str_pad((string) (User::count() + 12345678), 8, '0', STR_PAD_LEFT),
            'email' => str_replace(' ', '.', strtolower($name)).'@example.test',
            'cnic' => str_pad((string) (3520200000000 + User::count() + 1), 13, '0', STR_PAD_LEFT),
            'issuance_date' => '2020-01-01',
            'expiry_date' => '2030-01-01',
            'lifetime_cnic' => false,
            'current_address' => 'Current address',
            'permanent_address' => 'Permanent address',
            'password_hash' => Hash::make('safe-password'),
            'role' => $role,
        ]);
    }

    private function createFine(User $member, float $amount): int
    {
        $categoryId = DB::table('categories')->insertGetId(['name' => 'General']);
        $bookId = DB::table('books')->insertGetId([
            'title' => 'Test Book',
            'category_id' => $categoryId,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        $copyId = DB::table('book_copies')->insertGetId([
            'book_id' => $bookId,
            'accession_number' => 'ACC-'.uniqid(),
            'status' => 'available',
        ]);
        $borrowingId = DB::table('borrowings')->insertGetId([
            'user_id' => $member->id,
            'copy_id' => $copyId,
            'issued_by' => $member->id,
            'borrowed_at' => now()->subDays(10),
            'due_date' => now()->subDays(5)->toDateString(),
            'status' => 'returned',
        ]);

        return DB::table('fines')->insertGetId([
            'borrowing_id' => $borrowingId,
            'user_id' => $member->id,
            'amount' => $amount,
            'paid_amount' => 0.00,
            'fine_reason' => 'Overdue book (5 days)',
            'status' => 'unpaid',
        ]);
    }
}
