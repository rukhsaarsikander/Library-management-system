<?php

namespace App\Services;

use Illuminate\Database\Query\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class PakistanLocationService
{
    private const LOCATION_IDS = [
        'province_id',
        'division_id',
        'district_id',
        'tehsil_id',
    ];

    public function validationRules(Request $request): array
    {
        if ($request->input('country') !== 'Pakistan') {
            return array_fill_keys(self::LOCATION_IDS, 'prohibited');
        }

        return [
            'province_id' => [
                'required',
                'integer',
                Rule::exists('tbl_province', 'id')->where(
                    fn (Builder $query) => $query->where('status', 'Y')
                ),
            ],
            'division_id' => [
                'required',
                'integer',
                Rule::exists('tbl_division', 'id')->where(
                    fn (Builder $query) => $query
                        ->where('province_id', $request->input('province_id'))
                        ->where('status', 'Y')
                ),
            ],
            'district_id' => [
                'required',
                'integer',
                Rule::exists('tbl_district', 'Id')->where(
                    fn (Builder $query) => $query
                        ->where('province_id', $request->input('province_id'))
                        ->where('division_id', $request->input('division_id'))
                        ->where('active', 'Y')
                ),
            ],
            'tehsil_id' => [
                'required',
                'integer',
                Rule::exists('tbl_tehsil', 'id')->where(
                    fn (Builder $query) => $query
                        ->where('province_id', $request->input('province_id'))
                        ->where('division_id', $request->input('division_id'))
                        ->where('district_id', $request->input('district_id'))
                        ->where('status', 1)
                        ->where('active', 'Y')
                ),
            ],
        ];
    }

    public function locationNames(array $validated): array
    {
        if (($validated['country'] ?? null) !== 'Pakistan') {
            return [
                'province' => null,
                'division' => null,
                'district' => null,
                'tehsil' => null,
            ];
        }

        return [
            'province' => DB::table('tbl_province')
                ->where('id', $validated['province_id'])
                ->value('name'),
            'division' => DB::table('tbl_division')
                ->where('id', $validated['division_id'])
                ->value('name'),
            'district' => DB::table('tbl_district')
                ->where('Id', $validated['district_id'])
                ->value('district_name'),
            'tehsil' => DB::table('tbl_tehsil')
                ->where('id', $validated['tehsil_id'])
                ->value('name'),
        ];
    }

    public function removeLocationIds(array &$attributes): void
    {
        foreach (self::LOCATION_IDS as $key) {
            unset($attributes[$key]);
        }
    }
}
