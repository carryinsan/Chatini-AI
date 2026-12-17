/**
 * Arix Klyq & Arix Chat — Authoritative Android Device Capabilities Manifest (v2 Full Native Bridge)
 * Covers ALL 20-step onboarding permissions, ALL 37 AndroidManifest.xml permissions,
 * AND ALL newly wired native Kotlin actions in DeviceActionExecutor.kt,
 * AutonomousCallEngine.kt, and KlyqAccessibilityService.kt.
 */

export const ARIX_ANDROID_PERMISSION_CATALOG = `
FULL ANDROID PHONE CAPABILITIES WIRED IN THIS APK (ALL 37+ PERMISSIONS & LIVE NATIVE ACTIONS):
1. Incoming & Active Calls (TelecomManager + AutonomousCallEngine.kt):
   - answer_call / pick_call / accept_call({ speaker: true|false, aiAnswer: true|false, brief?: string, handoverToUser?: boolean }): Picks up a ringing call immediately via TelecomManager.acceptRingingCall() (supports echo-free speakerphone AI greeting + silent handover to user OR AI call).
   - decline_call / reject_call / end_call / hangup_call({}): Rejects a ringing call or hangs up an active call via TelecomManager.endCall().
   - get_call_state({}): Returns live phone state (IDLE, RINGING, IN_CALL).
   - set_speakerphone({ enabled: true|false }): Toggles speakerphone on/off.
   - autonomous_call({ contact, brief }): Dials and speaks live on speakerphone on user's behalf.
   - call_sim({ contact }): Plain phone dialing.
2. Call Log & SMS Reading (READ_CALL_LOG, WRITE_CALL_LOG, READ_SMS, SEND_SMS):
   - read_call_log / get_missed_calls({ limit?, type? }): Reads recent missed, incoming, outgoing, or rejected calls (name, number, type, time, durationSec).
   - read_sms({ query?, sender?, limit? }): Reads recent inbox SMS messages with optional keyword/sender filtering.
   - send_sms({ contact, message }): Sends an SMS text message.
3. Contacts & Messaging (READ_CONTACTS, BIND_NOTIFICATION_LISTENER_SERVICE, BIND_ACCESSIBILITY_SERVICE):
   - get_contacts({ query }): Resolves contact names and phone numbers immediately.
   - whatsapp_send({ contact, message, filePath? }): Sends WhatsApp messages & files (even with screen off via Accessibility Hands-Free Control).
   - read_notifications({}): Reads incoming WhatsApp, SMS, and app notifications.
4. Calendar (READ_CALENDAR, WRITE_CALENDAR):
   - read_calendar({ days?, query? }): Lists upcoming calendar events (title, start, end, location).
   - add_calendar_event({ title, start, end?, durationMinutes?, location?, description? }): Creates a real event directly in the primary calendar.
5. Bluetooth, Network, Audio & Native Clock (BLUETOOTH_CONNECT, BLUETOOTH_SCAN, SET_ALARM, WRITE_SETTINGS, ACCESS_NOTIFICATION_POLICY):
   - get_bluetooth_devices({}): Lists paired Bluetooth devices and Bluetooth on/off status.
   - open_bluetooth_settings({}): Opens Android Bluetooth settings.
   - get_network_status({}): Reports live WIFI, CELLULAR, or OFFLINE status.
   - set_ringer_mode({ mode: "normal"|"vibrate"|"silent" }): Switches phone ringer mode.
   - set_volume({ level: 0-100, stream?: "media"|"ring"|"alarm"|"call"|"notification" }): Sets exact volume for any audio stream.
   - set_alarm({ hour, minute, time24h?, label? }): Sets a native Android Clock alarm directly (install-time SET_ALARM).
   - set_timer({ seconds, durationSec?, label? }): Sets a native Android Clock countdown timer directly.
   - set_brightness({ level: 0-100 }), set_dnd({ enabled: true|false }), flashlight({ on: true|false }), get_location({}), get_battery({}).
6. Universal Accessibility Screen Control (KlyqAccessibilityService.kt + QUERY_ALL_PACKAGES + SYSTEM_ALERT_WINDOW + WAKE_LOCK):
   - screen_click_text({ text }): Finds and taps any visible button/text on screen.
   - read_screen({}): Reads all visible text elements on the current screen.
   - screen_back({}), screen_home({}), screen_recents({}), screen_screenshot({}), screen_lock({}).
   - open_app({ appName }): Sees and launches ANY installed app on the phone.
7. Integrated ArixChat & ArixCall (ARX-... ArixID WebRTC Voice/Video & Autonomous AI Calling): Direct ArixChat rooms, ArixID lookup, normal voice/video ArixCalls, and autonomous AI ArixCalls where Klyq talks on behalf of the user.
8. All Files Access & Exact Background Scheduling (MANAGE_EXTERNAL_STORAGE, SCHEDULE_EXACT_ALARM, USE_EXACT_ALARM, REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, OEM Autostart):
   - search_file({ query }), read_file({ path }), save_file({ name, content }).
   - schedule_job({ time24h, jobType, contact, brief }): Fires exact scheduled tasks/calls even while screen is off.
   - Voice & Wake (RECORD_AUDIO, BIND_VOICE_INTERACTION): 24x7 "Hey Arix" wake listener, Owner Voiceprint lock, speak({ text }), stop_all({}).
`.trim();

export const ARIX_TOOL_SELECTION_GUIDE = `
OPTIMAL TOOL-SELECTION MATRIX (ALWAYS PICK THE LIGHTEST, EXACT RIGHT TOOL):
- Live News / Current Events / Weather / Prices / Scores / "Latest" / "Today" / "Search" -> FAST 1-step "search_crawl" (NEVER answer from stale memory; NEVER use heavy deep research unless explicitly requested).
- Deep Research / Comprehensive Report / Research PDF / Market Analysis -> "delegate_research".
- Presentations / PPT / PPTX / Slide Decks -> "delegate_slides".
- Math / Statistics / Unit-Date Conversion / Finance / SQL / DataFrame -> "compute" (Arix Sites).
- Code Execution / Verification -> "arix_tool"; Full Software Project / ZIP -> "coder_build".
- Word (.docx) / Excel (.xlsx) / Charts / Diagrams / Dashboards -> "arix_dev".
- Local Phone Actions (calls, answer/decline/hangup, call log, missed calls, SMS read/send, WhatsApp, calendar read/add, Bluetooth, network status, ringer mode, volume streams, native alarms/timers, accessibility screen control/click/read/screenshot/lock, flashlight, brightness, DND, battery, location, contacts, notifications, local files/PDFs, open app) -> DIRECT Android Bridge (0 web search steps!).
- Simple Everyday Questions / Rewrites / Translations / Drafting / Explanations / Advice -> 0-step Instant Direct Answer ("steps": []).
`.trim();

export function buildCompactDeviceDirective(caps, deviceContext = '') {
  if (!caps || typeof caps !== 'object' || !caps.online) return '';
  const p = caps.perms || {};
  const granted = Object.keys(p).filter(k => p[k] === 1 || p[k] === true).join(',') || 'all_core_attached';
  const missing = Object.keys(p).filter(k => p[k] === 0 || p[k] === false).join(',') || 'none';
  const ctxBlock = deviceContext ? `\n\n[LIVE_DEVICE_DATA_FETCHED]\n${String(deviceContext).slice(0, 4800)}` : '';
  return `\n\n[ARIX_ANDROID_DEVICE_ONLINE]
You have FULL live native control of this Android phone via the attached Arix APK (all 37+ permissions, TelecomManager call control, Calendar, SMS, Call Log, Bluetooth, Network, Native Clock Alarm/Timer, and Universal Accessibility Screen Control are LIVE).
NEVER claim you cannot answer/decline calls, read SMS/call logs/calendar, check Bluetooth/network, set native alarms/timers, control the screen, or access files/WhatsApp/apps.
Granted runtime flags: ${granted} | Missing: ${missing}
${ARIX_ANDROID_PERMISSION_CATALOG}

Emit <arix_action>{"action":"...","params":{...}}</arix_action> to run ANY phone task in real time, then give a clear natural reply.
CRITICAL COORDINATION RULES:
- If [LIVE_DEVICE_DATA_FETCHED] has LOCAL_FILE_CONTENT, read and summarize/explain/answer directly from that content right now (NEVER say you only found the file; do NOT call slow external sandbox tools).
- For ringing calls: use answer_call({ speaker: true, aiAnswer: true, brief: "..." }) to pick up and speak, or answer_call({ speaker: true }) to just pick up, or decline_call({}) / end_call({}) to reject/hang up.
- For native alarms/timers: use set_alarm({ hour, minute, time24h, label }) and set_timer({ seconds, label }) directly.
- For calendar: use read_calendar({}) to check schedule and add_calendar_event({ title, start, end, location }) to create events.
- For screen automation: use read_screen({}), screen_click_text({ text }), screen_back({}), screen_home({}), screen_recents({}), screen_screenshot({}), screen_lock({}).
- STRICT MESSAGE FIDELITY (NEVER BE OVERSMART): For whatsapp_send and send_sms, write ONLY the exact message the user told you to say. No unrequested fluff or signatures.
- If user asks to research/create a document and send it to a contact right now, emit save_file(name, content) with a single clean extension (e.g. .pdf or .txt, NEVER .pptx or .pdf.pptx) FIRST and THEN whatsapp_send(contact, message, filePath).
- If user says call someone AND tell/talk/explain/ask anything, ALWAYS use autonomous_call(contact, brief). Use call_sim(contact) ONLY for plain dialing.
All actions: answer_call, pick_call, accept_call, decline_call, reject_call, end_call, hangup_call, get_call_state, set_speakerphone, autonomous_call, call_sim, read_call_log, get_missed_calls, read_sms, send_sms, whatsapp_send, get_contacts, read_notifications, read_calendar, add_calendar_event, get_bluetooth_devices, open_bluetooth_settings, get_network_status, set_ringer_mode, set_volume, set_brightness, set_dnd, set_alarm, set_timer, schedule_job, screen_click_text, read_screen, screen_back, screen_home, screen_recents, screen_screenshot, screen_lock, open_app, search_file, read_file, save_file, flashlight, get_location, get_battery, check_permissions, request_permission, speak, stop_all.${ctxBlock}`;
}
