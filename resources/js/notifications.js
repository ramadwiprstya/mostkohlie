import { createElement, icons } from 'lucide';

const SHORT_MONTHS_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const FULL_MONTHS_ID = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];
const RELATIVE_REFRESH_MS = 30_000;
const POLL_INTERVAL_MS = 30_000;
const SYNC_CHANNEL_NAME = 'kohlie_notifications_sync';
const SYNC_STORAGE_KEY = 'kohlie_notifications_sync_event';

/**
 * Konfigurasi tampilan tunggal per tipe notifikasi (digunakan bersama di Widget & Pusat Notifikasi)
 */
export const NOTIFICATION_TYPE_CONFIG = {
    stock_low: {
        label: 'Stok Menipis',
        icon: 'AlertTriangle',
        iconBg: 'bg-[#FAF0DD]',
        iconText: 'text-[#A16A28]',
    },
    near_expiry: {
        label: 'Mendekati Kedaluwarsa',
        icon: 'Clock',
        iconBg: 'bg-[#F8E8E5]',
        iconText: 'text-[#A65043]',
    },
    procurement_requested: {
        label: 'Request Pengadaan Baru',
        icon: 'FilePlus',
        iconBg: 'bg-[#EAF4EF]',
        iconText: 'text-[#39715A]',
    },
    almost_empty: {
        label: 'Hampir Habis',
        icon: 'AlertCircle',
        iconBg: 'bg-[#FAF0DD]',
        iconText: 'text-[#A16A28]',
    },
    stock_empty: {
        label: 'Stok Habis',
        icon: 'AlertCircle',
        iconBg: 'bg-[#F8E8E5]',
        iconText: 'text-[#A65043]',
    },
    procurement_approved: {
        label: 'Pengadaan Disetujui',
        icon: 'CheckCircle2',
        iconBg: 'bg-[#EAF4EF]',
        iconText: 'text-[#39715A]',
    },
    procurement_rejected: {
        label: 'Pengadaan Ditolak',
        icon: 'XCircle',
        iconBg: 'bg-[#F8E8E5]',
        iconText: 'text-[#A65043]',
    },
    stock_restocked: {
        label: 'Stok Masuk',
        icon: 'CheckCircle2',
        iconBg: 'bg-[#EAF4EF]',
        iconText: 'text-[#39715A]',
    },
    emergency_purchase: {
        label: 'Pembelian Darurat',
        icon: 'ShieldAlert',
        iconBg: 'bg-[#305785]/10',
        iconText: 'text-[#305785]',
    },
};

const DEFAULT_TYPE_CONFIG = {
    label: 'Pemberitahuan',
    icon: 'Bell',
    iconBg: 'bg-[#305785]/10',
    iconText: 'text-[#305785]',
};

const iconHtmlCache = new Map();

export function getTypeConfig(type) {
    return NOTIFICATION_TYPE_CONFIG[type] || DEFAULT_TYPE_CONFIG;
}

export function renderIconByName(iconName, className = 'w-4 h-4') {
    const cacheKey = `${iconName}|${className}`;
    if (iconHtmlCache.has(cacheKey)) {
        return iconHtmlCache.get(cacheKey);
    }

    const iconNode = icons[iconName] || icons.Bell;
    if (!iconNode) {
        return '';
    }

    const svgEl = createElement(iconNode, {
        class: className,
        'aria-hidden': 'true',
    });
    const html = svgEl.outerHTML;
    iconHtmlCache.set(cacheKey, html);
    return html;
}

export function renderTypeIcon(type, className = 'w-4 h-4') {
    const config = getTypeConfig(type);
    return renderIconByName(config.icon, className);
}

/**
 * Hitung waktu relatif dari timestamp UTC terhadap waktu sekarang di zona waktu pengguna
 * - < 1 menit: "Baru saja"
 * - < 60 menit: "X menit lalu"
 * - < 24 jam: "X jam lalu"
 * - < 7 hari: "X hari lalu"
 * - >= 7 hari: "12 Des 2026, 14.30"
 */
export function formatRelativeTime(isoUtc, nowMs = Date.now()) {
    if (!isoUtc) return '-';
    const date = new Date(isoUtc);
    if (Number.isNaN(date.getTime())) return '-';

    const diffSec = Math.floor((nowMs - date.getTime()) / 1000);
    if (diffSec < 60) {
        return 'Baru saja';
    }

    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) {
        return `${diffMin} menit lalu`;
    }

    const diffHours = Math.floor(diffMin / 60);
    if (diffHours < 24) {
        return `${diffHours} jam lalu`;
    }

    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 7) {
        return `${diffDays} hari lalu`;
    }

    const day = date.getDate();
    const month = SHORT_MONTHS_ID[date.getMonth()];
    const year = date.getFullYear();
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${day} ${month} ${year}, ${hours}.${minutes}`;
}

/**
 * Format tanggal dan jam lengkap (zona waktu pengguna) untuk tooltip saat hover
 */
export function formatFullDateTime(isoUtc) {
    if (!isoUtc) return '';
    const date = new Date(isoUtc);
    if (Number.isNaN(date.getTime())) return '';

    try {
        return new Intl.DateTimeFormat('id-ID', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            timeZoneName: 'short',
        }).format(date);
    } catch {
        const day = date.getDate();
        const month = FULL_MONTHS_ID[date.getMonth()];
        const year = date.getFullYear();
        const hours = String(date.getHours()).padStart(2, '0');
        const minutes = String(date.getMinutes()).padStart(2, '0');
        const seconds = String(date.getSeconds()).padStart(2, '0');
        return `${day} ${month} ${year}, ${hours}.${minutes}.${seconds}`;
    }
}

/**
 * Hitung deskripsi kedaluwarsa secara dinamis dari expiryDate (YYYY-MM-DD)
 * Mendukung: "dalam X hari", "hari ini", dan "sudah kedaluwarsa"
 */
export function formatExpiryDescription(notif, nowMs = Date.now()) {
    const expiryDateStr = notif?.reference?.expiryDate;
    if (!expiryDateStr) {
        return notif?.description || notif?.message || '';
    }

    const parts = String(expiryDateStr).slice(0, 10).split('-').map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) {
        return notif?.description || notif?.message || '';
    }

    const expiryStart = new Date(parts[0], parts[1] - 1, parts[2]);
    const nowDate = new Date(nowMs);
    const todayStart = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate());

    const diffDays = Math.round((expiryStart.getTime() - todayStart.getTime()) / 86_400_000);
    const rawBatch = notif?.reference?.batchCode ? String(notif.reference.batchCode).replace(/^#/, '') : null;
    const batchLabel = rawBatch ? `Batch #${rawBatch}` : 'Batch stok';

    if (diffDays > 0) {
        return `${batchLabel} kedaluwarsa dalam ${diffDays} hari`;
    }
    if (diffDays === 0) {
        return `${batchLabel} kedaluwarsa hari ini`;
    }
    const overdueDays = Math.abs(diffDays);
    return `${batchLabel} sudah kedaluwarsa (${overdueDays} hari lalu)`;
}

/**
 * Daftarkan Alpine Store tunggal & komponen untuk Widget Pemberitahuan Stok dan Pusat Notifikasi Stok
 */
export function registerNotificationModule(Alpine) {
    let relativeTimer = null;
    let pollTimer = null;
    let subscriberCount = 0;
    let broadcastChannel = null;
    let listenersBound = false;
    let inFlightFetch = null;

    const getConfig = () => {
        const cfg = window.__NOTIFICATION_CONFIG__ || {};
        const csrfMeta = document.head.querySelector('meta[name="csrf-token"]');
        return {
            feedUrl: cfg.feedUrl || '/notifications/feed',
            indexUrl: cfg.indexUrl || '/notifications',
            readUrlTemplate: cfg.readUrlTemplate || '/notifications/__ID__/read',
            readAllUrl: cfg.readAllUrl || '/notifications/read-all',
            csrfToken: csrfMeta ? csrfMeta.content : '',
            initialUnreadCount: typeof cfg.initialUnreadCount === 'number' ? cfg.initialUnreadCount : 0,
        };
    };

    const normalizeList = (list) => {
        const seen = new Map();
        for (const item of list) {
            if (item && item.id != null) {
                seen.set(Number(item.id), {
                    ...item,
                    id: Number(item.id),
                    isRead: Boolean(item.isRead),
                });
            }
        }
        return Array.from(seen.values()).sort((a, b) => {
            const timeDiff = new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
            if (timeDiff !== 0) return timeDiff;
            return b.id - a.id;
        });
    };

    const store = {
        items: [],
        unreadItems: [],
        unreadCount: 0,
        total: 0,
        currentPage: 1,
        lastPage: 1,
        perPage: 15,
        hasMore: false,
        loading: false,
        loadingMore: false,
        markingAll: false,
        error: null,
        initialized: false,
        highlightedId: null,
        nowTick: Date.now(),

        get recentItems() {
            const source = this.unreadItems.length > 0 ? this.unreadItems : this.items;
            return source.filter((n) => !n.isRead).slice(0, 8);
        },

        hydrate(initialPayload, highlightId = null) {
            if (!initialPayload) return;
            this.items = normalizeList(initialPayload.notifications || []);
            this.unreadItems = Array.isArray(initialPayload.unreadNotifications)
                ? normalizeList(initialPayload.unreadNotifications).filter((n) => !n.isRead)
                : this.items.filter((n) => !n.isRead).slice(0, 8);
            this.unreadCount = Number(initialPayload.unreadCount ?? 0);
            this.total = Number(initialPayload.total ?? this.items.length);
            this.currentPage = Number(initialPayload.currentPage ?? 1);
            this.lastPage = Number(initialPayload.lastPage ?? 1);
            this.perPage = Number(initialPayload.perPage ?? 15);
            this.hasMore = Boolean(initialPayload.hasMore ?? (this.currentPage < this.lastPage));
            this.error = null;
            this.loading = false;
            this.initialized = true;
            this.nowTick = Date.now();

            if (highlightId) {
                this.highlightItem(Number(highlightId));
            }
        },

        bootstrap() {
            const cfg = getConfig();
            if (!this.initialized) {
                this.unreadCount = cfg.initialUnreadCount;
            }
            if (window.__INITIAL_NOTIFICATIONS__) {
                this.hydrate(
                    window.__INITIAL_NOTIFICATIONS__.feed,
                    window.__INITIAL_NOTIFICATIONS__.highlightId
                );
            }
        },

        attach() {
            this.bootstrap();
            subscriberCount += 1;

            if (subscriberCount === 1) {
                this._startLifecycle();
            }

            if (!this.initialized) {
                this.fetchNotifications({ silent: false });
            }
        },

        detach() {
            subscriberCount = Math.max(0, subscriberCount - 1);
            if (subscriberCount === 0) {
                this._stopLifecycle();
            }
        },

        tickNow() {
            this.nowTick = Date.now();
        },

        _handleVisibilityChange() {
            if (document.visibilityState === 'visible') {
                this.tickNow();
                this.fetchNotifications({ silent: true });
            }
        },

        _handleWindowFocus() {
            this.tickNow();
        },

        _handleSyncPayload(payload) {
            if (!payload || !payload.action) return;

            if (payload.action === 'mark_read' && payload.id) {
                const targetId = Number(payload.id);
                const item = this.items.find((n) => n.id === targetId);
                if (item && !item.isRead) {
                    item.isRead = true;
                    item.readAt = payload.readAt || new Date().toISOString();
                }
                this.unreadItems = this.unreadItems.filter((n) => n.id !== targetId);
                if (typeof payload.unreadCount === 'number') {
                    this.unreadCount = payload.unreadCount;
                } else {
                    this.unreadCount = Math.max(0, this.unreadCount - 1);
                }
            } else if (payload.action === 'mark_all_read') {
                const nowIso = new Date().toISOString();
                this.items.forEach((item) => {
                    if (!item.isRead) {
                        item.isRead = true;
                        item.readAt = nowIso;
                    }
                });
                this.unreadItems = [];
                this.unreadCount = 0;
            } else if (payload.action === 'refresh') {
                this.fetchNotifications({ silent: true });
            }
        },

        _handleStorageEvent(event) {
            if (event.key !== SYNC_STORAGE_KEY || !event.newValue) return;
            try {
                const parsed = JSON.parse(event.newValue);
                this._handleSyncPayload(parsed);
            } catch {
                // ignore malformed storage sync event
            }
        },

        _broadcast(payload) {
            const enriched = { ...payload, ts: Date.now() };
            if (broadcastChannel) {
                try {
                    broadcastChannel.postMessage(enriched);
                } catch {
                    // ignore closed channel errors
                }
            }
            try {
                localStorage.setItem(SYNC_STORAGE_KEY, JSON.stringify(enriched));
            } catch {
                // ignore storage quota / private mode errors
            }
        },

        _startLifecycle() {
            const getStore = () => Alpine.store('notifications');

            this._boundVisibility = () => getStore()._handleVisibilityChange();
            this._boundFocus = () => getStore()._handleWindowFocus();
            this._boundStorage = (e) => getStore()._handleStorageEvent(e);
            this._boundUnload = () => getStore()._stopLifecycle();

            if (!relativeTimer) {
                relativeTimer = setInterval(() => getStore().tickNow(), RELATIVE_REFRESH_MS);
            }
            if (!pollTimer) {
                pollTimer = setInterval(() => {
                    if (document.visibilityState === 'visible') {
                        getStore().fetchNotifications({ silent: true });
                    }
                }, POLL_INTERVAL_MS);
            }

            if (!listenersBound) {
                document.addEventListener('visibilitychange', this._boundVisibility);
                window.addEventListener('focus', this._boundFocus);
                window.addEventListener('storage', this._boundStorage);
                window.addEventListener('beforeunload', this._boundUnload);
                listenersBound = true;
            }

            if (typeof BroadcastChannel !== 'undefined' && !broadcastChannel) {
                try {
                    broadcastChannel = new BroadcastChannel(SYNC_CHANNEL_NAME);
                    broadcastChannel.onmessage = (event) => getStore()._handleSyncPayload(event.data);
                } catch {
                    broadcastChannel = null;
                }
            }
        },

        _stopLifecycle() {
            if (relativeTimer) {
                clearInterval(relativeTimer);
                relativeTimer = null;
            }
            if (pollTimer) {
                clearInterval(pollTimer);
                pollTimer = null;
            }
            if (listenersBound) {
                document.removeEventListener('visibilitychange', this._boundVisibility);
                window.removeEventListener('focus', this._boundFocus);
                window.removeEventListener('storage', this._boundStorage);
                window.removeEventListener('beforeunload', this._boundUnload);
                listenersBound = false;
            }
            if (broadcastChannel) {
                try {
                    broadcastChannel.close();
                } catch {
                    // ignore
                }
                broadcastChannel = null;
            }
        },

        async fetchNotifications({ silent = false, page = 1, append = false } = {}) {
            if (inFlightFetch && silent && !append) {
                return inFlightFetch;
            }

            const cfg = getConfig();
            if (append) {
                this.loadingMore = true;
            } else if (!silent || !this.initialized) {
                this.loading = true;
            }

            if (!silent) {
                this.error = null;
            }

            const params = new URLSearchParams({
                page: String(page),
                per_page: String(append ? this.perPage : Math.max(this.perPage, this.items.length || 15)),
            });

            if (this.highlightedId) {
                params.set('highlight', String(this.highlightedId));
            }

            const run = (async () => {
                try {
                    const response = await fetch(`${cfg.feedUrl}?${params.toString()}`, {
                        method: 'GET',
                        headers: {
                            Accept: 'application/json',
                            'X-Requested-With': 'XMLHttpRequest',
                        },
                        credentials: 'same-origin',
                    });

                    if (!response.ok) {
                        throw new Error(`HTTP ${response.status}`);
                    }

                    const data = await response.json();
                    const incoming = data.notifications || [];

                    if (append) {
                        this.items = normalizeList([...this.items, ...incoming]);
                        this.currentPage = Number(data.currentPage ?? page);
                    } else {
                        this.items = normalizeList(incoming);
                        this.currentPage = Number(data.currentPage ?? 1);
                    }

                    if (Array.isArray(data.unreadNotifications)) {
                        this.unreadItems = normalizeList(data.unreadNotifications).filter((n) => !n.isRead);
                    } else {
                        this.unreadItems = this.items.filter((n) => !n.isRead).slice(0, 8);
                    }

                    this.unreadCount = Number(data.unreadCount ?? 0);
                    this.total = Number(data.total ?? this.items.length);
                    this.lastPage = Number(data.lastPage ?? 1);
                    this.hasMore = Boolean(data.hasMore ?? (this.currentPage < this.lastPage));
                    this.error = null;
                    this.initialized = true;
                    this.nowTick = Date.now();
                } catch (err) {
                    if (!silent || !this.initialized) {
                        this.error = 'Gagal memuat pemberitahuan stok. Silakan coba lagi.';
                    }
                } finally {
                    this.loading = false;
                    this.loadingMore = false;
                    inFlightFetch = null;
                }
            })();

            if (!append) {
                inFlightFetch = run;
            }
            return run;
        },

        async loadMore() {
            if (this.loadingMore || !this.hasMore) return;
            await this.fetchNotifications({
                silent: true,
                page: this.currentPage + 1,
                append: true,
            });
        },

        async markAsRead(id, { keepalive = false } = {}) {
            const targetId = Number(id);
            const item = this.items.find((n) => n.id === targetId);
            const prevUnreadItem = this.unreadItems.find((n) => n.id === targetId) || null;
            const wasUnread = (item && !item.isRead) || Boolean(prevUnreadItem);

            // Optimistic update: langsung hilangkan dari widget & ubah status di pusat notifikasi
            if (item && !item.isRead) {
                item.isRead = true;
                item.readAt = new Date().toISOString();
            }
            if (prevUnreadItem) {
                this.unreadItems = this.unreadItems.filter((n) => n.id !== targetId);
            }
            if (wasUnread) {
                this.unreadCount = Math.max(0, this.unreadCount - 1);
            }

            const cfg = getConfig();
            const url = cfg.readUrlTemplate.replace('__ID__', String(targetId));

            try {
                const response = await fetch(url, {
                    method: 'POST',
                    headers: {
                        Accept: 'application/json',
                        'Content-Type': 'application/json',
                        'X-CSRF-TOKEN': cfg.csrfToken,
                        'X-Requested-With': 'XMLHttpRequest',
                    },
                    credentials: 'same-origin',
                    keepalive,
                    body: JSON.stringify({}),
                });

                if (response.ok) {
                    const data = await response.json();
                    if (typeof data.unreadCount === 'number') {
                        this.unreadCount = data.unreadCount;
                    }
                    this._broadcast({
                        action: 'mark_read',
                        id: targetId,
                        unreadCount: this.unreadCount,
                        readAt: data.notification?.readAt || new Date().toISOString(),
                    });
                    if (!keepalive && this.unreadCount > this.unreadItems.length) {
                        this.fetchNotifications({ silent: true });
                    }
                } else if (wasUnread) {
                    // Rollback jika server gagal
                    if (item) {
                        item.isRead = false;
                        item.readAt = null;
                    }
                    if (prevUnreadItem) {
                        this.unreadItems = normalizeList([prevUnreadItem, ...this.unreadItems]);
                    }
                    this.unreadCount += 1;
                }
            } catch {
                if (!keepalive && wasUnread) {
                    if (item) {
                        item.isRead = false;
                        item.readAt = null;
                    }
                    if (prevUnreadItem) {
                        this.unreadItems = normalizeList([prevUnreadItem, ...this.unreadItems]);
                    }
                    this.unreadCount += 1;
                }
            }
        },

        async markAllAsRead() {
            if (this.markingAll || this.unreadCount === 0) return;

            this.markingAll = true;
            const prevStates = this.items.map((n) => ({ id: n.id, isRead: n.isRead, readAt: n.readAt }));
            const prevUnreadItems = [...this.unreadItems];
            const prevUnread = this.unreadCount;
            const nowIso = new Date().toISOString();

            this.items.forEach((n) => {
                if (!n.isRead) {
                    n.isRead = true;
                    n.readAt = nowIso;
                }
            });
            this.unreadItems = [];
            this.unreadCount = 0;

            const cfg = getConfig();
            try {
                const response = await fetch(cfg.readAllUrl, {
                    method: 'POST',
                    headers: {
                        Accept: 'application/json',
                        'Content-Type': 'application/json',
                        'X-CSRF-TOKEN': cfg.csrfToken,
                        'X-Requested-With': 'XMLHttpRequest',
                    },
                    credentials: 'same-origin',
                    body: JSON.stringify({}),
                });

                if (response.ok) {
                    this._broadcast({ action: 'mark_all_read', unreadCount: 0 });
                } else {
                    throw new Error('Failed to mark all as read');
                }
            } catch {
                prevStates.forEach((prev) => {
                    const found = this.items.find((n) => n.id === prev.id);
                    if (found) {
                        found.isRead = prev.isRead;
                        found.readAt = prev.readAt;
                    }
                });
                this.unreadItems = prevUnreadItems;
                this.unreadCount = prevUnread;
                this.error = 'Gagal menandai semua notifikasi sebagai dibaca.';
            } finally {
                this.markingAll = false;
            }
        },

        highlightItem(id) {
            const targetId = Number(id);
            if (!targetId) return;
            this.highlightedId = targetId;

            const scrollToHighlighted = () => {
                const el = document.getElementById(`notif-item-${targetId}`);
                if (el) {
                    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }
            };

            requestAnimationFrame(() => {
                setTimeout(scrollToHighlighted, 80);
            });
        },

        openNotification(notif, closeCallback = null) {
            if (!notif || !notif.id) return;

            const cfg = getConfig();
            const targetId = Number(notif.id);
            const currentPath = window.location.pathname.replace(/\/+$/, '');
            const centerPath = new URL(cfg.indexUrl, window.location.origin).pathname.replace(/\/+$/, '');

            if (currentPath === centerPath) {
                if (typeof closeCallback === 'function') {
                    closeCallback();
                }
                if (!notif.isRead) {
                    this.markAsRead(targetId);
                }
                const nextUrl = `${cfg.indexUrl}?highlight=${targetId}`;
                window.history.replaceState({}, '', nextUrl);
                this.highlightItem(targetId);
                return;
            }

            if (!notif.isRead) {
                this.markAsRead(targetId, { keepalive: true });
            }
            window.location.href = `${cfg.indexUrl}?highlight=${targetId}`;
        },

        // Shared formatters untuk dipakai langsung di Blade / Alpine
        typeConfig(type) {
            return getTypeConfig(type);
        },

        iconSvg(type, sizeClass = 'w-4 h-4') {
            return renderTypeIcon(type, sizeClass);
        },

        iconByName(iconName, sizeClass = 'w-4 h-4') {
            return renderIconByName(iconName, sizeClass);
        },

        descriptionFor(notif) {
            if (notif?.type === 'near_expiry') {
                return formatExpiryDescription(notif, this.nowTick);
            }
            return notif?.description || notif?.message || '';
        },

        relativeTime(isoUtc) {
            return formatRelativeTime(isoUtc, this.nowTick);
        },

        fullDateTime(isoUtc) {
            return formatFullDateTime(isoUtc);
        },
    };

    Alpine.store('notifications', store);

    // Komponen Widget Popover "Pemberitahuan Stok" di Topbar / Dashboard
    window.notificationWidget = function () {
        return {
            open: false,
            init() {
                this.$store.notifications.attach();
            },
            destroy() {
                this.$store.notifications.detach();
            },
            toggle() {
                this.open = !this.open;
                if (this.open) {
                    this.$store.notifications.tickNow();
                    this.$store.notifications.fetchNotifications({ silent: this.$store.notifications.initialized });
                }
            },
            selectNotification(notif) {
                this.$store.notifications.openNotification(notif, () => {
                    this.open = false;
                });
            },
        };
    };

    // Komponen Halaman "Pusat Notifikasi Stok"
    window.notificationCenter = function () {
        return {
            init() {
                this.$store.notifications.attach();
                const params = new URLSearchParams(window.location.search);
                const highlightParam = Number(params.get('highlight') || 0);
                if (highlightParam > 0) {
                    this.$store.notifications.highlightItem(highlightParam);
                    const target = this.$store.notifications.items.find((n) => n.id === highlightParam);
                    if (target && !target.isRead) {
                        this.$store.notifications.markAsRead(highlightParam);
                    } else if (target) {
                        // Pastikan tab lain ikut sinkron jika server baru menandai dibaca via ?highlight=
                        this.$store.notifications._broadcast({
                            action: 'mark_read',
                            id: highlightParam,
                            unreadCount: this.$store.notifications.unreadCount,
                            readAt: target.readAt || new Date().toISOString(),
                        });
                    }
                }
            },
            destroy() {
                this.$store.notifications.detach();
            },
            selectItem(notif) {
                this.$store.notifications.highlightItem(notif.id);
                if (!notif.isRead) {
                    this.$store.notifications.markAsRead(notif.id);
                }
            },
        };
    };
}
