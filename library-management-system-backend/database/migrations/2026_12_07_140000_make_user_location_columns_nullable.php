<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private const LOCATION_COLUMNS = ['province', 'division', 'district', 'tehsil'];

    public function up(): void
    {
        if (! Schema::hasTable('users')) {
            return;
        }

        foreach (self::LOCATION_COLUMNS as $column) {
            if (! Schema::hasColumn('users', $column)) {
                return;
            }
        }

        Schema::table('users', function (Blueprint $table): void {
            $table->string('province', 50)->nullable()->change();
            $table->string('division', 50)->nullable()->change();
            $table->string('district', 50)->nullable()->change();
            $table->string('tehsil', 50)->nullable()->change();
        });
    }

    public function down(): void
    {
        if (! Schema::hasTable('users')) {
            return;
        }

        foreach (self::LOCATION_COLUMNS as $column) {
            if (! Schema::hasColumn('users', $column)) {
                return;
            }
        }

        Schema::table('users', function (Blueprint $table): void {
            $table->string('province', 50)->nullable(false)->change();
            $table->string('division', 50)->nullable(false)->change();
            $table->string('district', 50)->nullable(false)->change();
            $table->string('tehsil', 50)->nullable(false)->change();
        });
    }
};
