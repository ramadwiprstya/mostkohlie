<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('notifications', function (Blueprint $table) {
            if (!Schema::hasColumn('notifications', 'procurement_request_id')) {
                $table->foreignId('procurement_request_id')
                    ->nullable()
                    ->after('order_recap_id')
                    ->constrained('procurement_requests')
                    ->nullOnDelete();
            }

            if (!Schema::hasColumn('notifications', 'metadata')) {
                $table->json('metadata')->nullable()->after('procurement_request_id');
            }

            $table->index(['type', 'procurement_request_id'], 'notifications_type_proc_req_idx');
        });
    }

    public function down(): void
    {
        Schema::table('notifications', function (Blueprint $table) {
            $table->dropIndex('notifications_type_proc_req_idx');

            if (Schema::hasColumn('notifications', 'procurement_request_id')) {
                $table->dropConstrainedForeignId('procurement_request_id');
            }

            if (Schema::hasColumn('notifications', 'metadata')) {
                $table->dropColumn('metadata');
            }
        });
    }
};
