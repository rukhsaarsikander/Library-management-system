<?php

namespace App\Http\Controllers;

use App\Rules\EnglishWords;
use App\Models\Admin;
use App\Models\Borrowing;
use App\Models\Fine;
use App\Models\Payment;
use App\Models\Reservation;
use App\Models\User;
use App\Models\WalletTransaction;
use App\Services\ActivityLogger;
use App\Services\PakistanLocationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;

class UserController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $users = User::query()
            ->when($request->filled('search'), function ($query) use ($request): void {
                $search = '%' . $request->query('search') . '%';

                $query->where(function ($subQuery) use ($search): void {
                    $subQuery->where('full_name', 'like', $search)
                        ->orWhere('email', 'like', $search)
                        ->orWhere('phone', 'like', $search)
                        ->orWhere('cnic', 'like', $search);
                });
            })
            ->when(
                $request->filled('role'),
                fn ($query) => $query->where('role', $request->query('role'))
            )
            ->orderByDesc('id')
            ->paginate(min(max((int) $request->query('per_page', 15), 1), 100));

        return response()->json($users);
    }

    public function store(Request $request): JsonResponse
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
            'country' => 'sometimes|required|string|max:100',
            ...$locationService->validationRules($request),
            'cnic' => 'required|digits:13',
            'issuance_date' => 'required|date|before_or_equal:today',
            'lifetime_cnic' => 'required|boolean',

            'expiry_date' => [
                Rule::requiredIf(! $request->boolean('lifetime_cnic')),
                'nullable',
                'date',
                'after:today',
            ],

            'password' => 'required|string|min:8|confirmed',
            'current_address' => 'required|string',
            'permanent_address' => 'required|string',
            'role' => 'sometimes|required|in:user,admin',
        ]);

        $password = $validated['password'];
        unset($validated['password']);

        $actor = $request->user();
        $locationValues = [];
        if (array_key_exists('country', $validated)) {
            $locationValues = $locationService->locationNames($validated);
            $locationService->removeLocationIds($validated);
        }

        $user = User::create([
            ...$validated,
            ...$locationValues,
            'expiry_date' => $validated['lifetime_cnic']
                ? null
                : $validated['expiry_date'],
            'password_hash' => Hash::make($password),
            'role' => $validated['role'] ?? 'user',
            'updated_by' => $actor instanceof Admin
                ? $actor->getKey()
                : null,
        ]);

        app(ActivityLogger::class)->log(
            $user->role === 'admin' ? 'Admins' : 'Members/Users',
            'created',
            "User account #{$user->id} was created.",
            $user,
            null,
            ['role' => $user->role]
        );

        return response()->json([
            'message' => 'Member created successfully.',
            'user' => $user,
        ], 201);
    }

    public function show(int $id): JsonResponse
    {
        $user = User::findOrFail($id);

        return response()->json([
            'user' => $user,
            'borrowings' => Borrowing::with('bookCopy.book:id,title,isbn')
                ->where('user_id', $user->id)
                ->orderByDesc('id')
                ->get(),
            'fines' => Fine::with(['payments', 'borrowing.bookCopy.book:id,title'])
                ->where('user_id', $user->id)
                ->orderByDesc('id')
                ->get(),
            'outstanding_balance' => (string) Fine::where('user_id', $user->id)
                ->whereNotIn('status', ['paid', 'waived'])
                ->selectRaw('COALESCE(SUM(amount - paid_amount), 0) as outstanding')
                ->value('outstanding'),
            'wallet_balance' => number_format((float) ($user->wallet_balance ?? 0), 2, '.', ''),
            'wallet_transactions' => WalletTransaction::with('fine.borrowing.bookCopy.book:id,title')
                ->where('user_id', $user->id)
                ->orderByDesc('id')
                ->limit(25)
                ->get(),
        ]);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $user = User::findOrFail($id);
        $locationService = app(PakistanLocationService::class);
        $locationRequest = clone $request;
        $locationIds = ['province_id', 'division_id', 'district_id', 'tehsil_id'];
        if (
            ! $request->exists('country')
            && collect($locationIds)->contains(fn (string $key) => $request->exists($key))
        ) {
            $locationRequest->merge(['country' => $user->country]);
        }

        $validated = $request->validate([
            'full_name' => ['sometimes', 'required', 'string', 'max:100', new EnglishWords],
            'father_name' => ['sometimes', 'nullable', 'string', 'max:100', new EnglishWords],
            'mobile_operator' => ['sometimes', 'nullable', 'string', 'max:20', new EnglishWords],

            'phone' => 'sometimes|nullable|string|max:11|unique:users,phone,' . $id,
            'email' => 'sometimes|required|email|max:150|unique:users,email,' . $id,

            // CNIC is optional during editing
            'cnic' => 'sometimes|nullable|digits:13|unique:users,cnic,' . $id,

            'issuance_date' => 'sometimes|nullable|date|before_or_equal:today',
            'lifetime_cnic' => 'sometimes|boolean',

            'expiry_date' => [
                'sometimes',
                'nullable',
                'date',
                'after:today',
            ],

            'current_address' => 'sometimes|nullable|string',
            'permanent_address' => 'sometimes|nullable|string',

            'role' => 'sometimes|required|in:admin,user',
            'password' => 'sometimes|required|string|min:8|confirmed',
            'country' => 'sometimes|required|string|max:100',
            ...$locationService->validationRules($locationRequest),
        ]);

        // Hash password only if a new password was provided
        if (array_key_exists('password', $validated)) {
            $validated['password_hash'] = Hash::make($validated['password']);
            unset($validated['password']);
        }

        // Update updated_by only when the actor is an administrator
        $actor = $request->user();

        if ($actor instanceof Admin) {
            $validated['updated_by'] = $actor->id;
        }

        if (
            array_key_exists('country', $validated)
            || collect($locationIds)->contains(fn (string $key) => array_key_exists($key, $validated))
        ) {
            $locationData = $validated;
            $locationData['country'] ??= $locationRequest->input('country');
            $locationValues = $locationService->locationNames($locationData);
            $locationService->removeLocationIds($validated);
            $validated = [...$validated, ...$locationValues];
        }

        $oldSafeValues = $user->only(['role']);
        $wasAdmin = $user->role === 'admin';

        // Only provided fields are updated
        $user->fill($validated);
        $user->save();

        app(ActivityLogger::class)->log(
            $wasAdmin || $user->role === 'admin' ? 'Admins' : 'Members/Users',
            'updated',
            "User account #{$user->id} was updated.",
            $user,
            $oldSafeValues,
            $user->only(['role'])
        );

        return response()->json([
            'message' => 'User updated successfully.',
            'user' => $user->fresh(),
        ]);
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $user = User::findOrFail($id);
        $actor = $request->user();

        if ($actor instanceof User && $actor->is($user)) {
            return response()->json([
                'message' => 'You cannot delete the account currently in use.',
            ], 409);
        }

        if (
            Borrowing::where('user_id', $id)->exists()
            || Borrowing::where('issued_by', $id)->exists()
            || Borrowing::where('returned_to', $id)->exists()
            || Fine::where('user_id', $id)->exists()
            || Reservation::where('user_id', $id)->exists()
            || Payment::where('received_by', $id)->exists()
            || WalletTransaction::where('user_id', $id)->exists()
        ) {
            return response()->json([
                'message' => 'This account is linked to library history and cannot be deleted.',
            ], 409);
        }

        $oldSafeValues = $user->only(['role']);
        $module = $user->role === 'admin' ? 'Admins' : 'Members/Users';
        $userId = $user->id;
        $user->delete();

        app(ActivityLogger::class)->log(
            $module,
            'deleted',
            "User account #{$userId} was deleted.",
            $user,
            $oldSafeValues
        );

        return response()->json([
            'message' => 'Member deleted successfully.',
        ]);
    }

    public function administrators(Request $request): JsonResponse
    {
        $administrators = Admin::query()
            ->when($request->filled('search'), function ($query) use ($request): void {
                $search = '%' . $request->query('search') . '%';

                $query->where(function ($subQuery) use ($search): void {
                    $subQuery->where('full_name', 'like', $search)
                        ->orWhere('email', 'like', $search)
                        ->orWhere('cnic', 'like', $search);
                });
            })
            ->orderByDesc('id')
            ->paginate(min(max((int) $request->query('per_page', 15), 1), 100));

        return response()->json($administrators);
    }

    public function updateAdministrator(Request $request, int $id): JsonResponse
    {
        $administrator = Admin::findOrFail($id);

        $validated = $request->validate([
            'full_name' => ['sometimes', 'required', 'string', 'max:100', new EnglishWords],
            'email' => 'sometimes|required|email|max:150|unique:admins,email,' . $id,
            'cnic' => 'sometimes|nullable|string|size:13|unique:admins,cnic,' . $id,
            'password' => 'sometimes|required|string|min:8|confirmed',
        ]);

        if (array_key_exists('password', $validated)) {
            $validated['password_hash'] = Hash::make($validated['password']);
            unset($validated['password']);
        }

        $administrator->fill($validated);
        $administrator->save();

        app(ActivityLogger::class)->log(
            'Admins',
            'updated',
            "Administrator account #{$administrator->id} was updated.",
            $administrator
        );

        return response()->json([
            'message' => 'Administrator updated successfully.',
            'administrator' => $administrator->fresh(),
        ]);
    }
}
