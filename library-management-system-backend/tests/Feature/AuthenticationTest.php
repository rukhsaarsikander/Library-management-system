<?php

namespace Tests\Feature;

use App\Models\Admin;
use App\Models\User;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class AuthenticationTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        Schema::create('users', function (Blueprint $table): void {
            $table->id();
            $table->string('full_name');
            $table->string('email')->unique();
            $table->string('password_hash');
            $table->string('role');
            $table->timestamps();
        });

        Schema::create('admins', function (Blueprint $table): void {
            $table->id();
            $table->string('full_name');
            $table->string('email')->unique();
            $table->string('password_hash');
            $table->string('cnic')->nullable();
            $table->timestamps();
        });
    }

    protected function tearDown(): void
    {
        Schema::dropIfExists('admins');
        Schema::dropIfExists('users');

        parent::tearDown();
    }

    public function test_user_account_can_login_and_reuse_its_session_without_exposing_hash(): void
    {
        Log::spy();
        User::create([
            'full_name' => 'Library Admin',
            'email' => 'admin@example.test',
            'password_hash' => Hash::make('safe-password'),
            'role' => 'admin',
        ]);

        $this->postJson('/api/auth/login', [
            'email' => 'admin@example.test',
            'password' => 'safe-password',
        ])
            ->assertOk()
            ->assertJsonPath('user.role', 'admin')
            ->assertJsonPath('user.account_type', 'user')
            ->assertJsonMissingPath('user.password_hash');

        Log::shouldHaveReceived('info')
            ->with('Authentication succeeded', \Mockery::on(
                fn (array $context): bool => $context['account_type'] === 'member' && isset($context['account_id'])
            ))
            ->once();

        $this->getJson('/api/auth/me')
            ->assertOk()
            ->assertJsonPath('user.email', 'admin@example.test')
            ->assertJsonPath('user.role', 'admin')
            ->assertJsonMissingPath('user.password_hash');
    }

    public function test_invalid_credentials_are_rejected(): void
    {
        User::create([
            'full_name' => 'Library Member',
            'email' => 'member@example.test',
            'password_hash' => Hash::make('safe-password'),
            'role' => 'user',
        ]);

        $this->postJson('/api/auth/login', [
            'email' => 'member@example.test',
            'password' => 'incorrect-password',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['email']);
    }

    public function test_login_is_rate_limited_by_email_and_ip(): void
    {
        $credentials = [
            'email' => 'repeated@example.test',
            'password' => 'incorrect-password',
        ];

        for ($attempt = 0; $attempt < 10; $attempt++) {
            $this->postJson('/api/auth/login', $credentials)->assertUnprocessable();
        }

        $this->postJson('/api/auth/login', $credentials)->assertTooManyRequests();
    }

    public function test_failed_login_is_logged_without_raw_credentials(): void
    {
        Log::spy();

        $this->postJson('/api/auth/login', [
            'email' => 'member@example.test',
            'password' => 'never-log-this-password',
        ])->assertUnprocessable();

        Log::shouldHaveReceived('warning')
            ->with('Authentication failed', \Mockery::on(
                fn (array $context): bool => $context['email_fingerprint'] === hash('sha256', 'member@example.test')
                    && ! array_key_exists('password', $context)
                    && ! array_key_exists('email', $context)
            ))
            ->once();
    }

    public function test_separate_admin_account_is_reported_as_admin(): void
    {
        Admin::create([
            'full_name' => 'Library Administrator',
            'email' => 'administrator@example.test',
            'password_hash' => Hash::make('safe-password'),
        ]);

        $this->postJson('/api/auth/login', [
            'email' => 'administrator@example.test',
            'password' => 'safe-password',
        ])
            ->assertOk()
            ->assertJsonPath('user.role', 'admin')
            ->assertJsonPath('user.account_type', 'administrator');

        $this->getJson('/api/auth/me')
            ->assertOk()
            ->assertJsonPath('user.role', 'admin')
            ->assertJsonPath('user.account_type', 'administrator');
    }

    public function test_logout_invalidates_the_authenticated_session(): void
    {
        Log::spy();
        User::create([
            'full_name' => 'Library Member',
            'email' => 'member@example.test',
            'password_hash' => Hash::make('safe-password'),
            'role' => 'user',
        ]);

        $this->postJson('/api/auth/login', [
            'email' => 'member@example.test',
            'password' => 'safe-password',
        ])->assertOk();

        $this->postJson('/api/auth/logout')->assertOk();
        $this->getJson('/api/auth/me')->assertUnauthorized();

        Log::shouldHaveReceived('info')
            ->with('Authentication session ended', \Mockery::on(
                fn (array $context): bool => $context['account_type'] === 'member' && isset($context['account_id'])
            ))
            ->once();
    }
}
