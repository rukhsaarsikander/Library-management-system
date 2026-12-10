<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class RegistrationTest extends TestCase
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
            $table->string('country', 100)->nullable();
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
            $table->timestamps();
            $table->string('role')->default('user');
            $table->string('profile_picture')->nullable();
            $table->unsignedBigInteger('updated_by')->nullable();
        });
    }

    protected function tearDown(): void
    {
        Schema::dropIfExists('users');

        parent::tearDown();
    }

    public function test_registration_creates_a_normal_user_and_starts_a_session(): void
    {
        $this->postJson('/api/auth/register', $this->registrationData([
            'role' => 'admin',
        ]))
            ->assertCreated()
            ->assertJsonPath('user.role', 'member')
            ->assertJsonPath('user.email', 'member@example.test')
            ->assertJsonMissingPath('user.password_hash');

        $user = User::where('email', 'member@example.test')->firstOrFail();
        $this->assertSame('user', $user->role);
        $this->assertTrue(Hash::check('safe-password', $user->password_hash));
        $this->assertSame('Canada', $user->country);
        $this->assertNull($user->province);
        $this->assertNull($user->division);
        $this->assertNull($user->district);
        $this->assertNull($user->tehsil);

        $this->getJson('/api/auth/me')
            ->assertOk()
            ->assertJsonPath('user.email', 'member@example.test')
            ->assertJsonPath('user.role', 'member');
    }

    public function test_registration_rejects_duplicate_contact_details(): void
    {
        User::create([
            ...$this->registrationData(),
            'password_hash' => Hash::make('safe-password'),
            'role' => 'user',
        ]);

        $this->postJson('/api/auth/register', $this->registrationData())
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['email', 'phone', 'cnic']);
    }

    public function test_registration_rejects_non_english_characters_in_name_fields(): void
    {
        $this->postJson('/api/auth/register', $this->registrationData([
            'full_name' => 'Member 1',
            'father_name' => 'Member Parent!',
            'mobile_operator' => 'Example 2',
        ]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors([
                'full_name',
                'father_name',
                'mobile_operator',
            ]);
    }

    public function test_lifetime_cnic_does_not_require_an_expiry_date(): void
    {
        $this->postJson('/api/auth/register', $this->registrationData([
            'email' => 'lifetime@example.test',
            'phone' => '03012345679',
            'cnic' => '3520212345679',
            'lifetime_cnic' => true,
            'expiry_date' => null,
        ]))->assertCreated();

        $this->assertNull(User::where('email', 'lifetime@example.test')->value('expiry_date'));
    }

    public function test_pakistan_registration_requires_all_location_selections(): void
    {
        $this->postJson('/api/auth/register', $this->registrationData([
            'country' => 'Pakistan',
        ]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors([
                'province_id',
                'division_id',
                'district_id',
                'tehsil_id',
            ]);
    }

    private function registrationData(array $overrides = []): array
    {
        return array_replace([
            'full_name' => 'Library Member',
            'father_name' => 'Member Parent',
            'mobile_operator' => 'Example Telco',
            'phone' => '03012345678',
            'email' => 'member@example.test',
            'country' => 'Canada',
            'cnic' => '3520212345678',
            'issuance_date' => '2020-01-01',
            'expiry_date' => '2030-01-01',
            'lifetime_cnic' => false,
            'current_address' => 'Current address',
            'permanent_address' => 'Permanent address',
            'password' => 'safe-password',
            'password_confirmation' => 'safe-password',
        ], $overrides);
    }
}
