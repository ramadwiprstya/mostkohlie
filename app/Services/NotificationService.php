<?php

namespace App\Services;

use App\Models\Ingredient;
use App\Models\Notification;
use App\Models\ProcurementRequest;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\Schema;

class NotificationService
{
    protected static ?bool $hasProcReqColumn = null;
    protected static ?bool $hasMetadataColumn = null;

    /**
     * Cek ketersediaan kolom baru agar aman jika migrasi belum dijalankan
     */
    public function hasProcurementRequestColumn(): bool
    {
        if (self::$hasProcReqColumn === null) {
            self::$hasProcReqColumn = Schema::hasColumn('notifications', 'procurement_request_id');
        }
        return self::$hasProcReqColumn;
    }

    public function hasMetadataColumn(): bool
    {
        if (self::$hasMetadataColumn === null) {
            self::$hasMetadataColumn = Schema::hasColumn('notifications', 'metadata');
        }
        return self::$hasMetadataColumn;
    }

    /**
     * Helper aman untuk membuat notifikasi lengkap dengan metadata & referensi
     */
    public function createNotification(array $attributes): Notification
    {
        if (!$this->hasProcurementRequestColumn()) {
            unset($attributes['procurement_request_id']);
        }
        if (!$this->hasMetadataColumn()) {
            unset($attributes['metadata']);
        }

        return Notification::create($attributes);
    }

    /**
     * Sinkronkan notifikasi otomatis untuk batch penerimaan yang mendekati / melewati kedaluwarsa
     * (dalam 7 hari ke depan, hari ini, atau sudah kedaluwarsa)
     */
    public function syncExpiryNotifications(int $thresholdDays = 7): void
    {
        $today = Carbon::now('Asia/Jakarta')->startOfDay();
        $thresholdDate = $today->copy()->addDays($thresholdDays)->toDateString();

        $expiringBatches = ProcurementRequest::with(['ingredient.unit'])
            ->where('status', 'selesai')
            ->whereNotNull('expiry_date')
            ->whereDate('expiry_date', '<=', $thresholdDate)
            ->orderBy('expiry_date', 'asc')
            ->get();

        foreach ($expiringBatches as $batch) {
            if (!$batch->ingredient) {
                continue;
            }

            $batchCode = $batch->invoice_number ?: $batch->request_code;
            $expiryDateStr = $batch->expiry_date->toDateString();

            // Hindari duplikasi notifikasi untuk batch yang sama
            $existsQuery = Notification::where('type', 'near_expiry');
            if ($this->hasProcurementRequestColumn()) {
                $existsQuery->where('procurement_request_id', $batch->id);
            } else {
                $existsQuery->where('ingredient_id', $batch->ingredient_id)
                    ->where('message', 'like', "%{$batchCode}%");
            }

            if ($existsQuery->exists()) {
                continue;
            }

            $expiryStart = $batch->expiry_date->copy()->startOfDay();
            $diffDays = (int) $today->diffInDays($expiryStart, false);

            if ($diffDays > 0) {
                $desc = "Batch #{$batchCode} kedaluwarsa dalam {$diffDays} hari";
            } elseif ($diffDays === 0) {
                $desc = "Batch #{$batchCode} kedaluwarsa hari ini";
            } else {
                $overdue = abs($diffDays);
                $desc = "Batch #{$batchCode} sudah kedaluwarsa ({$overdue} hari lalu)";
            }

            $this->createNotification([
                'type' => 'near_expiry',
                'title' => "{$batch->ingredient->name} mendekati kedaluwarsa",
                'message' => $desc,
                'ingredient_id' => $batch->ingredient_id,
                'procurement_request_id' => $batch->id,
                'metadata' => [
                    'reference_type' => 'batch',
                    'batch_code' => $batchCode,
                    'expiry_date' => $expiryDateStr,
                    'ingredient_name' => $batch->ingredient->name,
                ],
                'is_read' => false,
            ]);
        }
    }

    /**
     * Ambil daftar notifikasi terbaru untuk feed / widget / pusat notifikasi
     */
    public function getFeed(int $perPage = 15, int $page = 1, ?string $filter = null, ?int $highlightId = null): array
    {
        $this->syncExpiryNotifications();

        $relations = ['ingredient.unit', 'orderRecap'];
        if ($this->hasProcurementRequestColumn()) {
            $relations[] = 'procurementRequest.user';
            $relations[] = 'procurementRequest.ingredient.unit';
        }

        $query = Notification::with($relations)
            ->orderByDesc('created_at')
            ->orderByDesc('id');

        if ($filter === 'unread') {
            $query->where('is_read', false);
        } elseif ($filter && $filter !== 'all') {
            $query->where('type', $filter);
        }

        /** @var LengthAwarePaginator $paginator */
        $paginator = $query->paginate($perPage, ['*'], 'page', $page);
        $items = $paginator->getCollection()->map(fn (Notification $n) => $this->serialize($n))->values()->all();

        // Jika ada highlightId yang diminta dan belum ada di halaman saat ini, sertakan agar bisa disorot
        if ($highlightId && !collect($items)->contains('id', $highlightId)) {
            $highlighted = Notification::with($relations)->find($highlightId);
            if ($highlighted) {
                array_unshift($items, $this->serialize($highlighted));
            }
        }

        $unreadItems = Notification::with($relations)
            ->unread()
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->take(8)
            ->get()
            ->map(fn (Notification $n) => $this->serialize($n))
            ->values()
            ->all();

        return [
            'notifications' => $items,
            'unreadNotifications' => $unreadItems,
            'unreadCount' => Notification::unread()->count(),
            'total' => $paginator->total(),
            'currentPage' => $paginator->currentPage(),
            'lastPage' => $paginator->lastPage(),
            'perPage' => $paginator->perPage(),
            'hasMore' => $paginator->hasMorePages(),
            'serverTimeUtc' => Carbon::now('UTC')->toIso8601String(),
        ];
    }

    /**
     * Ambil notifikasi terbaru (untuk initial render widget / pusat)
     */
    public function getInitialPayload(int $limit = 15, ?int $highlightId = null): array
    {
        return $this->getFeed($limit, 1, null, $highlightId);
    }

    /**
     * Serialisasi satu notifikasi ke format standar yang dipakai bersama oleh Widget & Pusat Notifikasi
     */
    public function serialize(Notification $notification): array
    {
        $meta = $this->hasMetadataColumn() && is_array($notification->metadata)
            ? $notification->metadata
            : [];

        $type = $this->normalizeType($notification->type, $notification, $meta);
        $ingredient = $notification->ingredient;
        $orderRecap = $notification->orderRecap;
        $procRequest = $this->hasProcurementRequestColumn() ? $notification->procurementRequest : null;

        $unitSymbol = $ingredient?->unit?->symbol ?? ($meta['unit_symbol'] ?? null);
        $ingredientName = $ingredient?->name ?? ($meta['ingredient_name'] ?? null);

        // Referensi batch & kedaluwarsa
        $batchCode = $meta['batch_code']
            ?? ($procRequest ? ($procRequest->invoice_number ?: $procRequest->request_code) : null);

        $expiryDate = $meta['expiry_date']
            ?? ($procRequest?->expiry_date?->toDateString());

        // Jika tipe near_expiry tapi batchCode belum ada di meta, coba ekstrak dari teks pesan (#CODE)
        if ($type === 'near_expiry' && !$batchCode && preg_match('/#([A-Za-z0-9\-_]+)/', (string) $notification->message, $m)) {
            $batchCode = $m[1];
        }

        // Referensi pengaju pengadaan
        $requesterName = $meta['requester_name'] ?? $procRequest?->user?->name ?? null;
        $quantityRequested = isset($meta['quantity'])
            ? (float) $meta['quantity']
            : ($procRequest ? (float) $procRequest->quantity_requested : null);

        // Tentukan referensi terkait (item / batch / request / recap)
        $refType = $meta['reference_type'] ?? null;
        $refId = null;
        $refCode = null;
        $refLabel = null;
        $refUrl = null;

        if ($type === 'near_expiry') {
            $refType = 'batch';
            $refId = $procRequest?->id ?? $notification->procurement_request_id;
            $refCode = $batchCode;
            $refLabel = $batchCode ? "Batch #{$batchCode}" : ($ingredientName ?: 'Batch Stok');
            $refUrl = route('ingredients.index', ['tab' => 'rekap', 'search' => $batchCode]);
        } elseif (in_array($type, ['procurement_requested', 'procurement_approved', 'procurement_rejected'], true)) {
            $refType = 'procurement_request';
            $refId = $procRequest?->id ?? $notification->procurement_request_id;
            $refCode = $meta['request_code'] ?? $procRequest?->request_code;
            $refLabel = $refCode ?: ($ingredientName ? "Pengadaan {$ingredientName}" : 'Request Pengadaan');
            $refUrl = route('procurement-requests.index', $refCode ? ['search' => $refCode] : []);
        } elseif ($orderRecap) {
            $refType = 'order_recap';
            $refId = $orderRecap->id;
            $refCode = $orderRecap->transaction_code;
            $refLabel = $orderRecap->transaction_code;
            $refUrl = route('order-recaps.show', $orderRecap);
        } elseif ($type === 'emergency_purchase') {
            $refType = 'emergency_purchase';
            $refId = $meta['emergency_purchase_id'] ?? null;
            $refCode = $meta['purchase_code'] ?? null;
            $refLabel = $refCode ?: ($ingredientName ?: 'Pembelian Darurat');
            $refUrl = route('emergency-purchases.index', $refCode ? ['search' => $refCode] : []);
        } elseif ($ingredient) {
            $refType = 'ingredient';
            $refId = $ingredient->id;
            $refCode = $ingredient->code;
            $refLabel = $ingredient->name;
            $refUrl = route('monitoring.index', ['search' => $ingredient->name]);
        }

        $createdAtUtc = $notification->created_at
            ? $notification->created_at->copy()->utc()->toIso8601String()
            : Carbon::now('UTC')->toIso8601String();

        $readAtUtc = $notification->read_at
            ? $notification->read_at->copy()->utc()->toIso8601String()
            : null;

        return [
            'id' => $notification->id,
            'type' => $type,
            'title' => $notification->title,
            'description' => $notification->message,
            'message' => $notification->message,
            'createdAt' => $createdAtUtc,
            'isRead' => (bool) $notification->is_read,
            'readAt' => $readAtUtc,
            'reference' => [
                'type' => $refType,
                'id' => $refId,
                'code' => $refCode,
                'label' => $refLabel,
                'url' => $refUrl,
                'ingredientId' => $notification->ingredient_id,
                'ingredientName' => $ingredientName,
                'currentStock' => $ingredient ? (float) $ingredient->current_stock : (isset($meta['current_stock']) ? (float) $meta['current_stock'] : null),
                'minStock' => $ingredient ? (float) $ingredient->min_stock : (isset($meta['min_stock']) ? (float) $meta['min_stock'] : null),
                'unitSymbol' => $unitSymbol,
                'orderRecapId' => $notification->order_recap_id,
                'orderRecapCode' => $orderRecap?->transaction_code,
                'procurementRequestId' => $this->hasProcurementRequestColumn() ? $notification->procurement_request_id : null,
                'batchCode' => $batchCode,
                'expiryDate' => $expiryDate,
                'requesterName' => $requesterName,
                'quantity' => $quantityRequested,
            ],
        ];
    }

    /**
     * Normalisasi tipe notifikasi agar seragam di seluruh sistem
     */
    protected function normalizeType(string $rawType, Notification $notification, array $meta): string
    {
        return match ($rawType) {
            'expiring_soon', 'expiry_warning', 'near_expiry' => 'near_expiry',
            'stock_almost_empty', 'almost_empty' => 'almost_empty',
            default => $rawType,
        };
    }

    /**
     * Format angka stok secara konsisten dengan standar lokal Indonesia
     */
    public static function formatNumber(float $value): string
    {
        $decimals = floor($value) == $value ? 0 : 1;
        return number_format($value, $decimals, ',', '.');
    }
}
