@extends('layouts.app')

@section('content')
@php
    $initialNotificationPayload = [
        'feed' => $initialFeed,
        'highlightId' => $highlightId,
    ];
@endphp
<script>
    window.__INITIAL_NOTIFICATIONS__ = @json($initialNotificationPayload);
</script>

<div class="space-y-6" x-data="notificationCenter()">

    <!-- Breadcrumb -->
    <nav class="flex items-center gap-2 text-xs text-[#70746F]">
        <span>Lainnya</span>
        <span>/</span>
        <span class="font-semibold text-[#24364A]">Pusat Notifikasi Stok</span>
    </nav>

    <!-- Header -->
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2">
        <div>
            <h1 class="font-serif text-2xl sm:text-3xl font-bold text-[#24364A]">Pusat Notifikasi Stok</h1>
            <p class="text-xs sm:text-sm text-[#70746F] mt-1">Peringatan otomatis stok bahan baku menipis, habis, dan pemberitahuan transaksi operasional.</p>
        </div>

        <button type="button"
                @click="$store.notifications.markAllAsRead()"
                :disabled="$store.notifications.unreadCount === 0 || $store.notifications.markingAll"
                class="px-4 py-2.5 rounded-xl border border-[#D8CDBD] bg-[#FFFDFA] hover:bg-[#E8E1D6]/40 disabled:opacity-50 disabled:cursor-not-allowed text-[#24364A] text-xs font-bold transition shadow-xs flex items-center gap-2">
            <i data-lucide="check-check" class="w-4 h-4 text-[#39715A]"></i>
            <span x-text="$store.notifications.markingAll ? 'Memproses...' : 'Tandai Semua Telah Dibaca'"></span>
        </button>
    </div>

    <!-- Non-blocking Sync Error Banner -->
    <div x-show="$store.notifications.error && $store.notifications.items.length > 0"
         x-cloak
         class="callout-box callout-danger items-center justify-between">
        <span class="text-xs font-medium" x-text="$store.notifications.error"></span>
        <button type="button"
                @click="$store.notifications.fetchNotifications({ silent: false })"
                class="px-3 py-1.5 rounded-lg border border-[#A65043]/30 bg-white/70 text-[#A65043] text-[11px] font-bold hover:bg-white transition shrink-0">
            Coba Lagi
        </button>
    </div>

    <!-- Notification List Container -->
    <div class="bg-[#FFFDFA] rounded-3xl border border-[#D8CDBD] shadow-xs overflow-hidden divide-y divide-[#E8E1D6]">
        <!-- Loading State -->
        <template x-if="$store.notifications.loading && !$store.notifications.initialized">
            <div class="divide-y divide-[#E8E1D6]">
                <template x-for="n in 4" :key="'center-skeleton-' + n">
                    <div class="p-5 flex items-start gap-4 animate-pulse">
                        <div class="w-10 h-10 rounded-2xl bg-[#E8E1D6] shrink-0 mt-0.5"></div>
                        <div class="flex-1 space-y-2">
                            <div class="h-3.5 bg-[#E8E1D6] rounded w-1/3"></div>
                            <div class="h-3 bg-[#E8E1D6]/70 rounded w-2/3"></div>
                            <div class="h-2.5 bg-[#E8E1D6]/50 rounded w-1/4"></div>
                        </div>
                    </div>
                </template>
            </div>
        </template>

        <!-- Full Error State -->
        <template x-if="!$store.notifications.loading && $store.notifications.error && $store.notifications.items.length === 0">
            <div class="py-16 px-6 text-center space-y-3">
                <div class="flex justify-center" x-html="$store.notifications.iconByName('AlertTriangle', 'w-10 h-10 text-[#A65043]')"></div>
                <p class="font-bold text-[#24364A] text-sm">Gagal Memuat Notifikasi</p>
                <p class="text-xs text-[#70746F]" x-text="$store.notifications.error"></p>
                <button type="button"
                        @click="$store.notifications.fetchNotifications({ silent: false })"
                        class="px-4 py-2 rounded-xl border border-[#D8CDBD] bg-[#FFFDFA] hover:bg-[#E8E1D6]/40 text-[#24364A] text-xs font-bold transition">
                    Coba Lagi
                </button>
            </div>
        </template>

        <!-- Empty State -->
        <template x-if="!$store.notifications.loading && !$store.notifications.error && $store.notifications.items.length === 0">
            <div class="py-16 text-center text-xs text-[#70746F]">
                <div class="flex justify-center mb-2" x-html="$store.notifications.iconByName('BellOff', 'w-10 h-10 text-[#D8CDBD]')"></div>
                <p class="font-bold text-[#24364A] text-sm">Tidak ada notifikasi</p>
                <p class="text-[#70746F] mt-0.5">Semua peringatan stok aman dan mutasi terbaru akan muncul di sini.</p>
            </div>
        </template>

        <!-- Notification List -->
        <template x-for="notif in $store.notifications.items" :key="notif.id">
            <div :id="'notif-item-' + notif.id"
                 @click="selectItem(notif)"
                 class="p-5 flex items-start gap-4 hover:bg-[#F4F1EB]/40 transition cursor-pointer"
                 :class="{
                     'bg-[#305785]/5': !notif.isRead && $store.notifications.highlightedId !== notif.id,
                     'ring-2 ring-inset ring-[#305785] bg-[#305785]/10': $store.notifications.highlightedId === notif.id
                 }">
                <span class="p-2.5 rounded-2xl shrink-0 mt-0.5"
                      :class="[$store.notifications.typeConfig(notif.type).iconBg, $store.notifications.typeConfig(notif.type).iconText]"
                      x-html="$store.notifications.iconSvg(notif.type, 'w-5 h-5')"></span>

                <div class="flex-1 min-w-0">
                    <div class="flex items-center gap-2 mb-1 flex-wrap">
                        <h3 class="text-sm font-bold text-[#24364A]" x-text="notif.title"></h3>
                        <span x-show="!notif.isRead" class="w-2 h-2 rounded-full bg-[#A65043]"></span>
                    </div>
                    <p class="text-xs text-[#70746F] leading-relaxed" x-text="$store.notifications.descriptionFor(notif)"></p>
                    <div class="flex items-center gap-3 mt-2 flex-wrap">
                        <span class="text-[11px] text-[#70746F]"
                              :title="$store.notifications.fullDateTime(notif.createdAt)"
                              x-text="$store.notifications.relativeTime(notif.createdAt)"></span>
                        <template x-if="notif.reference && notif.reference.url && notif.reference.label">
                            <a :href="notif.reference.url"
                               @click.stop
                               class="text-[11px] font-semibold text-[#305785] hover:underline"
                               x-text="notif.reference.label"></a>
                        </template>
                    </div>
                </div>

                <button type="button"
                        x-show="!notif.isRead"
                        @click.stop="$store.notifications.markAsRead(notif.id)"
                        class="px-3 py-1.5 rounded-xl border border-[#D8CDBD] text-[#70746F] hover:text-[#24364A] hover:bg-[#E8E1D6]/40 text-[11px] font-semibold transition whitespace-nowrap">
                    Tandai Dibaca
                </button>
            </div>
        </template>
    </div>

    <!-- Load More Pagination -->
    <div x-show="$store.notifications.hasMore" x-cloak class="flex justify-center pt-2">
        <button type="button"
                @click="$store.notifications.loadMore()"
                :disabled="$store.notifications.loadingMore"
                class="px-5 py-2.5 rounded-xl border border-[#D8CDBD] bg-[#FFFDFA] hover:bg-[#E8E1D6]/40 disabled:opacity-50 text-[#24364A] text-xs font-bold transition shadow-xs">
            <span x-text="$store.notifications.loadingMore ? 'Memuat...' : 'Muat Notifikasi Lainnya'"></span>
        </button>
    </div>

</div>
@endsection
