import './bootstrap';
import Alpine from 'alpinejs';
import Chart from 'chart.js/auto';
import { createIcons, icons } from 'lucide';
import { registerNotificationModule } from './notifications';

window.Alpine = Alpine;
window.Chart = Chart;
window.createIcons = () => createIcons({ icons });

// Global Real-time Clock Component
window.realtimeHeaderClock = function() {
    return {
        dateString: '',
        timeString: '',
        _timer: null,
        init() {
            this.tick();
            this._timer = setInterval(() => this.tick(), 1000);
        },
        destroy() {
            if (this._timer) {
                clearInterval(this._timer);
                this._timer = null;
            }
        },
        tick() {
            const now = new Date();
            const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
            const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

            const dayName = days[now.getDay()];
            const date = String(now.getDate()).padStart(2, '0');
            const monthName = months[now.getMonth()];
            const year = now.getFullYear();

            const hours = String(now.getHours()).padStart(2, '0');
            const minutes = String(now.getMinutes()).padStart(2, '0');
            const seconds = String(now.getSeconds()).padStart(2, '0');

            this.dateString = `${dayName}, ${date} ${monthName} ${year}`;
            this.timeString = `${hours}:${minutes}:${seconds}`;
        }
    };
};

// Daftarkan modul sinkronisasi notifikasi tunggal (Widget & Pusat Notifikasi Stok)
registerNotificationModule(Alpine);

document.addEventListener('DOMContentLoaded', () => {
    window.createIcons();
});

// Re-init lucide after Alpine morphs or dynamically inserts DOM
document.addEventListener('alpine:initialized', () => {
    window.createIcons();
});

Alpine.start();
