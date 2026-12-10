<?php

namespace Tests\Feature;

use App\Models\Admin;
use App\Models\User;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class MemberWorkspaceTest extends TestCase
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
            $table->string('province', 50)->nullable();
            $table->string('division', 50)->nullable();
            $table->string('district', 50)->nullable();
            $table->string('tehsil', 50)->nullable();
            $table->char('cnic', 13)->unique();
            $table->date('issuance_date');
            $table->date('expiry_date')->nullable();
            $table->boolean('lifetime_cnic')->default(false);
            $table->text('current_address');
            $table->text('permanent_address');
            $table->string('password_hash');
            $table->string('role')->default('user');
            $table->timestamps();
            $table->string('profile_picture')->nullable();
            $table->unsignedBigInteger('updated_by')->nullable();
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
            $table->text('description')->nullable();
        });
        Schema::create('authors', function (Blueprint $table): void {
            $table->id();
            $table->string('name');
            $table->text('biography')->nullable();
        });
        Schema::create('books', function (Blueprint $table): void {
            $table->id();
            $table->string('title');
            $table->string('isbn')->nullable();
            $table->unsignedBigInteger('category_id');
            $table->string('publisher')->nullable();
            $table->integer('publication_year')->nullable();
            $table->string('edition')->nullable();
            $table->string('language')->nullable();
            $table->text('description')->nullable();
            $table->timestamps();
        });
        Schema::create('book_authors', function (Blueprint $table): void {
            $table->unsignedBigInteger('book_id');
            $table->unsignedBigInteger('author_id');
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
            $table->unsignedBigInteger('returned_to')->nullable();
            $table->dateTime('borrowed_at');
            $table->date('due_date');
            $table->dateTime('returned_at')->nullable();
            $table->string('status');
        });
        Schema::create('reservations', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('user_id');
            $table->unsignedBigInteger('book_id');
            $table->dateTime('reserved_at');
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
            $table->unsignedBigInteger('received_by');
            $table->decimal('amount', 10, 2);
            $table->string('payment_method');
            $table->string('transaction_reference')->nullable();
            $table->dateTime('paid_at');
        });
    }

    protected function tearDown(): void
    {
        foreach (['payments', 'fines', 'reservations', 'borrowings', 'book_copies', 'book_authors', 'books', 'authors', 'categories', 'admins', 'users'] as $table) {
            Schema::dropIfExists($table);
        }

        parent::tearDown();
    }

    public function test_member_can_browse_library_and_only_sees_own_activity(): void
    {
        $member = $this->createUser('Member One');
        $otherMember = $this->createUser('Member Two');
        $book = $this->createBook();
        $copy = $this->createCopy($book, 'COPY-1', 'borrowed');
        $otherCopy = $this->createCopy($book, 'COPY-2', 'borrowed');
        $this->createBorrowing($member, $copy);
        $this->createBorrowing($otherMember, $otherCopy);
        $this->actingAsMember($member);

        $this->getJson('/api/dashboard')
            ->assertOk()
            ->assertJsonPath('stats.active_borrowings', 1)
            ->assertJsonCount(1, 'recent_borrowings');
        $this->getJson('/api/books')->assertOk()->assertJsonCount(1);
        $this->getJson('/api/categories')->assertOk();
        $this->getJson('/api/authors')->assertOk();
        $this->getJson('/api/book-copies')->assertOk()->assertJsonCount(2);
        $this->getJson('/api/borrowings?user_id='.$otherMember->id)
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.user_id', $member->id);

        $this->getJson('/api/reservations')->assertOk()->assertJsonCount(0, 'data');
        $this->getJson('/api/fines')->assertOk()->assertJsonCount(0, 'data');

        $admin = $this->createUser('Admin', 'admin');
        $this->withSession([
            'library_auth_type' => 'member',
            'library_auth_id' => $admin->id,
        ]);
        $this->getJson('/api/borrowings')->assertOk()->assertJsonCount(2, 'data');
    }

    public function test_member_cannot_access_administration_or_write_catalogue_records(): void
    {
        Log::spy();
        $member = $this->createUser('Member');
        $this->actingAsMember($member);

        $this->getJson('/api/users')->assertForbidden();
        $this->getJson('/api/payments')->assertForbidden();
        $this->getJson('/api/reports/books')->assertForbidden();
        $this->getJson('/api/reports/library-summary?format=json')->assertForbidden();
        $this->postJson('/api/users', [])->assertForbidden();
        $this->putJson('/api/users/1', [])->assertForbidden();
        $this->deleteJson('/api/users/1')->assertForbidden();
        $this->postJson('/api/books', [])->assertForbidden();
        $this->postJson('/api/borrowings', [])->assertForbidden();

        Log::shouldHaveReceived('warning')
            ->with('Library API request rejected', \Mockery::on(
                fn (array $context): bool => $context['status'] === 403
                    && $context['actor_role'] === 'member'
            ));
    }

    public function test_admin_can_create_update_and_delete_a_member(): void
    {
        Log::spy();
        $admin = $this->createUser('Admin', 'admin');
        $this->withSession([
            'library_auth_type' => 'member',
            'library_auth_id' => $admin->id,
        ]);
        $memberData = [
            'full_name' => 'New Member',
            'father_name' => 'Member Parent',
            'mobile_operator' => 'Example Telco',
            'phone' => '03098765432',
            'email' => 'new-member@example.test',
            'cnic' => '3520212345678',
            'issuance_date' => '2020-01-01',
            'expiry_date' => '2030-01-01',
            'lifetime_cnic' => false,
            'current_address' => 'Current address',
            'permanent_address' => 'Permanent address',
            'password' => 'safe-password',
            'password_confirmation' => 'safe-password',
            'role' => 'user',
        ];

        $created = $this->postJson('/api/users', $memberData)
            ->assertCreated()
            ->assertJsonPath('user.role', 'user')
            ->assertJsonMissingPath('user.password_hash')
            ->assertJsonMissingPath('user.province')
            ->assertJsonMissingPath('user.division')
            ->assertJsonMissingPath('user.district')
            ->assertJsonMissingPath('user.tehsil');
        $memberId = $created->json('user.id');
        $this->assertNull(DB::table('users')->where('id', $memberId)->value('province'));
        $this->assertNull(DB::table('users')->where('id', $memberId)->value('division'));
        $this->assertNull(DB::table('users')->where('id', $memberId)->value('district'));
        $this->assertNull(DB::table('users')->where('id', $memberId)->value('tehsil'));

        $this->putJson("/api/users/{$memberId}", ['full_name' => 'Updated Member'])
            ->assertOk()
            ->assertJsonPath('user.full_name', 'Updated Member')
            ->assertJsonPath('user.email', 'new-member@example.test')
            ->assertJsonPath('user.phone', '03098765432')
            ->assertJsonPath('user.role', 'user')
            ->assertJsonPath('user.cnic', '3520212345678')
            ->assertJsonPath('user.lifetime_cnic', false);

        $this->deleteJson("/api/users/{$memberId}")
            ->assertOk()
            ->assertJsonPath('message', 'Member deleted successfully.');

        Log::shouldHaveReceived('info')
            ->with('Library API activity', \Mockery::on(
                fn (array $context): bool => $context['actor_role'] === 'admin'
                    && $context['method'] === 'POST'
                    && str_contains($context['route'], 'users')
            ));
    }

    public function test_admin_can_view_and_download_the_library_summary_report(): void
    {
        $member = $this->createUser('Summary Member');
        $admin = $this->createUser('Report Admin', 'admin');
        $this->withSession([
            'library_auth_type' => 'member',
            'library_auth_id' => $admin->id,
        ]);

        $book = $this->createBook();
        $copy = $this->createCopy($book, 'SUMMARY-1', 'borrowed');
        $this->createBorrowing($member, $copy);
        DB::table('borrowings')->update([
            'due_date' => now()->subDays(3)->toDateString(),
        ]);
        $fineId = DB::table('fines')->insertGetId([
            'borrowing_id' => DB::table('borrowings')->value('id'),
            'user_id' => $member->id,
            'amount' => 12.50,
            'paid_amount' => 5.00,
            'fine_reason' => 'Overdue book',
            'status' => 'partially_paid',
        ]);
        DB::table('payments')->insert([
            'fine_id' => $fineId,
            'received_by' => $admin->id,
            'amount' => 5.00,
            'payment_method' => 'cash',
            'paid_at' => now(),
        ]);

        $this->getJson('/api/reports/library-summary?format=json')
            ->assertOk()
            ->assertJsonPath('totalTitles', 1)
            ->assertJsonPath('totalCopies', 1)
            ->assertJsonPath('totalBorrowings', 1)
            ->assertJsonPath('activeBorrowings', 1)
            ->assertJsonPath('overdueBorrowings', 1)
            ->assertJsonPath('fineCount', 1)
            ->assertJsonPath('totalFines', 12.5)
            ->assertJsonPath('paidFines', 5)
            ->assertJsonPath('outstandingFines', 7.5)
            ->assertJsonPath('paymentCount', 1)
            ->assertJsonPath('totalPayments', 5)
            ->assertJsonPath('overdueRecords.0.borrower.full_name', 'Summary Member')
            ->assertJsonPath('overdueRecords.0.book_copy.book.title', 'Example book')
            ->assertJsonPath('paymentMethods.0.payment_method', 'cash');

        $pdf = $this->get('/api/reports/library-summary?format=pdf')
            ->assertOk()
            ->assertDownload('library-management-summary.pdf');

        $this->assertStringStartsWith('%PDF-', $pdf->getContent());
    }

    public function test_admin_add_forms_validate_english_words_for_catalogue_and_member_names(): void
    {
        $admin = $this->createUser('Admin', 'admin');
        $this->withSession([
            'library_auth_type' => 'member',
            'library_auth_id' => $admin->id,
        ]);

        $category = $this->postJson('/api/categories', ['name' => 'Young Adult'])
            ->assertCreated()
            ->json('category.id');
        $author = $this->postJson('/api/authors', ['name' => 'Jane Austen'])
            ->assertCreated()
            ->json('author.id');
        $book = $this->postJson('/api/books', [
            'title' => 'Pride and Prejudice',
            'publisher' => 'Example Press',
            'category_id' => $category,
        ])->assertCreated()
            ->json('book.id');

        $this->postJson('/api/categories', ['name' => 'Young Adult 2'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['name']);
        $this->postJson('/api/authors', ['name' => 'Jane Austen!'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['name']);
        $this->postJson('/api/books', [
            'title' => 'Pride and Prejudice 2',
            'category_id' => $category,
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['title']);
        $this->postJson('/api/books', [
            'title' => 'Another Good Book',
            'publisher' => 'Example Press 2',
            'category_id' => $category,
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['publisher']);
        $this->putJson("/api/categories/{$category}", ['name' => 'Young Adult!'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['name']);
        $this->putJson("/api/authors/{$author}", ['name' => 'Jane Austen 2'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['name']);
        $this->putJson("/api/books/{$book}", ['title' => 'Pride 2'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['title']);
        $this->postJson('/api/users', ['full_name' => 'Member 2'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['full_name']);
    }

    public function test_separate_admin_account_can_issue_and_process_a_return(): void
    {
        $member = $this->createUser('Member');
        $adminStaff = $this->createUser('Admin Staff', 'admin');
        $administrator = Admin::create([
            'full_name' => 'Admin Staff',
            'email' => $adminStaff->email,
            'password_hash' => Hash::make('safe-password'),
        ]);
        $book = $this->createBook();
        $copy = $this->createCopy($book, 'COPY-DIRECT', 'available');
        $this->withSession([
            'library_auth_type' => 'admin',
            'library_auth_id' => $administrator->id,
        ]);

        $created = $this->postJson('/api/borrowings', [
            'user_id' => $member->id,
            'copy_id' => $copy,
            'due_date' => now()->addDays(14)->toDateString(),
        ])
            ->assertCreated()
            ->assertJsonPath('borrowing.issued_by', $adminStaff->id);
        $borrowingId = $created->json('borrowing.id');

        $this->putJson("/api/borrowings/{$borrowingId}", ['status' => 'returned'])
            ->assertOk()
            ->assertJsonPath('borrowing.returned_to', $adminStaff->id);
        $this->assertSame('available', DB::table('book_copies')->where('id', $copy)->value('status'));
    }

    public function test_member_can_return_only_their_own_active_borrowing(): void
    {
        $member = $this->createUser('Member One');
        $otherMember = $this->createUser('Member Two');
        $book = $this->createBook();
        $ownCopy = $this->createCopy($book, 'COPY-MEMBER', 'borrowed');
        $otherCopy = $this->createCopy($book, 'COPY-OTHER', 'borrowed');
        $this->createBorrowing($member, $ownCopy);
        $this->createBorrowing($otherMember, $otherCopy);
        $ownBorrowing = DB::table('borrowings')->where('user_id', $member->id)->value('id');
        $otherBorrowing = DB::table('borrowings')->where('user_id', $otherMember->id)->value('id');
        $this->actingAsMember($member);

        $this->putJson("/api/borrowings/{$ownBorrowing}", ['status' => 'returned'])
            ->assertOk()
            ->assertJsonPath('borrowing.status', 'returned')
            ->assertJsonPath('borrowing.returned_to', null);
        $this->assertSame('available', DB::table('book_copies')->where('id', $ownCopy)->value('status'));

        $this->putJson("/api/borrowings/{$otherBorrowing}", ['status' => 'returned'])
            ->assertForbidden();
        $this->putJson("/api/borrowings/{$otherBorrowing}", [
            'status' => 'returned',
            'copy_status' => 'damaged',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['copy_status']);
        $this->assertSame('borrowed', DB::table('book_copies')->where('id', $otherCopy)->value('status'));
    }

    public function test_member_can_request_an_available_book_and_admin_acceptance_issues_it(): void
    {
        $member = $this->createUser('Member');
        $adminStaff = $this->createUser('Admin Staff', 'admin');
        $administrator = Admin::create([
            'full_name' => 'Admin Staff',
            'email' => $adminStaff->email,
            'password_hash' => Hash::make('safe-password'),
        ]);
        $book = $this->createBook();
        $copy = $this->createCopy($book, 'COPY-AVAILABLE', 'available');

        $this->actingAsMember($member);
        $this->postJson('/api/reservations', ['book_id' => $book])
            ->assertCreated()
            ->assertJsonPath('reservation.user_id', $member->id)
            ->assertJsonPath('reservation.status', 'pending');

        $reservationId = DB::table('reservations')->value('id');
        $this->withSession([
            'library_auth_type' => 'admin',
            'library_auth_id' => $administrator->id,
        ])->putJson("/api/reservations/{$reservationId}", [
            'status' => 'fulfilled',
            'copy_id' => $copy,
            'due_date' => now()->addDays(14)->toDateString(),
        ])
            ->assertOk()
            ->assertJsonPath('borrowing.user_id', $member->id)
            ->assertJsonPath('borrowing.copy_id', $copy);

        $this->assertSame('borrowed', DB::table('book_copies')->where('id', $copy)->value('status'));
        $this->assertSame('borrowed', DB::table('borrowings')->where('user_id', $member->id)->value('status'));
        $this->assertSame('fulfilled', DB::table('reservations')->where('id', $reservationId)->value('status'));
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

    private function createBook(): int
    {
        $categoryId = DB::table('categories')->insertGetId(['name' => 'General']);

        return DB::table('books')->insertGetId([
            'title' => 'Example book',
            'category_id' => $categoryId,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    private function createCopy(int $bookId, string $accession, string $status): int
    {
        return DB::table('book_copies')->insertGetId([
            'book_id' => $bookId,
            'accession_number' => $accession,
            'status' => $status,
        ]);
    }

    private function createBorrowing(User $borrower, int $copyId): void
    {
        DB::table('borrowings')->insert([
            'user_id' => $borrower->id,
            'copy_id' => $copyId,
            'issued_by' => $borrower->id,
            'borrowed_at' => now(),
            'due_date' => now()->addDays(7)->toDateString(),
            'status' => 'borrowed',
        ]);
    }

    private function actingAsMember(User $user): void
    {
        $this->withSession([
            'library_auth_type' => 'member',
            'library_auth_id' => $user->id,
        ]);
    }
}
