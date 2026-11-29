export const NEXUS_DOMAINS = [
  { id: 'communication', name: 'Communication Intelligence', icon: '✉', summary: 'Authorised email, message preparation, inbox organisation and supported calling.', examples: ['Prioritise unread email', 'Draft a follow-up', 'Prepare a call reminder'] },
  { id: 'schedule', name: 'Schedule Intelligence', icon: '▦', summary: 'Calendar planning, conflict detection, routines and deadline coordination.', examples: ['Find a free study slot', 'Detect calendar conflicts', 'Prepare tomorrow’s agenda'] },
  { id: 'wellbeing', name: 'Digital Wellbeing', icon: '◉', summary: 'Usage goals, focus routines and reports based on real device data when connected.', examples: ['Set an app-time goal', 'Create exam mode', 'Review weekly usage'] },
  { id: 'knowledge', name: 'Knowledge Intelligence', icon: '⌘', summary: 'Research, source collection, fact checking and organised knowledge.', examples: ['Research a topic', 'Collect trusted sources', 'Build a knowledge brief'] },
  { id: 'learning', name: 'Learning Intelligence', icon: '⌑', summary: 'Lessons, practice, revision planning and learning progress.', examples: ['Prepare a revision plan', 'Create a practice test', 'Schedule spaced revision'] },
  { id: 'files', name: 'File Intelligence', icon: '▤', summary: 'Find, classify, summarise and organise user-selected files.', examples: ['Find a document', 'Organise a project folder', 'Summarise selected notes'] },
  { id: 'environment', name: 'Environment Intelligence', icon: '⌂', summary: 'Connected-home routines through explicitly linked and supported devices.', examples: ['Prepare a night scene', 'Set a supported thermostat', 'Check connected device status'] },
  { id: 'finance', name: 'Financial Organisation', icon: '₹', summary: 'Budgets, expense summaries, due-date reminders and payment preparation.', examples: ['Categorise expenses', 'Prepare a bill reminder', 'Review a monthly budget'] },
  { id: 'travel', name: 'Travel Intelligence', icon: '↗', summary: 'Trip planning, itinerary organisation, transport research and reminders.', examples: ['Prepare an itinerary', 'Track booking details', 'Create a departure checklist'] },
  { id: 'media', name: 'Media Intelligence', icon: '♫', summary: 'Organise user-selected photos, videos, recordings and media tasks.', examples: ['Organise selected media', 'Prepare a recording summary', 'Build a playlist brief'] },
  { id: 'device', name: 'Device Intelligence', icon: '▣', summary: 'Supported Android settings, voice surfaces, notification routines and app intents.', examples: ['Open a supported app', 'Prepare a quiet-hours routine', 'Check device capability status'] },
  { id: 'shopping', name: 'Shopping Intelligence', icon: '⌑', summary: 'Product research, comparisons, lists and approval-first checkout preparation.', examples: ['Compare products', 'Build a shopping list', 'Prepare a cart for review'] },
  { id: 'business', name: 'Business Intelligence', icon: '▥', summary: 'Project status, reports, follow-ups and team workflow preparation.', examples: ['Review delayed tasks', 'Prepare a weekly report', 'Draft follow-up messages'] },
  { id: 'automation', name: 'Automation Intelligence', icon: '⟳', summary: 'Reusable flows with triggers, conditions, exceptions and review gates.', examples: ['Every weekday at 6 PM…', 'Only if a deadline is near…', 'Except on holidays…'] },
  { id: 'personal', name: 'Personal Intelligence', icon: '◎', summary: 'User-controlled preferences, goals, commitments and reminders.', examples: ['Remember a preference', 'Review a personal goal', 'Surface an upcoming commitment'] }
];

const p = (id, label, detail, access, platform = 'Android') => ({ id, label, detail, access, platform });

export const ANDROID_PERMISSION_GROUPS = [
  {
    id: 'runtime', title: 'Runtime permissions', intro: 'Requested only when the matching feature is used. The user can grant, deny or revoke them in Android settings.', items: [
      p('CAMERA', 'Camera', 'Capture images or video after a user-triggered request.', 'runtime'),
      p('RECORD_AUDIO', 'Microphone', 'Capture voice input or recordings. This does not authorise permanent background listening.', 'runtime'),
      p('ACCESS_COARSE_LOCATION', 'Approximate location', 'Location-aware reminders and nearby context.', 'runtime'),
      p('ACCESS_FINE_LOCATION', 'Precise location', 'Features that genuinely need precise coordinates.', 'runtime'),
      p('ACCESS_BACKGROUND_LOCATION', 'Background location', 'Location triggers when the app is not visible; separately restricted and optional.', 'background_runtime'),
      p('ACCESS_MEDIA_LOCATION', 'Photo location metadata', 'Read location metadata embedded in selected media.', 'runtime'),
      p('READ_CONTACTS', 'Read contacts', 'Find a user-selected contact and show permitted contact details.', 'runtime'),
      p('WRITE_CONTACTS', 'Write contacts', 'Create or update a contact only after the user asks.', 'runtime'),
      p('READ_CALENDAR', 'Read calendar', 'Read permitted calendar events to detect conflicts.', 'runtime'),
      p('WRITE_CALENDAR', 'Write calendar', 'Create, update or delete calendar events with clear confirmation.', 'runtime'),
      p('CALL_PHONE', 'Place calls', 'Initiate a call without the normal dialler confirmation UI; NEXUS still requires its own confirmation.', 'runtime_sensitive'),
      p('ANSWER_PHONE_CALLS', 'Answer calls', 'Answer calls only through eligible call-handling use cases.', 'runtime_sensitive'),
      p('READ_PHONE_STATE', 'Phone state', 'Read limited telephony state exposed by Android.', 'runtime_sensitive'),
      p('READ_PHONE_NUMBERS', 'Phone numbers', 'Read phone-number information exposed by the device.', 'runtime_sensitive'),
      p('READ_CALL_LOG', 'Read call history', 'Read call logs only where distribution-policy and default-handler requirements are satisfied.', 'restricted_runtime'),
      p('WRITE_CALL_LOG', 'Write call history', 'Modify call logs only in eligible default-handler scenarios.', 'restricted_runtime'),
      p('ADD_VOICEMAIL', 'Add voicemail', 'Add voicemail records in supported telephony scenarios.', 'restricted_runtime'),
      p('USE_SIP', 'SIP calling', 'Use supported SIP telephony functionality.', 'runtime_optional'),
      p('SEND_SMS', 'Send SMS', 'Send SMS only in eligible default-SMS or policy-approved use cases.', 'restricted_runtime'),
      p('READ_SMS', 'Read SMS', 'Read SMS only when the app qualifies for the applicable restricted role.', 'restricted_runtime'),
      p('RECEIVE_SMS', 'Receive SMS', 'Receive SMS broadcasts only in eligible use cases.', 'restricted_runtime'),
      p('RECEIVE_MMS', 'Receive MMS', 'Receive MMS broadcasts only in eligible use cases.', 'restricted_runtime'),
      p('RECEIVE_WAP_PUSH', 'Receive WAP push', 'Receive supported WAP push messages in eligible messaging use cases.', 'restricted_runtime'),
      p('READ_MEDIA_IMAGES', 'Read images', 'Read shared images on supported Android versions.', 'runtime'),
      p('READ_MEDIA_VIDEO', 'Read videos', 'Read shared videos on supported Android versions.', 'runtime'),
      p('READ_MEDIA_AUDIO', 'Read audio', 'Read shared audio files on supported Android versions.', 'runtime'),
      p('READ_MEDIA_VISUAL_USER_SELECTED', 'Selected photos and videos', 'Access only visual media the user selected.', 'runtime_selected'),
      p('READ_EXTERNAL_STORAGE', 'Legacy storage read', 'Legacy permission for older Android versions; use the Storage Access Framework or media permissions instead.', 'legacy'),
      p('WRITE_EXTERNAL_STORAGE', 'Legacy storage write', 'Legacy permission for older Android versions; scoped storage applies on modern Android.', 'legacy'),
      p('BLUETOOTH_SCAN', 'Bluetooth scan', 'Discover nearby Bluetooth accessories.', 'runtime_nearby'),
      p('BLUETOOTH_CONNECT', 'Bluetooth connect', 'Connect to paired Bluetooth devices.', 'runtime_nearby'),
      p('BLUETOOTH_ADVERTISE', 'Bluetooth advertise', 'Advertise a supported nearby-device service.', 'runtime_nearby'),
      p('NEARBY_WIFI_DEVICES', 'Nearby Wi-Fi devices', 'Discover or connect to nearby Wi-Fi devices where permitted.', 'runtime_nearby'),
      p('ACCESS_LOCAL_NETWORK', 'Local network', 'Android 17 / API 37 local-network access for supported local device discovery.', 'runtime_future', 'Android API 37+'),
      p('UWB_RANGING', 'Ultra-wideband ranging', 'Ranging with compatible UWB hardware and supported devices.', 'runtime_optional'),
      p('NFC', 'NFC', 'Use supported near-field communication features.', 'normal_hardware'),
      p('ACTIVITY_RECOGNITION', 'Physical activity', 'Recognise supported activity states such as walking.', 'runtime'),
      p('BODY_SENSORS', 'Body sensors', 'Read supported body-sensor data when the user enables a connected feature.', 'runtime_sensitive'),
      p('BODY_SENSORS_BACKGROUND', 'Background body sensors', 'Background body-sensor access, subject to additional platform restrictions.', 'restricted_runtime'),
      p('POST_NOTIFICATIONS', 'Post notifications', 'Show NEXUS reminders, reports and mission updates.', 'runtime')
    ]
  },
  {
    id: 'special', title: 'Special app access', intro: 'Usually enabled from a dedicated Android Settings screen. Manifest declarations alone do not grant access.', items: [
      p('PACKAGE_USAGE_STATS', 'App usage access', 'Query supported app usage and foreground-time statistics for MindGuard.', 'special_settings'),
      p('SYSTEM_ALERT_WINDOW', 'Display over other apps', 'Show a user-requested floating assistant or contextual overlay.', 'special_settings'),
      p('WRITE_SETTINGS', 'Modify system settings', 'Change only system settings Android exposes to this special access.', 'special_settings'),
      p('MANAGE_EXTERNAL_STORAGE', 'All files access', 'Broad shared-storage management; restricted by Google Play and unnecessary for ordinary selected-file workflows.', 'special_restricted'),
      p('SCHEDULE_EXACT_ALARM', 'Exact alarm access', 'Schedule exact alarms when the core feature genuinely requires them.', 'special_settings'),
      p('USE_EXACT_ALARM', 'Exact alarm role permission', 'Alternative for eligible apps whose core functionality requires exact alarms; not combined indiscriminately with SCHEDULE_EXACT_ALARM.', 'special_restricted'),
      p('ACCESS_NOTIFICATION_POLICY', 'Do Not Disturb access', 'Manage supported notification policy and quiet-time rules.', 'special_settings'),
      p('REQUEST_IGNORE_BATTERY_OPTIMIZATIONS', 'Battery optimisation exemption', 'Request exemption only for a justified feature; can increase battery use.', 'special_restricted'),
      p('USE_FULL_SCREEN_INTENT', 'Full-screen intents', 'Eligible high-priority alarm or calling UX subject to platform and Play restrictions.', 'special_restricted'),
      p('NotificationListenerService', 'Notification access service', 'Read posted notifications and perform supported notification actions after explicit Settings consent.', 'special_service')
    ]
  },
  {
    id: 'services', title: 'User-enabled Android services', intro: 'These are service frameworks, not ordinary permission checkboxes. The user or device administrator must enable the relevant service.', items: [
      p('BIND_ACCESSIBILITY_SERVICE', 'Accessibility service', 'Only for a narrow, user-understood accessibility purpose. Not NEXUS universal autonomous app control.', 'service_restricted'),
      p('BIND_NOTIFICATION_LISTENER_SERVICE', 'Notification listener', 'Listen to app notifications after the user enables notification access.', 'special_service'),
      p('MediaProjection', 'Screen capture / sharing', 'Requires the Android system consent flow for each capture session; not permanent monitoring.', 'per_session_consent'),
      p('VpnService', 'VPN service', 'Requires system approval and is optional; NEXUS does not need a VPN for normal automation.', 'per_session_consent'),
      p('DevicePolicyManager', 'Device administrator / management', 'Powerful policy controls require appropriate device-owner, profile-owner or delegated management provisioning.', 'managed_device'),
      p('BIND_AUTOFILL_SERVICE', 'Autofill service', 'User selects ArixAI as the autofill provider; credentials must be protected.', 'role_selection'),
      p('BIND_INPUT_METHOD', 'Input method / keyboard', 'User selects ArixAI as a keyboard; typed text can be highly sensitive.', 'role_selection'),
      p('VoiceInteractionService', 'Voice assistant service', 'Requires the user to select an eligible assistant role and follows background microphone rules.', 'role_selection'),
      p('AppFunctions API (Android 16 / API 36)', 'Cross-app AppFunctions', 'Apps can expose typed functions; discovery and invocation by third-party agents depends on caller privilege and system-assistant eligibility.', 'platform_restricted', 'Android API 36+')
    ]
  },
  {
    id: 'user-mediated', title: 'User-mediated access', intro: 'The user selects a file, photo, folder or target application through a system-owned picker or share surface. These grants are narrower than broad storage access.', items: [
      p('Storage Access Framework (ACTION_OPEN_DOCUMENT)', 'Document picker', 'Open only the documents the user selects; URI grants can persist where the platform permits.', 'system_picker'),
      p('Storage Access Framework (ACTION_OPEN_DOCUMENT_TREE)', 'Folder picker', 'Grant access to a user-selected folder tree rather than unrestricted shared storage.', 'system_picker'),
      p('Android Photo Picker', 'Selected photos and videos', 'Choose visual media through the platform picker without broad media-library access.', 'system_picker'),
      p('Android Sharesheet', 'Share hand-off', 'Receive content the user deliberately shares with ArixAI from another application.', 'user_initiated'),
      p('ACTION_CREATE_DOCUMENT', 'Save document', 'Create a document at a user-selected destination through the system picker.', 'system_picker')
    ]
  },
  {
    id: 'roles', title: 'Android default-app roles', intro: 'RoleManager presents a system chooser. NEXUS should request only a role that is essential to a feature.', items: [
      p('ROLE_ASSISTANT', 'Default assistant', 'Assistant entry points and eligible voice-assistant integration.', 'role_selection'),
      p('ROLE_DIALER', 'Default dialler', 'Phone interface and eligible call-handling functions.', 'role_selection'),
      p('ROLE_SMS', 'Default SMS app', 'SMS inbox and eligible messaging functions.', 'role_selection'),
      p('ROLE_CALL_SCREENING', 'Call screening', 'Eligible caller-screening workflows.', 'role_selection'),
      p('ROLE_CALL_REDIRECTION', 'Call redirection', 'Eligible call-routing workflows.', 'role_selection'),
      p('ROLE_BROWSER', 'Default browser', 'Open web links through the selected browser role.', 'role_selection'),
      p('ROLE_HOME', 'Default home / launcher', 'Optional home-screen experience; not required for NEXUS.', 'role_selection'),
      p('ROLE_NOTES', 'Default notes app', 'Eligible note-taking hand-off.', 'role_selection')
    ]
  },
  {
    id: 'normal', title: 'Normal permissions and device declarations', intro: 'These do not normally use a dangerous-permission prompt, but they still have platform rules and purpose restrictions.', items: [
      p('INTERNET', 'Internet', 'Connect to authorised ArixAI services and linked providers.', 'normal'),
      p('ACCESS_NETWORK_STATE', 'Network state', 'Check whether network connectivity is available.', 'normal'),
      p('ACCESS_WIFI_STATE', 'Wi-Fi state', 'Read supported Wi-Fi state.', 'normal'),
      p('CHANGE_WIFI_STATE', 'Change Wi-Fi state', 'Request supported Wi-Fi changes; modern Android limits direct toggles.', 'normal_restricted'),
      p('CHANGE_NETWORK_STATE', 'Change network state', 'Request supported network configuration changes.', 'normal_restricted'),
      p('WAKE_LOCK', 'Wake lock', 'Keep the processor awake briefly for a qualifying foreground operation.', 'normal'),
      p('VIBRATE', 'Vibration', 'Provide haptic feedback.', 'normal'),
      p('RECEIVE_BOOT_COMPLETED', 'Boot completed', 'Restore eligible reminders or scheduled work after device startup.', 'normal'),
      p('USE_BIOMETRIC', 'Biometric prompt', 'Invoke Android biometric authentication for a sensitive local confirmation.', 'normal'),
      p('SET_ALARM', 'Set alarm intent', 'Send a request to a supported alarm application.', 'intent'),
      p('REQUEST_DELETE_PACKAGES', 'Request package uninstall', 'Request an uninstall flow subject to Android confirmation and eligibility.', 'restricted'),
      p('QUERY_ALL_PACKAGES', 'Broad installed-app visibility', 'Broad package visibility is restricted by Google Play; prefer targeted package queries.', 'play_restricted'),
      p('TRANSMIT_IR', 'Infrared transmitter', 'Use supported IR hardware where present.', 'hardware'),
      p('GET_ACCOUNTS', 'Account listing', 'Read account information only when platform access and use case permit.', 'restricted'),
      p('READ_SYNC_SETTINGS', 'Read sync settings', 'Read supported sync settings.', 'normal_restricted'),
      p('WRITE_SYNC_SETTINGS', 'Write sync settings', 'Change supported sync settings.', 'normal_restricted'),
      p('READ_SYNC_STATS', 'Read sync statistics', 'Read supported sync statistics.', 'normal_restricted'),
      p('SET_WALLPAPER', 'Set wallpaper', 'Set a wallpaper through supported Android APIs.', 'normal'),
      p('SET_WALLPAPER_HINTS', 'Wallpaper hints', 'Set wallpaper sizing or layout hints.', 'normal'),
      p('EXPAND_STATUS_BAR', 'Expand status bar', 'System-level capability; not generally available to ordinary apps.', 'system_restricted'),
      p('REORDER_TASKS', 'Reorder tasks', 'Limited task-ordering operation; not general app control.', 'restricted'),
      p('KILL_BACKGROUND_PROCESSES', 'Stop background processes', 'Request termination of eligible background processes; not unrestricted force-stop.', 'restricted'),
      p('FOREGROUND_SERVICE', 'Foreground service base', 'Declare a qualifying user-visible ongoing operation with a persistent notification.', 'manifest_declaration'),
      p('FOREGROUND_SERVICE_CAMERA', 'Camera foreground service', 'Foreground service type for camera use.', 'manifest_declaration'),
      p('FOREGROUND_SERVICE_CONNECTED_DEVICE', 'Connected-device foreground service', 'Foreground service type for device communication.', 'manifest_declaration'),
      p('FOREGROUND_SERVICE_DATA_SYNC', 'Data sync foreground service', 'Foreground service type for data synchronisation.', 'manifest_declaration'),
      p('FOREGROUND_SERVICE_HEALTH', 'Health foreground service', 'Foreground service type for supported health operations.', 'manifest_declaration'),
      p('FOREGROUND_SERVICE_LOCATION', 'Location foreground service', 'Foreground service type for qualifying location use.', 'manifest_declaration'),
      p('FOREGROUND_SERVICE_MEDIA_PLAYBACK', 'Media playback foreground service', 'Foreground service type for active media playback.', 'manifest_declaration'),
      p('FOREGROUND_SERVICE_MEDIA_PROJECTION', 'Media projection foreground service', 'Foreground service type for an approved screen projection.', 'manifest_declaration'),
      p('FOREGROUND_SERVICE_MICROPHONE', 'Microphone foreground service', 'Foreground service type for qualifying microphone use.', 'manifest_declaration'),
      p('FOREGROUND_SERVICE_PHONE_CALL', 'Phone call foreground service', 'Foreground service type for eligible phone call operations.', 'manifest_declaration'),
      p('FOREGROUND_SERVICE_REMOTE_MESSAGING', 'Remote messaging foreground service', 'Foreground service type for qualifying remote messaging.', 'manifest_declaration'),
      p('FOREGROUND_SERVICE_SHORT_SERVICE', 'Short service', 'Foreground service type for brief, time-limited work.', 'manifest_declaration'),
      p('FOREGROUND_SERVICE_SPECIAL_USE', 'Special-use foreground service', 'Requires a clearly justified special-use purpose and applicable declaration.', 'manifest_restricted'),
      p('FOREGROUND_SERVICE_SYSTEM_EXEMPTED', 'System-exempted foreground service', 'Reserved for eligible system-exempted use cases.', 'system_restricted')
    ]
  },
  {
    id: 'health', title: 'Health Connect data permissions', intro: 'Health Connect uses per-data-type grants. These are optional and should be requested one data type at a time.', items: [
      p('android.permission.health.READ_STEPS', 'Read steps', 'Read step records from Health Connect.', 'health_connect'),
      p('android.permission.health.WRITE_STEPS', 'Write steps', 'Write step records to Health Connect.', 'health_connect'),
      p('android.permission.health.READ_HEART_RATE', 'Read heart rate', 'Read heart-rate records.', 'health_connect_sensitive'),
      p('android.permission.health.WRITE_HEART_RATE', 'Write heart rate', 'Write heart-rate records.', 'health_connect_sensitive'),
      p('android.permission.health.READ_SLEEP', 'Read sleep', 'Read sleep-session records.', 'health_connect_sensitive'),
      p('android.permission.health.WRITE_SLEEP', 'Write sleep', 'Write sleep-session records.', 'health_connect_sensitive'),
      p('android.permission.health.READ_EXERCISE', 'Read exercise', 'Read exercise sessions.', 'health_connect'),
      p('android.permission.health.WRITE_EXERCISE', 'Write exercise', 'Write exercise sessions.', 'health_connect'),
      p('android.permission.health.READ_DISTANCE', 'Read distance', 'Read distance records.', 'health_connect'),
      p('android.permission.health.WRITE_DISTANCE', 'Write distance', 'Write distance records.', 'health_connect'),
      p('android.permission.health.READ_TOTAL_CALORIES_BURNED', 'Read calories burned', 'Read total calorie-burn records.', 'health_connect_sensitive'),
      p('android.permission.health.WRITE_TOTAL_CALORIES_BURNED', 'Write calories burned', 'Write total calorie-burn records.', 'health_connect_sensitive'),
      p('android.permission.health.READ_OXYGEN_SATURATION', 'Read oxygen saturation', 'Read oxygen-saturation records.', 'health_connect_sensitive'),
      p('android.permission.health.READ_BLOOD_PRESSURE', 'Read blood pressure', 'Read blood-pressure records.', 'health_connect_sensitive'),
      p('android.permission.health.READ_WEIGHT', 'Read weight', 'Read weight records.', 'health_connect_sensitive'),
      p('android.permission.health.READ_HEIGHT', 'Read height', 'Read height records.', 'health_connect_sensitive'),
      p('android.permission.health.READ_NUTRITION', 'Read nutrition', 'Read nutrition records.', 'health_connect_sensitive')
    ]
  },
  {
    id: 'restricted', title: 'System-restricted permissions and operations', intro: 'An ordinary app cannot obtain these just by declaring them. They need system signing, privileged status, device-owner provisioning or another authorised platform pathway.', items: [
      p('WRITE_SECURE_SETTINGS', 'Secure settings write', 'Privileged/system-level access; not an ordinary runtime grant.', 'system_restricted'),
      p('REBOOT', 'Reboot device', 'Restricted system operation.', 'system_restricted'),
      p('DEVICE_POWER', 'Device power control', 'Privileged device-power operation.', 'system_restricted'),
      p('DUMP', 'System diagnostics dump', 'Privileged diagnostic access.', 'system_restricted'),
      p('READ_LOGS', 'System logs', 'Restricted system logging access.', 'system_restricted'),
      p('INSTALL_PACKAGES', 'Silent package installation', 'Privileged package installation; not an ordinary app capability.', 'system_restricted'),
      p('DELETE_PACKAGES', 'Privileged package deletion', 'Privileged package-management operation.', 'system_restricted'),
      p('FORCE_STOP_PACKAGES', 'Force-stop packages', 'System-restricted package-management operation.', 'system_restricted'),
      p('MODIFY_PHONE_STATE', 'Modify phone state', 'Protected telephony functionality.', 'system_restricted'),
      p('READ_PRIVILEGED_PHONE_STATE', 'Privileged phone state', 'Privileged phone-state information.', 'system_restricted'),
      p('CAPTURE_AUDIO_OUTPUT', 'Capture audio output', 'Protected audio-capture capability.', 'system_restricted'),
      p('CAPTURE_VIDEO_OUTPUT', 'Capture video output', 'Protected video-capture capability.', 'system_restricted'),
      p('INTERACT_ACROSS_USERS_FULL', 'Cross-user interaction', 'System-level cross-user interaction.', 'system_restricted'),
      p('MANAGE_USERS', 'Manage Android users', 'System user-management functionality.', 'system_restricted'),
      p('MASTER_CLEAR', 'Factory reset operation', 'System-level reset operation; unavailable to ordinary third-party apps.', 'system_restricted')
    ]
  }
];

export const NEXUS_AUTONOMY_LEVELS = [
  { id: 'assistant', name: 'Assistant', note: 'Analyse, recommend and prepare. No external execution.' },
  { id: 'autopilot', name: 'Autopilot', note: 'Run pre-approved, low-risk local actions only.' },
  { id: 'supervised', name: 'Supervised autonomy', note: 'Prepare complex actions and ask before sensitive operations.' },
  { id: 'mission_protection', name: 'Mission protection', note: 'Require step-up verification and explicit approval for sensitive or consequential actions.' }
];

export const NEXUS_CONNECTORS = [
  { id: 'gmail', name: 'Gmail', domains: ['communication'], description: 'Read authorised mail, create drafts and send only after approval.' },
  { id: 'google_calendar', name: 'Google Calendar', domains: ['schedule'], description: 'Read schedules and create or update events after approval.' },
  { id: 'android_companion', name: 'Android companion', domains: ['wellbeing', 'device', 'files', 'media'], description: 'Native usage access, device routines and user-granted Android capabilities.' },
  { id: 'health_connect', name: 'Health Connect', domains: ['personal'], description: 'Optional per-data-type wellness records.' },
  { id: 'smart_home', name: 'Smart home', domains: ['environment'], description: 'Supported devices via a connected and authorised home platform.' }
];
