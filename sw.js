// ArixAI Sentinel Service Worker (v7 — Cancellable & Recurring Best-Effort Browser Delivery)
self.addEventListener('install', (e) => { self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(self.clients.claim()); });

// Track active fallback timers per task ID to prevent duplicate scheduling and enable cancellation
const scheduledTimers = new Map();

function computeNextRecurrenceTs(timestamp, recurrence, customDays) {
    const base = Number(timestamp);
    if (!Number.isFinite(base) || !recurrence || recurrence === 'none') return null;
    const d = new Date(base);
    const now = Date.now();
    let guard = 0;
    while (d.getTime() <= now && guard < 400) {
        if (recurrence === 'daily') d.setDate(d.getDate() + 1);
        else if (recurrence === 'weekly') d.setDate(d.getDate() + 7);
        else if (recurrence === 'monthly') d.setMonth(d.getMonth() + 1);
        else if (recurrence === 'weekdays') {
            d.setDate(d.getDate() + 1);
            while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
        } else if (recurrence === 'custom' && Number(customDays) > 0) {
            d.setDate(d.getDate() + Math.min(365, Math.max(1, Math.round(Number(customDays)))));
        } else {
            return null;
        }
        guard++;
    }
    return d.getTime() > now ? d.getTime() : null;
}

async function notifyClientsFired(taskId, nextTimestamp) {
    try {
        const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        for (const client of list) {
            client.postMessage({ action: 'REMINDER_FIRED', id: taskId, nextTimestamp });
        }
    } catch (_) {}
}

function scheduleTaskInWorker(taskId, taskText, triggerTs, recurrence = 'none', customDays = null) {
    if (scheduledTimers.has(taskId)) {
        clearTimeout(scheduledTimers.get(taskId));
        scheduledTimers.delete(taskId);
    }

    const delay = triggerTs - Date.now();
    if (delay <= 0) return;

    // Experimental Notification Triggers API when supported by the browser
    if ('showTrigger' in Notification.prototype && typeof TimestampTrigger !== 'undefined') {
        self.registration.showNotification('ArixAI Sentinel Reminder', {
            body: taskText,
            icon: '/favicon.png?v=2',
            badge: '/favicon.png?v=2',
            tag: 'arix-sentinel-' + taskId,
            showTrigger: new TimestampTrigger(triggerTs),
            requireInteraction: true
        }).catch(() => {});
        return;
    }

    // Best-effort in-worker timer (subject to browser service-worker lifecycle)
    if (delay < 2147483647) {
        const timerId = setTimeout(async () => {
            scheduledTimers.delete(taskId);
            try {
                await self.registration.showNotification('ArixAI Sentinel Reminder', {
                    body: taskText,
                    icon: '/favicon.png?v=2',
                    badge: '/favicon.png?v=2',
                    tag: 'arix-sentinel-' + taskId,
                    requireInteraction: true
                });
            } catch (_) {}

            const nextTs = computeNextRecurrenceTs(triggerTs, recurrence, customDays);
            await notifyClientsFired(taskId, nextTs);
            if (nextTs) {
                scheduleTaskInWorker(taskId, taskText, nextTs, recurrence, customDays);
            }
        }, delay);
        scheduledTimers.set(taskId, timerId);
    }
}

self.addEventListener('message', (event) => {
    const data = event.data;
    if (!data || typeof data !== 'object') return;

    if (data.action === 'CANCEL_TASK') {
        const taskId = String(data.id || '');
        if (taskId && scheduledTimers.has(taskId)) {
            clearTimeout(scheduledTimers.get(taskId));
            scheduledTimers.delete(taskId);
        }
        if (taskId && self.registration && typeof self.registration.getNotifications === 'function') {
            self.registration.getNotifications({ tag: 'arix-sentinel-' + taskId, includeTriggered: true })
                .then((list) => list.forEach((n) => n.close()))
                .catch(() => {});
        }
        return;
    }

    if (data.action === 'SCHEDULE_TASK') {
        const taskId = String(data.id || 'default');
        const taskText = String(data.task || '').slice(0, 300);
        const triggerTs = Number(data.timestamp);
        if (!Number.isFinite(triggerTs) || triggerTs <= Date.now()) return;
        scheduleTaskInWorker(taskId, taskText, triggerTs, data.recurrence || 'none', data.customDays || null);
    }
});

self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    event.waitUntil(
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
            for (const client of list) {
                if ('focus' in client) return client.focus();
            }
            if (self.clients.openWindow) return self.clients.openWindow('/app.html');
        })
    );
});
