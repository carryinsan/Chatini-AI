// ArixAI Sentinel Service Worker (v8 — Persisted, Cancellable & Recurring Best-Effort Browser Delivery)
const REMINDERS_CACHE_NAME = 'arix-sw-reminders';
const REMINDERS_STORE_KEY = '/__arix_sw_reminders__.json';

// Track active fallback timers per task ID to prevent duplicate scheduling and enable cancellation
const scheduledTimers = new Map();

async function loadPersistedReminders() {
    try {
        if (typeof caches === 'undefined') return {};
        const cache = await caches.open(REMINDERS_CACHE_NAME);
        const resp = await cache.match(REMINDERS_STORE_KEY);
        if (!resp) return {};
        const data = await resp.json();
        return (data && typeof data === 'object' && !Array.isArray(data)) ? data : {};
    } catch (_) {
        return {};
    }
}

async function savePersistedReminders(remindersMap) {
    try {
        if (typeof caches === 'undefined') return;
        const cache = await caches.open(REMINDERS_CACHE_NAME);
        await cache.put(
            REMINDERS_STORE_KEY,
            new Response(JSON.stringify(remindersMap || {}), {
                headers: { 'Content-Type': 'application/json' }
            })
        );
    } catch (_) {}
}

async function persistReminder(record) {
    const map = await loadPersistedReminders();
    map[record.id] = record;
    await savePersistedReminders(map);
}

async function removePersistedReminder(taskId) {
    const map = await loadPersistedReminders();
    if (taskId in map) {
        delete map[taskId];
        await savePersistedReminders(map);
    }
}

function computeNextRecurrenceTs(timestamp, recurrence, customDays) {
    const base = Number(timestamp);
    if (!Number.isFinite(base) || !recurrence || recurrence === 'none') return null;
    const d = new Date(base);
    const now = Date.now();
    let guard = 0;
    const origDay = d.getDate();
    while (d.getTime() <= now && guard < 400) {
        if (recurrence === 'daily') d.setDate(d.getDate() + 1);
        else if (recurrence === 'weekly') d.setDate(d.getDate() + 7);
        else if (recurrence === 'monthly') {
            d.setDate(1);
            d.setMonth(d.getMonth() + 1);
            const maxDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
            d.setDate(Math.min(origDay, maxDay));
        }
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

async function scheduleTaskInWorker(taskId, taskText, triggerTs, recurrence = 'none', customDays = null, { persist = true } = {}) {
    if (scheduledTimers.has(taskId)) {
        clearTimeout(scheduledTimers.get(taskId));
        scheduledTimers.delete(taskId);
    }

    const delay = triggerTs - Date.now();
    if (delay <= 0) {
        await removePersistedReminder(taskId);
        return;
    }

    if (persist) {
        await persistReminder({ id: taskId, task: taskText, timestamp: triggerTs, recurrence, customDays });
    }

    // Experimental Notification Triggers API — only skip setTimeout fallback if showNotification actually resolves
    let usedTimestampTrigger = false;
    if (typeof Notification !== 'undefined' && 'showTrigger' in Notification.prototype && typeof TimestampTrigger !== 'undefined') {
        try {
            await self.registration.showNotification('ArixAI Sentinel Reminder', {
                body: taskText,
                icon: '/favicon.png?v=2',
                badge: '/favicon.png?v=2',
                tag: 'arix-sentinel-' + taskId,
                showTrigger: new TimestampTrigger(triggerTs),
                requireInteraction: true
            });
            usedTimestampTrigger = true;
        } catch (_) {
            usedTimestampTrigger = false;
        }
    }

    // Best-effort in-worker timer (skips duplicate showNotification only when TimestampTrigger resolved)
    if (delay < 2147483647) {
        const timerId = setTimeout(async () => {
            scheduledTimers.delete(taskId);
            if (!usedTimestampTrigger) {
                try {
                    await self.registration.showNotification('ArixAI Sentinel Reminder', {
                        body: taskText,
                        icon: '/favicon.png?v=2',
                        badge: '/favicon.png?v=2',
                        tag: 'arix-sentinel-' + taskId,
                        requireInteraction: true
                    });
                } catch (_) {}
            }

            const nextTs = computeNextRecurrenceTs(triggerTs, recurrence, customDays);
            await notifyClientsFired(taskId, nextTs);
            if (nextTs) {
                await scheduleTaskInWorker(taskId, taskText, nextTs, recurrence, customDays, { persist: true });
            } else {
                await removePersistedReminder(taskId);
            }
        }, delay);
        scheduledTimers.set(taskId, timerId);
    }
}

async function hydrateAndRescheduleReminders() {
    const map = await loadPersistedReminders();
    const now = Date.now();
    for (const rec of Object.values(map)) {
        if (!rec || !rec.id) continue;
        const ts = Number(rec.timestamp);
        if (!Number.isFinite(ts)) {
            await removePersistedReminder(rec.id);
            continue;
        }
        if (ts <= now) {
            try {
                await self.registration.showNotification('ArixAI Sentinel Reminder', {
                    body: String(rec.task || ''),
                    icon: '/favicon.png?v=2',
                    badge: '/favicon.png?v=2',
                    tag: 'arix-sentinel-' + rec.id,
                    requireInteraction: true
                });
            } catch (_) {}
            const nextTs = computeNextRecurrenceTs(ts, rec.recurrence || 'none', rec.customDays || null);
            await notifyClientsFired(rec.id, nextTs);
            if (nextTs) {
                await scheduleTaskInWorker(rec.id, String(rec.task || ''), nextTs, rec.recurrence || 'none', rec.customDays || null, { persist: true });
            } else {
                await removePersistedReminder(rec.id);
            }
        } else if (!scheduledTimers.has(rec.id)) {
            await scheduleTaskInWorker(rec.id, String(rec.task || ''), ts, rec.recurrence || 'none', rec.customDays || null, { persist: false });
        }
    }
}

self.addEventListener('install', (e) => { self.skipWaiting(); });
self.addEventListener('activate', (e) => {
    e.waitUntil(Promise.all([self.clients.claim(), hydrateAndRescheduleReminders()]));
});

self.addEventListener('message', (event) => {
    const data = event.data;
    if (!data || typeof data !== 'object') return;

    const work = (async () => {
        if (scheduledTimers.size === 0) {
            await hydrateAndRescheduleReminders();
        }

        if (data.action === 'CANCEL_TASK') {
            const taskId = String(data.id || '');
            if (taskId && scheduledTimers.has(taskId)) {
                clearTimeout(scheduledTimers.get(taskId));
                scheduledTimers.delete(taskId);
            }
            if (taskId) {
                await removePersistedReminder(taskId);
            }
            if (taskId && self.registration && typeof self.registration.getNotifications === 'function') {
                await self.registration.getNotifications({ tag: 'arix-sentinel-' + taskId, includeTriggered: true })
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
            await scheduleTaskInWorker(taskId, taskText, triggerTs, data.recurrence || 'none', data.customDays || null, { persist: true });
        }
    })();

    if (typeof event.waitUntil === 'function') {
        event.waitUntil(work);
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
