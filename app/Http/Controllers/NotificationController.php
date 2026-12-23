<?php

namespace App\Http\Controllers;

use App\Models\Notification;
use App\Services\NotificationService;
use Carbon\Carbon;
use Illuminate\Http\Request;

class NotificationController extends Controller
{
    public function __construct(
        protected NotificationService $notificationService
    ) {}

    /**
     * Halaman Pusat Notifikasi Stok
     */
    public function index(Request $request)
    {
        $highlightId = $request->integer('highlight') ?: null;

        // Jika pengguna masuk dengan parameter ?highlight={id}, langsung tandai dibaca
        if ($highlightId) {
            $highlighted = Notification::find($highlightId);
            if ($highlighted && !$highlighted->is_read) {
                $highlighted->update([
                    'is_read' => true,
                    'read_at' => now(),
                ]);
            }
        }

        $initialFeed = $this->notificationService->getInitialPayload(15, $highlightId);

        return view('notifications.index', [
            'initialFeed' => $initialFeed,
            'highlightId' => $highlightId,
        ]);
    }

    /**
     * Sumber data tunggal JSON untuk Widget Pemberitahuan Stok & Pusat Notifikasi Stok
     */
    public function feed(Request $request)
    {
        $perPage = min(50, max(1, $request->integer('per_page', 15)));
        $page = max(1, $request->integer('page', 1));
        $filter = $request->get('filter');
        $highlightId = $request->integer('highlight') ?: null;

        $payload = $this->notificationService->getFeed($perPage, $page, $filter, $highlightId);

        return response()->json($payload);
    }

    /**
     * Tandai satu notifikasi sudah dibaca (mendukung JSON AJAX & form POST)
     */
    public function markAsRead(Request $request, Notification $notification)
    {
        if (!$notification->is_read) {
            $notification->update([
                'is_read' => true,
                'read_at' => now(),
            ]);
        }

        if ($request->expectsJson()) {
            $relations = ['ingredient.unit', 'orderRecap'];
            if ($this->notificationService->hasProcurementRequestColumn()) {
                $relations[] = 'procurementRequest.user';
                $relations[] = 'procurementRequest.ingredient.unit';
            }

            $notification->load($relations);

            return response()->json([
                'success' => true,
                'notification' => $this->notificationService->serialize($notification),
                'unreadCount' => Notification::unread()->count(),
                'serverTimeUtc' => Carbon::now('UTC')->toIso8601String(),
            ]);
        }

        return redirect()->back()->with('success', 'Notifikasi telah ditandai dibaca.');
    }

    /**
     * Tandai semua notifikasi sudah dibaca (mendukung JSON AJAX & form POST)
     */
    public function markAllAsRead(Request $request)
    {
        Notification::where('is_read', false)->update([
            'is_read' => true,
            'read_at' => now(),
        ]);

        if ($request->expectsJson()) {
            return response()->json([
                'success' => true,
                'unreadCount' => 0,
                'serverTimeUtc' => Carbon::now('UTC')->toIso8601String(),
            ]);
        }

        return redirect()->back()->with('success', 'Semua notifikasi telah ditandai dibaca.');
    }
}
