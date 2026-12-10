self.addEventListener('install', () => {
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(self.clients.claim());
});

const scheduledTags = new Map();

self.addEventListener('message', (event) => {
    if (!event.data) return;
    if (event.data.action === 'CANCEL_TASK') {
        const cancelTag = String(event.data.id || '');
        if (cancelTag && scheduledTags.has(cancelTag)) {
            clearTimeout(scheduledTags.get(cancelTag));
            scheduledTags.delete(cancelTag);
        }
        return;
    }
    if (event.data.action !== 'SCHEDULE_TASK') return;
    const { id, task, timestamp } = event.data;
    const safeTask = String(task || 'Scheduled reminder').slice(0, 240);
    const ts = Number(timestamp);
    if (!Number.isFinite(ts)) return;
    const tag = String(id || ('sentinel_' + ts));
    const delay = ts - Date.now();

    // Prevent duplicate scheduling for the same task ID
    if (scheduledTags.has(tag)) {
        clearTimeout(scheduledTags.get(tag));
        scheduledTags.delete(tag);
    }

    event.waitUntil((async () => {
        const opts = {
            body: safeTask,
            tag,
            renotify: false,
            icon: '/favicon.png?v=2',
            vibrate: [200, 100, 200]
        };

        if (delay <= 0) {
            await self.registration.showNotification('ArixAI Sentinel', opts);
            return;
        }

        // OS-level Notification Triggers API (when supported by browser)
        if (typeof Notification !== 'undefined' && Notification.prototype && 'showTrigger' in Notification.prototype && typeof TimestampTrigger !== 'undefined') {
            await self.registration.showNotification('ArixAI Sentinel', {
                ...opts,
                showTrigger: new TimestampTrigger(ts)
            });
            return;
        }

        // Best-effort foreground/active-worker fallback (clearly labeled in UI as non-durable if browser closes)
        if (delay < 2147483647) {
            const timerId = setTimeout(() => {
                scheduledTags.delete(tag);
                self.registration.showNotification('ArixAI Sentinel', opts).catch(() => {});
            }, delay);
            scheduledTags.set(tag, timerId);
        }
    })());
});

self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    event.waitUntil(
        clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsArr) => {
            if (clientsArr.length) return clientsArr[0].focus();
            return clients.openWindow('/app.html');
        })
    );
});
