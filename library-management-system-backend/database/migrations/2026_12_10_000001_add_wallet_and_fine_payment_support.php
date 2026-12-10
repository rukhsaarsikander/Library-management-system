<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('users') && ! Schema::hasColumn('users', 'wallet_balance')) {
            Schema::table('users', function (Blueprint $table): void {
                $table->decimal('wallet_balance', 10, 2)->default(0.00)->after('role');
            });
        }

        if (! Schema::hasTable('wallet_transactions')) {
            Schema::create('wallet_transactions', function (Blueprint $table): void {
                $table->id();
                $table->unsignedBigInteger('user_id')->index();
                $table->unsignedBigInteger('fine_id')->nullable()->index();
                $table->unsignedBigInteger('payment_id')->nullable()->index();
                $table->string('type', 20);
                $table->decimal('amount', 10, 2);
                $table->decimal('balance_after', 10, 2);
                $table->string('description', 255);
                $table->unsignedBigInteger('created_by')->nullable();
                $table->timestamp('created_at')->useCurrent();
            });
        }

        if (Schema::hasTable('payments')) {
            $driver = DB::getDriverName();
            $hasFk = false;

            if (in_array($driver, ['mysql', 'mariadb'], true)) {
                $hasFk = DB::table('information_schema.TABLE_CONSTRAINTS')
                    ->where('CONSTRAINT_SCHEMA', DB::getDatabaseName())
                    ->where('TABLE_NAME', 'payments')
                    ->where('CONSTRAINT_NAME', 'fk_payment_receiver')
                    ->where('CONSTRAINT_TYPE', 'FOREIGN KEY')
                    ->exists();
            }

            if ($hasFk) {
                Schema::table('payments', function (Blueprint $table): void {
                    $table->dropForeign('fk_payment_receiver');
                });
            }

            Schema::table('payments', function (Blueprint $table) use ($driver): void {
                if (Schema::hasColumn('payments', 'received_by')) {
                    if (in_array($driver, ['mysql', 'mariadb'], true)) {
                        $table->integer('received_by')->nullable()->change();
                    } else {
                        $table->unsignedBigInteger('received_by')->nullable()->change();
                    }
                }

                if (Schema::hasColumn('payments', 'payment_method')) {
                    $table->string('payment_method', 50)->default('cash')->change();
                }

                if (! Schema::hasColumn('payments', 'wallet_used')) {
                    $table->decimal('wallet_used', 10, 2)->default(0.00)->after('amount');
                }

                if (! Schema::hasColumn('payments', 'wallet_credited')) {
                    $table->decimal('wallet_credited', 10, 2)->default(0.00)->after('wallet_used');
                }
            });

            if (in_array($driver, ['mysql', 'mariadb'], true) && Schema::hasColumn('payments', 'received_by')) {
                Schema::table('payments', function (Blueprint $table): void {
                    $table->foreign('received_by', 'fk_payment_receiver')
                        ->references('id')
                        ->on('users')
                        ->onUpdate('cascade');
                });
            }
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('payments')) {
            Schema::table('payments', function (Blueprint $table): void {
                if (Schema::hasColumn('payments', 'wallet_credited')) {
                    $table->dropColumn('wallet_credited');
                }
                if (Schema::hasColumn('payments', 'wallet_used')) {
                    $table->dropColumn('wallet_used');
                }
            });
        }

        Schema::dropIfExists('wallet_transactions');

        if (Schema::hasTable('users') && Schema::hasColumn('users', 'wallet_balance')) {
            Schema::table('users', function (Blueprint $table): void {
                $table->dropColumn('wallet_balance');
            });
        }
    }
};
