<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class LocationController extends Controller
{
    public function index(Request $request, string $level): JsonResponse
    {
        $options = match ($level) {
            'provinces' => DB::table('tbl_province')
                ->where('status', 'Y')
                ->select('id', 'name')
                ->orderBy('name'),
            'divisions' => $this->divisions($request),
            'districts' => $this->districts($request),
            'tehsils' => $this->tehsils($request),
            default => throw ValidationException::withMessages([
                'level' => 'The requested location level is not supported.',
            ]),
        };

        return response()->json($options->get());
    }

    private function divisions(Request $request)
    {
        $validated = $request->validate([
            'province_id' => [
                'required',
                'integer',
                Rule::exists('tbl_province', 'id')->where('status', 'Y'),
            ],
        ]);

        return DB::table('tbl_division')
            ->where('province_id', $validated['province_id'])
            ->where('status', 'Y')
            ->select('id', 'name')
            ->orderBy('name');
    }

    private function districts(Request $request)
    {
        $validated = $request->validate([
            'division_id' => [
                'required',
                'integer',
                Rule::exists('tbl_division', 'id')->where('status', 'Y'),
            ],
        ]);

        return DB::table('tbl_district')
            ->where('division_id', $validated['division_id'])
            ->where('active', 'Y')
            ->select(['Id as id', 'district_name as name'])
            ->orderBy('district_name');
    }

    private function tehsils(Request $request)
    {
        $validated = $request->validate([
            'district_id' => [
                'required',
                'integer',
                Rule::exists('tbl_district', 'Id')->where('active', 'Y'),
            ],
        ]);

        return DB::table('tbl_tehsil')
            ->where('district_id', $validated['district_id'])
            ->where('status', 1)
            ->where('active', 'Y')
            ->select('id', 'name')
            ->orderBy('name');
    }
}
