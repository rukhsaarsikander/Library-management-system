<?php

namespace Tests\Feature;

// use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ExampleTest extends TestCase
{
    /**
     * A basic test example.
     */
    public function test_the_application_returns_a_successful_response(): void
    {
        $response = $this->get('/');

        $response->assertStatus(200);
    }

    public function test_library_api_requires_a_session(): void
    {
        $this->getJson('/api/books')->assertUnauthorized();
    }

    public function test_api_exposes_a_csrf_token_for_the_react_client(): void
    {
        $this->getJson('/api/auth/csrf')
            ->assertOk()
            ->assertJsonStructure(['csrf_token']);
    }
}
