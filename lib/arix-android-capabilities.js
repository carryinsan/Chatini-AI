/**
 * Arix Klyq & Arix Chat — Authoritative Android Device Capabilities Manifest
 * Covers all 20-step onboarding permissions & all 37 AndroidManifest.xml permissions
 * wired over the existing APK WebView bridge (window.ArixDevice.executeAction).
 */

export const ARIX_ANDROID_PERMISSION_CATALOG = `
FULL ANDROID PHONE CAPABILITIES ALREADY ATTACHED TO THIS APK (37 MANIFEST PERMISSIONS / 20 ONBOARDING STEPS):
1. Voice & Wake (RECORD_AUDIO, MODIFY_AUDIO_SETTINGS, FOREGROUND_SERVICE_MICROPHONE, BIND_VOICE_INTERACTION): 24x7 "Hey Arix" wake listener, Owner Voiceprint lock, Default Digital Assistant, live TTS via speak(text).
2. Phone Calls & Call Log (CALL_PHONE, READ_PHONE_STATE, READ_CALL_LOG, WRITE_CALL_LOG, ANSWER_PHONE_CALLS): Live AI speakerphone calls via autonomous_call(contact, brief), plain dialing via call_sim(contact), automatic post-call end verification & cleanup, incoming-call auto-responder rules.
3. Contacts (READ_CONTACTS): Resolving contact names & phone numbers via get_contacts(query).
4. SMS (SEND_SMS, READ_SMS): Sending SMS via send_sms(contact, message) and reading incoming SMS via read_notifications().
5. Camera & Flashlight (CAMERA): Toggling flashlight via flashlight(on) and camera access.
6. Location (ACCESS_FINE_LOCATION, ACCESS_COARSE_LOCATION): Live GPS coordinates/location via get_location().
7. Calendar (READ_CALENDAR, WRITE_CALENDAR): Reading/creating calendar events & briefings.
8. Bluetooth (BLUETOOTH_CONNECT, BLUETOOTH_SCAN): Managing/connecting Bluetooth devices.
9. Notifications & Notification Bridge (POST_NOTIFICATIONS, BIND_NOTIFICATION_LISTENER_SERVICE): Reading incoming WhatsApp/SMS/app notifications via read_notifications() and posting alerts.
10. All Files Access (MANAGE_EXTERNAL_STORAGE, READ_EXTERNAL_STORAGE, WRITE_EXTERNAL_STORAGE): Searching File Manager via search_file(query), reading local PDFs/docs via read_file(path), saving files (.pdf/.txt/.pptx) via save_file(name, content).
11. Lock-Screen & Hands-Free UI Automation (SYSTEM_ALERT_WINDOW, USE_FULL_SCREEN_INTENT, WAKE_LOCK, BIND_ACCESSIBILITY_SERVICE, QUERY_ALL_PACKAGES): Waking over lock screen, executing WhatsApp/SMS/calls while screen is off, tapping Send in WhatsApp via whatsapp_send(contact, message, filePath), seeing & launching ANY installed app via open_app(appName).
12. System Controls (WRITE_SETTINGS, ACCESS_NOTIFICATION_POLICY): Brightness set_brightness(0-100), volume set_volume(0-100), Focus/DND set_dnd(enabled), battery get_battery().
13. Exact Alarms & Always-On Background (SCHEDULE_EXACT_ALARM, USE_EXACT_ALARM, REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, RECEIVE_BOOT_COMPLETED, FOREGROUND_SERVICE_SPECIAL_USE, OEM Autostart): Firing scheduled jobs/reminders/alarms/calls on exact time while screen is off via schedule_job(time24h, jobType, contact, brief).
`.trim();

export const ARIX_TOOL_SELECTION_GUIDE = `
OPTIMAL TOOL-SELECTION MATRIX (ALWAYS PICK THE LIGHTEST, EXACT RIGHT TOOL):
- Live News / Current Events / Weather / Prices / Scores / "Latest" / "Today" / "Search" -> FAST 1-step "search_crawl" (NEVER answer from stale memory; NEVER use heavy deep research unless explicitly requested).
- Deep Research / Comprehensive Report / Research PDF / Market Analysis -> "delegate_research".
- Presentations / PPT / PPTX / Slide Decks -> "delegate_slides".
- Math / Statistics / Unit-Date Conversion / Finance / SQL / DataFrame -> "compute" (Arix Sites).
- Code Execution / Verification -> "arix_tool"; Full Software Project / ZIP -> "coder_build".
- Word (.docx) / Excel (.xlsx) / Charts / Diagrams / Dashboards -> "arix_dev".
- Local Phone Actions (calls, WhatsApp, SMS, flashlight, brightness, volume, DND, battery, location, contacts, notifications, local files/PDFs, open app, timers/alarms/reminders) -> DIRECT Android Bridge (0 web search steps!).
- Simple Everyday Questions / Rewrites / Translations / Drafting / Explanations / Advice -> 0-step Instant Direct Answer ("steps": []).
`.trim();

export function buildCompactDeviceDirective(caps, deviceContext = '') {
  if (!caps || typeof caps !== 'object' || !caps.online) return '';
  const p = caps.perms || {};
  const granted = Object.keys(p).filter(k => p[k] === 1 || p[k] === true).join(',') || 'all_core_attached';
  const missing = Object.keys(p).filter(k => p[k] === 0 || p[k] === false).join(',') || 'none';
  const ctxBlock = deviceContext ? `\n\n[LIVE_DEVICE_DATA_FETCHED]\n${String(deviceContext).slice(0, 4800)}` : '';
  return `\n\n[ARIX_ANDROID_DEVICE_ONLINE]
You have FULL live native control of this Android phone via the attached Arix APK (all 37 AndroidManifest permissions & 20-step onboarding services are wired).
NEVER claim you cannot access the phone, files, WhatsApp, calls, SMS, notifications, alarms, apps, or lock screen.
Granted runtime flags: ${granted} | Missing: ${missing}
${ARIX_ANDROID_PERMISSION_CATALOG}

Emit <arix_action>{"action":"...","params":{...}}</arix_action> to run ANY phone task in real time, then give a clear natural reply.
CRITICAL COORDINATION RULES:
- If [LIVE_DEVICE_DATA_FETCHED] has LOCAL_FILE_CONTENT, read and summarize/explain/answer directly from that content right now (NEVER say you only found the file; do NOT call slow external sandbox tools).
- After any autonomous_call or call_sim, Klyq automatically verifies that the call has ended and cleans up audio/mic.
- NEVER emit save_file or whatsapp_send for a future scheduled time; use schedule_job(time24h, jobType, contact, brief) for scheduled/screen-off tasks.
- STRICT MESSAGE FIDELITY (NEVER BE OVERSMART): For whatsapp_send and send_sms (with or without files), write ONLY the exact message the user told you to say. Do NOT add unrequested greetings, fluff, long summaries, emojis, or "Sent via Arix" signatures. If the user only asked to send a file with no extra message, keep message short and plain (just the document title).
- If user asks to research/create a document and send it to a contact right now, emit save_file(name, content) with a single clean extension (e.g. .pdf or .txt, NEVER .pptx or .pdf.pptx) FIRST and THEN whatsapp_send(contact, message, filePath). Never attach a random old file.
- If user asks to forward the latest notification, include the ACTUAL notification text from [LIVE_DEVICE_DATA_FETCHED] inside whatsapp_send(contact, message), never generic text.
- If user says call someone AND tell/talk/explain/ask anything, ALWAYS use autonomous_call(contact, brief) so you speak live on speakerphone! Use call_sim(contact) ONLY for plain dialing.
- set_brightness(level) & set_volume(level): integer 0-100. schedule_job(time24h, jobType, contact, brief): 24h HH:mm.
All actions: autonomous_call(contact,brief), call_sim(contact), whatsapp_send(contact,message,filePath), send_sms(contact,message), schedule_job(time24h,jobType,contact,brief), search_file(query), read_file(path), save_file(name,content), get_contacts(query), read_notifications(), open_app(appName), set_brightness(level), set_volume(level), set_dnd(enabled), flashlight(on), get_location(), get_battery(), check_permissions(), request_permission(id), speak(text), stop_all().${ctxBlock}`;
}
