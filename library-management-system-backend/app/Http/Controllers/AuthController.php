<?php

namespace App\Http\Controllers;

use App\Models\Admin;
use App\Models\User;
use App\Rules\EnglishWords;
use App\Services\ActivityLogger;
use App\Services\PakistanLocationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    public function csrfToken(Request $request): JsonResponse
    {
        return response()->json([
            'csrf_token' => $request->session()->token(),
        ]);
    }

    /**
     * Generate a CAPTCHA image and save its hashed answer in the session.
     */
    public function captchaImage(Request $request)
    {
        if (! function_exists('imagecreatetruecolor')) {
            return response()->json([
                'message' => 'PHP GD extension is not enabled.',
            ], 503);
        }

        $characters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        $code = '';

        for ($i = 0; $i < 5; $i++) {
            $code .= $characters[random_int(0, strlen($characters) - 1)];
        }

        $request->session()->put('library_captcha', [
            'hash' => hash_hmac(
                'sha256',
                $code,
                (string) config('app.key')
            ),
            'expires_at' => now()->addMinutes(3)->timestamp,
        ]);

        $width = 190;
        $height = 58;

        $image = imagecreatetruecolor($width, $height);

        $background = imagecolorallocate($image, 245, 247, 250);
        $textColor = imagecolorallocate($image, 25, 45, 75);
        $lineColor = imagecolorallocate($image, 150, 170, 195);
        $dotColor = imagecolorallocate($image, 185, 195, 210);

        imagefill($image, 0, 0, $background);

        // Add random lines to make automated reading harder.
        for ($i = 0; $i < 7; $i++) {
            imageline(
                $image,
                random_int(0, $width),
                random_int(0, $height),
                random_int(0, $width),
                random_int(0, $height),
                $lineColor
            );
        }

        // Add random noise dots.
        for ($i = 0; $i < 100; $i++) {
            imagesetpixel(
                $image,
                random_int(0, $width - 1),
                random_int(0, $height - 1),
                $dotColor
            );
        }

        // Draw each CAPTCHA character.
        for ($i = 0; $i < strlen($code); $i++) {
            imagestring(
                $image,
                5,
                28 + ($i * 29),
                random_int(20, 27),
                $code[$i],
                $textColor
            );
        }

        ob_start();
        imagepng($image);
        $imageData = ob_get_clean();

        imagedestroy($image);

        return response($imageData, 200, [
            'Content-Type' => 'image/png',
            'Cache-Control' => 'no-store, no-cache, must-revalidate',
            'Pragma' => 'no-cache',
        ]);
    }

    /**
     * Validate and consume the CAPTCHA challenge.
     */
    private function validateCaptcha(Request $request, string $answer): void
    {
        // pull() reads and removes the challenge, making it single-use.
        $challenge = $request->session()->pull('library_captcha');

        $storedHash = is_array($challenge)
            ? ($challenge['hash'] ?? null)
            : null;

        $expiresAt = is_array($challenge)
            ? (int) ($challenge['expires_at'] ?? 0)
            : 0;

        $providedHash = hash_hmac(
            'sha256',
            strtoupper(trim($answer)),
            (string) config('app.key')
        );

        if (
            ! is_string($storedHash) ||
            $expiresAt < now()->timestamp ||
            ! hash_equals($storedHash, $providedHash)
        ) {
            throw ValidationException::withMessages([
                'captcha' => 'The CAPTCHA code is incorrect or expired. Please try again.',
            ]);
        }
    }

    public function register(Request $request): JsonResponse
    {
        $locationService = app(PakistanLocationService::class);
        $request->merge([
            'cnic' => preg_replace('/\D/', '', (string) $request->input('cnic')),
            'lifetime_cnic' => $request->boolean('lifetime_cnic'),
        ]);

        $validated = $request->validate([
            'full_name' => ['required', 'string', 'max:100', new EnglishWords],
            'father_name' => ['required', 'string', 'max:100', new EnglishWords],
            'mobile_operator' => ['required', 'string', 'max:20', new EnglishWords],
            'phone' => ['required', 'regex:/^[0-9]{11}$/', 'unique:users,phone'],
            'email' => 'required|email|max:150|unique:users,email',
            'country' => 'required|string|max:100',
            ...$locationService->validationRules($request),
            'cnic' => ['required', 'regex:/^[0-9]{13}$/', 'unique:users,cnic'],
            'issuance_date' => 'required|date|before_or_equal:today',
            'lifetime_cnic' => 'required|boolean',
            'expiry_date' => [
                Rule::requiredIf(! $request->boolean('lifetime_cnic')),
                'nullable',
                'date',
                'after:today',
            ],
            'current_address' => 'required|string',
            'permanent_address' => 'required|string',
            'password' => 'required|string|min:8|confirmed',

            // CAPTCHA validation.
            'captcha' => ['required', 'string', 'size:5'],
        ]);

        $this->validateCaptcha($request, $validated['captcha']);

        unset($validated['captcha']);

        $password = $validated['password'];
        unset($validated['password']);
        $locationValues = $locationService->locationNames($validated);
        $locationService->removeLocationIds($validated);

        $user = User::create([
            ...$validated,
            ...$locationValues,
            'expiry_date' => $validated['lifetime_cnic']
                ? null
                : $validated['expiry_date'],
            'password_hash' => Hash::make($password),
            'role' => 'user',
        ]);

        Auth::setUser($user);
        app(ActivityLogger::class)->log(
            'Members/Users',
            'created',
            "User account #{$user->id} registered.",
            $user,
            null,
            ['role' => $user->role]
        );

        $request->session()->regenerate();

        $request->session()->put([
            'library_auth_type' => 'member',
            'library_auth_id' => $user->getKey(),
        ]);

        Log::info('Member registered', [
            'user_id' => $user->getKey(),
        ]);

        return response()->json([
            'message' => 'Registration successful.',
            'user' => $this->accountPayload($user),
        ], 201);
    }

    public function login(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'email' => 'required|email',
            'password' => 'required|string',

            // CAPTCHA validation.
            'captcha' => ['required', 'string', 'size:5'],
        ]);

        $this->validateCaptcha($request, $validated['captcha']);

        unset($validated['captcha']);

        $account = User::where('email', $validated['email'])->first();
        $type = 'member';

        if (
            ! $account ||
            ! Hash::check($validated['password'], $account->password_hash ?? '')
        ) {
            $account = Admin::where('email', $validated['email'])->first();
            $type = 'admin';
        }

        if (
            ! $account ||
            ! Hash::check($validated['password'], $account->password_hash ?? '')
        ) {
            Log::warning('Authentication failed', [
                'email_fingerprint' => hash(
                    'sha256',
                    strtolower(trim($validated['email']))
                ),
            ]);

            throw ValidationException::withMessages([
                'email' => 'The provided credentials are incorrect.',
            ]);
        }

        $type = $account instanceof Admin ? 'admin' : 'member';

        $request->session()->regenerate();

        $request->session()->put([
            'library_auth_type' => $type,
            'library_auth_id' => $account->getKey(),
        ]);

        Log::info('Authentication succeeded', [
            'account_id' => $account->getKey(),
            'account_type' => $account instanceof Admin
                ? 'administrator'
                : 'member',
        ]);

        return response()->json([
            'message' => 'Login successful.',
            'user' => $this->accountPayload($account),
        ]);
    }

    public function me(Request $request): JsonResponse
    {
        $user = $request->user();

        return response()->json([
            'user' => $this->accountPayload($user),
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        $account = $request->user();

        Log::info('Authentication session ended', [
            'account_id' => $account?->getAuthIdentifier(),
            'account_type' => $account instanceof Admin
                ? 'administrator'
                : 'member',
        ]);

        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->json([
            'message' => 'Logout successful.',
        ]);
    }

    public function updateProfile(Request $request): JsonResponse
    {
        $user = $request->user();

        $rules = [
            'full_name' => [
                'sometimes',
                'required',
                'string',
                'max:100',
                new EnglishWords,
            ],
            'email' => 'sometimes|required|email|max:150|unique:'.$user->getTable().',email,'.$user->getKey(),
            'password' => 'sometimes|required|string|min:8|confirmed',
        ];

        if ($user instanceof User) {
            $rules += [
                'current_address' => 'sometimes|nullable|string',
                'permanent_address' => 'sometimes|nullable|string',
                'phone' => 'sometimes|nullable|string|max:11',
            ];
        } elseif ($user instanceof Admin) {
            $rules['cnic'] = 'sometimes|nullable|string|size:13|unique:admins,cnic,'.$user->getKey();
        }

        $validated = $request->validate($rules);
        $isAdministrator = $user instanceof Admin || $user->role === 'admin';
        $module = $isAdministrator ? 'Admins' : 'Members/Users';
        $recordId = $user->getKey();

        if (array_key_exists('password', $validated)) {
            $validated['password_hash'] = Hash::make($validated['password']);
            unset($validated['password']);
        }

        $user->fill($validated);
        $user->save();

        app(ActivityLogger::class)->log(
            $module,
            'updated',
            ($isAdministrator ? 'Administrator' : 'User') . " account #{$recordId} updated its profile.",
            $user
        );

        return response()->json([
            'message' => 'Profile updated successfully.',
            'user' => $this->accountPayload($user->fresh()),
        ]);
    }

    private function accountPayload(User|Admin $account): array
    {
        $role = $account instanceof Admin ||
            ($account instanceof User && $account->role === 'admin')
                ? 'admin'
                : 'member';

        return [
            'id' => $account->id,
            'name' => $account->full_name,
            'email' => $account->email,
            'role' => $role,
            'account_type' => $account instanceof Admin
                ? 'administrator'
                : 'user',
            'wallet_balance' => $account instanceof User
                ? number_format((float) ($account->wallet_balance ?? 0), 2, '.', '')
                : '0.00',
        ];
    }
}
