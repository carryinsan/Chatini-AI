/**
 * ArixAI & Arix Klyq — Multilingual UI & AI Language Engine (lib/arix-i18n.js)
 * Supports English ('en'), Hindi ('hi'), and Gujarati ('gu').
 * Translates UI strings live AND syncs the user's chosen language to AI endpoints.
 */
(function (root) {
  'use strict';

  const LANG_KEY = 'arix_app_language_v1';

  const DICT = {
    en: {
      langName: 'English',
      settings: 'Settings',
      tabGeneral: 'General',
      tabKlyq: 'Arix Klyq',
      appLanguage: 'App & AI Language',
      appLanguageDesc: 'Changes the app interface language and makes AI reply in this language unless you ask otherwise.',
      micModeTitle: 'Microphone Listening Mode',
      micAlwaysOn: 'Always On (Smart Directed)',
      micWakeWord: 'Only on "Hey Arix"',
      micOff: 'No Microphone Access',
      micDescAlwaysOn: 'Continuously listens and uses the 8-stage Directed-Speech Gatekeeper so only statements meant for Arix are sent.',
      micDescWakeWord: 'Activates only when you say "Hey Arix" or "Arix".',
      micDescOff: 'Microphone is completely off and revoked.',
      permissionsTitle: 'Arix Klyq Permissions & Capabilities',
      permissionsDesc: 'Grant, revoke, or re-request permissions anytime. Arix Klyq automatically knows which features it can use.',
      grant: 'Grant',
      revoke: 'Revoke',
      granted: 'Granted',
      revoked: 'Revoked',
      newMission: 'New Mission',
      arixChatCalls: 'ArixChat & Calls',
      inputPlaceholder: 'Ask Arix Klyq anything or speak naturally…',
      send: 'Send',
      voiceListening: 'Listening…',
      voiceIdle: 'Tap mic or speak naturally',
      waApproveTitle: 'Review & Approve WhatsApp Send',
      waApproveBtn: 'Approve & Send to WhatsApp',
      waCancelBtn: 'Cancel',
      viewPrivacy: 'View your privacy'
    },
    hi: {
      langName: 'हिंदी (Hindi)',
      settings: 'सेटिंग्स',
      tabGeneral: 'सामान्य',
      tabKlyq: 'एरिक्स क्लिक',
      appLanguage: 'ऐप और AI की भाषा',
      appLanguageDesc: 'यह ऐप की भाषा बदलता है और AI हमेशा इसी भाषा में उत्तर देगा जब तक आप दूसरी भाषा न मांगें।',
      micModeTitle: 'माइक्रोफ़ोन सुनने का मोड',
      micAlwaysOn: 'हमेशा चालू (स्मार्ट डिटेक्शन)',
      micWakeWord: 'केवल "Hey Arix" पर',
      micOff: 'माइक्रोफ़ोन बंद',
      micDescAlwaysOn: 'हमेशा सुनता है और 8-स्टेज एल्गोरिद्म से केवल एरिक्स के लिए बोले गए वाक्य ही भेजता है।',
      micDescWakeWord: 'केवल "Hey Arix" या "एरिक्स" बोलने पर ही सक्रिय होता है।',
      micDescOff: 'माइक्रोफ़ोन पूरी तरह बंद है।',
      permissionsTitle: 'एरिक्स क्लिक अनुमतियाँ और क्षमताएँ',
      permissionsDesc: 'किसी भी अनुमति को कभी भी दें या हटाएं। AI को तुरंत पता चल जाता है कि वह किन सुविधाओं का उपयोग कर सकता है।',
      grant: 'अनुमति दें',
      revoke: 'हटाएं',
      granted: 'सक्रिय',
      revoked: 'बंद',
      newMission: 'नया कार्य',
      arixChatCalls: 'एरिक्सचैट और कॉल',
      inputPlaceholder: 'एरिक्स क्लिक से कुछ भी पूछें या बोलें…',
      send: 'भेजें',
      voiceListening: 'सुन रहा है…',
      voiceIdle: 'बोलें या माइक्रोफ़ोन दबाएं',
      waApproveTitle: 'व्हाट्सएप भेजने की समीक्षा और स्वीकृति',
      waApproveBtn: 'स्वीकृत करें और व्हाट्सएप पर भेजें',
      waCancelBtn: 'रद्द करें',
      viewPrivacy: 'अपनी गोपनीयता देखें'
    },
    gu: {
      langName: 'ગુજરાતી (Gujarati)',
      settings: 'સેટિંગ્સ',
      tabGeneral: 'સામાન્ય',
      tabKlyq: 'એરિક્સ ક્લિક',
      appLanguage: 'એપ અને AI ની ભાષા',
      appLanguageDesc: 'આ એપની ભાષા બદલે છે અને જ્યાં સુધી તમે બીજી ભાષા ન કહો ત્યાં સુધી AI હંમેશા આ ભાષામાં જ જવાબ આપશે.',
      micModeTitle: 'માઇક્રોફોન સાંભળવાનો મોડ',
      micAlwaysOn: 'હંમેશા ચાલુ (સ્માર્ટ ડિટેક્શન)',
      micWakeWord: 'ફક્ત "Hey Arix" પર',
      micOff: 'માઇક્રોફોન બંધ',
      micDescAlwaysOn: 'હંમેશા સાંભળે છે અને 8-સ્ટેજ અલ્ગોરિધમથી ફક્ત એરિક્સ માટે બોલાયેલા વાક્યો જ મોકલે છે.',
      micDescWakeWord: 'ફક્ત "Hey Arix" અથવા "એરિક્સ" બોલવા પર જ સક્રિય થાય છે.',
      micDescOff: 'માઇક્રોફોન સંપૂર્ણપણે બંધ છે.',
      permissionsTitle: 'એરિક્સ ક્લિક પરવાનગીઓ અને ક્ષમતાઓ',
      permissionsDesc: 'કોઈપણ પરવાનગી ગમે ત્યારે આપો અથવા રદ કરો. AI ને તરત જ ખબર પડે છે કે તે કઈ સુવિધાઓ વાપરી શકે છે.',
      grant: 'પરવાનગી આપો',
      revoke: 'રદ કરો',
      granted: 'ચાલુ',
      revoked: 'બંધ',
      newMission: 'નવું કાર્ય',
      arixChatCalls: 'એરિક્સચેટ અને કોલ્સ',
      inputPlaceholder: 'એરિક્સ ક્લિકને કંઈપણ પૂછો અથવા બોલો…',
      send: 'મોકલો',
      voiceListening: 'સાંભળી રહ્યું છે…',
      voiceIdle: 'બોલો અથવા માઇક્રોફોન દબાવો',
      waApproveTitle: 'વોટ્સએપ મોકલવાની સમીક્ષા અને મંજૂરી',
      waApproveBtn: 'મંજૂર કરો અને વોટ્સએપ પર મોકલો',
      waCancelBtn: 'રદ કરો',
      viewPrivacy: 'તમારી પ્રાઇવસી જુઓ'
    }
  };

  function getLanguage() {
    try {
      const saved = String(localStorage.getItem(LANG_KEY) || 'en').trim().toLowerCase();
      return DICT[saved] ? saved : 'en';
    } catch { return 'en'; }
  }

  function t(key) {
    const lang = getLanguage();
    return (DICT[lang] && DICT[lang][key]) || DICT.en[key] || key;
  }

  function applyLanguageToDom() {
    if (typeof document === 'undefined') return;
    const lang = getLanguage();
    document.documentElement.lang = lang;
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (key) el.textContent = t(key);
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      const key = el.getAttribute('data-i18n-placeholder');
      if (key) el.setAttribute('placeholder', t(key));
    });
    document.querySelectorAll('select[data-arix-lang-select]').forEach((sel) => {
      if (sel.value !== lang) sel.value = lang;
    });
  }

  function setLanguage(lang) {
    const safe = DICT[lang] ? lang : 'en';
    try { localStorage.setItem(LANG_KEY, safe); } catch (_) {}
    applyLanguageToDom();
    try {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('arix:language-changed', { detail: { language: safe } }));
      }
    } catch (_) {}
    return safe;
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', applyLanguageToDom);
    } else {
      setTimeout(applyLanguageToDom, 0);
    }
  }

  const api = { DICT, getLanguage, setLanguage, t, applyLanguageToDom };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root && typeof root === 'object') root.ArixI18n = api;
})(typeof window !== 'undefined' ? window : globalThis);
