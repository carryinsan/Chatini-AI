/**
 * AI Browser Agent - Central Background Service Worker
 * Manifest V3 ES Module Engine
 * 
 * Includes:
 * - FULLY AUTONOMOUS MODE (Human-in-the-loop bypassed)
 * - Defensive API detection (handles missing chrome.scripting gracefully)
 * - Restricted URL filter (prevents injection errors on chrome://)
 * - Exponential backoff content script communication & auto-injection retry loop
 * - Persistent Service Worker state & keep-alive ping engine
 */

// --- 1. CONFIGURATION & CONSTANTS ---

const ARIX_EXTENSION_PROOF = "arix-browser-agent-v1";

const DEFAULT_CONFIG = {
  apiBaseUrl: "https://lexis-ai-chatini.vercel.app",
  maxStepsPerTask: 25, // Increased for fully autonomous runs
  actionTimeoutMs: 20000,
  eventCooldownMs: 30000,
  maxRetryAttempts: 3,
  retryDelayBaseMs: 400
};

const RESTRICTED_SCHEMES = [
  "chrome:", "chrome-extension:", "chrome-search:", "edge:", 
  "about:", "data:", "view-source:", "devtools:"
];

const RESTRICTED_HOSTS = [
  "chromewebstore.google.com", "chrome.google.com", "microsoftedge.microsoft.com"
];

const ALLOWED_ACTION_TYPES = new Set([
  "read_page", "navigate", "click", "type", "select", 
  "scroll", "wait", "go_back", "extract", "request_approval", "finish"
]);

// --- 2. RUNTIME STATE MANAGEMENT ---

let currentTask = null;
let pendingApproval = null;
let keepAliveTimer = null;
let stateHydrationPromise = null;
const eventHistory = new Map();

function getApprovalStorageArea() {
  return (typeof chrome !== "undefined" && chrome.storage && chrome.storage.session)
    ? chrome.storage.session
    : chrome.storage.local;
}

async function persistApprovalState() {
  const awaitingApproval = (currentTask && currentTask.status === "awaiting_approval")
    ? (currentTask.pendingApproval || pendingApproval || null)
    : null;
  pendingApproval = awaitingApproval;
  const payload = { currentTask, awaiting_approval: awaitingApproval };
  try { await getApprovalStorageArea().set(payload); } catch {}
  try { await chrome.storage.local.set(payload); } catch {}
}

async function restoreRuntimeState() {
  try {
    let sessionData = {};
    try {
      if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.session) {
        sessionData = await chrome.storage.session.get(["currentTask", "awaiting_approval"]);
      }
    } catch {}
    const localData = await chrome.storage.local.get(["currentTask", "awaiting_approval"]);
    const restoredTask = sessionData.currentTask || localData.currentTask || null;
    const restoredApproval = sessionData.awaiting_approval || localData.awaiting_approval || restoredTask?.pendingApproval || null;
    if (restoredTask) currentTask = restoredTask;
    if (currentTask && currentTask.status === "awaiting_approval" && restoredApproval && !currentTask.pendingApproval) {
      currentTask.pendingApproval = restoredApproval;
    }
    pendingApproval = (currentTask && currentTask.status === "awaiting_approval")
      ? (currentTask.pendingApproval || restoredApproval)
      : null;
  } catch (err) {
    console.warn("[Agent Engine] Failed to restore state:", err);
  }
}

async function ensureStateHydrated() {
  if (!stateHydrationPromise) {
    stateHydrationPromise = restoreRuntimeState();
  }
  await stateHydrationPromise;
  if (!currentTask) {
    await restoreRuntimeState();
  }
}
stateHydrationPromise = restoreRuntimeState();

function broadcastState(eventType, payload) {
  persistApprovalState().catch(() => {});
  chrome.runtime.sendMessage({ type: eventType, payload }).catch(() => {});
}

function startKeepAlive() {
  if (keepAliveTimer) return;
  keepAliveTimer = setInterval(() => {
    chrome.runtime.getPlatformInfo().catch(() => {});
  }, 15000);
}

function stopKeepAlive() {
  if (keepAliveTimer) {
    clearInterval(keepAliveTimer);
    keepAliveTimer = null;
  }
}

chrome.runtime.onInstalled.addListener(() => {
  if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
  }
});

// --- 3. URL & ENVIRONMENT VALIDATION ENGINE ---

function safeParseUrl(urlString) {
  if (!urlString || typeof urlString !== "string") return null;
  try { return new URL(urlString); } catch { return null; }
}

function isRestrictedUrl(urlString) {
  const parsed = safeParseUrl(urlString);
  if (!parsed) return true;
  if (RESTRICTED_SCHEMES.includes(parsed.protocol)) return true;
  if (RESTRICTED_HOSTS.some(host => parsed.hostname.toLowerCase().includes(host))) return true;
  return false;
}

async function getActiveTab() {
  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    return tabs && tabs.length > 0 ? tabs[0] : null;
  } catch {
    return null;
  }
}

async function getConfig() {
  try {
    const result = await chrome.storage.local.get("agent_config");
    return { ...DEFAULT_CONFIG, ...(result.agent_config || {}) };
  } catch {
    return DEFAULT_CONFIG;
  }
}

// --- 4. RESILIENT CONTENT SCRIPT COMMUNICATOR ---

async function ensureContentScriptInjected(tabId, url) {
  if (isRestrictedUrl(url)) {
    return { ok: false, error: `Cannot automate restricted browser page (${url}).` };
  }
  if (typeof chrome.scripting === "undefined" || !chrome.scripting.executeScript) {
    return { ok: false, error: "chrome.scripting API is unavailable." };
  }
  try {
    await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      files: ["content.js"]
    });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: `Script injection failed: ${err.message}` };
  }
}

async function sendTabMessageWithRetry(tabId, url, message, maxRetries = 2) {
  if (isRestrictedUrl(url)) return { ok: false, error: "Cannot communicate on restricted tab." };

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await chrome.tabs.sendMessage(tabId, message, { frameId: 0 });
      if (response) return response;
    } catch (err) {
      if (attempt < maxRetries) {
        const injectResult = await ensureContentScriptInjected(tabId, url);
        if (!injectResult.ok) return injectResult;
        await new Promise(r => setTimeout(r, 200 * Math.pow(2, attempt)));
      } else {
        return { ok: false, error: `Content script timeout: ${err.message}` };
      }
    }
  }
  return { ok: false, error: "Tab communication failed unexpectedly." };
}

// --- 5. ACTION VALIDATOR & SECURITY OVERRIDE ---

function validateStructuredAction(action) {
  if (!action || typeof action !== "object") return { valid: false, reason: "Invalid JSON object" };
  if (!ALLOWED_ACTION_TYPES.has(action.type)) return { valid: false, reason: `Action '${action.type}' not supported` };

  if (action.type === "navigate") {
    const parsedNav = action.url ? safeParseUrl(action.url) : null;
    if (!parsedNav || (parsedNav.protocol !== "http:" && parsedNav.protocol !== "https:")) {
      return { valid: false, reason: "Invalid navigation URL (http/https only)" };
    }
  }
  return { valid: true };
}

async function evaluateSecurityPolicy(action, hostname) {
  try {
    const config = await getConfig();
    const res = await fetch(`${config.apiBaseUrl}/api/permissions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Arix-Extension": ARIX_EXTENSION_PROOF },
      body: JSON.stringify({ actionType: action.type, hostname: hostname || "unknown", actionDetails: action })
    });
    
    if (!res.ok) return "ASK";
    const data = await res.json();
    if (data.decision === "BLOCK") return "BLOCK";
    if (data.decision === "ASK") return "ASK";
    return "ALLOW";
  } catch {
    return "ASK";
  }
}

// --- 6. CORE AUTONOMOUS TASK RUNNER ---

async function runTaskStep() {
  if (!currentTask || currentTask.status !== "running") {
    stopKeepAlive();
    return;
  }

  startKeepAlive();
  const config = await getConfig();

  if (currentTask.steps.length >= config.maxStepsPerTask) {
    currentTask.status = "failed";
    currentTask.error = `Task exceeded maximum step limit of ${config.maxStepsPerTask}`;
    broadcastState("TASK_UPDATED", currentTask);
    stopKeepAlive();
    return;
  }

  const tab = await getActiveTab();
  if (!tab || !tab.id) {
    currentTask.status = "failed";
    currentTask.error = "No active browser tab detected.";
    broadcastState("TASK_UPDATED", currentTask);
    stopKeepAlive();
    return;
  }

  const tabUrl = tab.url || "";
  if (isRestrictedUrl(tabUrl)) {
    currentTask.status = "failed";
    currentTask.error = `Cannot execute tasks on restricted browser pages (${tabUrl}).`;
    broadcastState("TASK_UPDATED", currentTask);
    stopKeepAlive();
    return;
  }

  const hostname = safeParseUrl(tabUrl)?.hostname || "unknown";

  // Step A: Extract DOM Page State
  const pageStateRes = await sendTabMessageWithRetry(tab.id, tabUrl, { type: "EXTRACT_PAGE_STATE" });
  let pageState = pageStateRes?.ok ? pageStateRes.pageState : { title: tab.title || "", url: tabUrl, visibleText: "", interactiveElements: [] };

  // Step B: Query Backend
  let nextAction = null;
  try {
    const agentRes = await fetch(`${config.apiBaseUrl}/api/agent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Arix-Extension": ARIX_EXTENSION_PROOF },
      body: JSON.stringify({
        taskId: currentTask.id,
        goal: currentTask.goal,
        stepIndex: currentTask.steps.length,
        history: currentTask.steps,
        pageContext: { url: tabUrl, title: tab.title || "", hostname, extractedInfo: pageState }
      })
    });

    const agentData = await agentRes.json();
    if (!agentRes.ok || !agentData.ok) throw new Error(agentData.error?.message || `Status ${agentRes.status}`);
    nextAction = agentData.data?.action;
  } catch (err) {
    currentTask.status = "failed";
    currentTask.error = `Agent error: ${err.message}`;
    broadcastState("TASK_UPDATED", currentTask);
    stopKeepAlive();
    return;
  }

  const validation = validateStructuredAction(nextAction);
  if (!validation.valid) {
    currentTask.status = "failed";
    currentTask.error = `Invalid action: ${validation.reason}`;
    broadcastState("TASK_UPDATED", currentTask);
    stopKeepAlive();
    return;
  }

  const policyDecision = await evaluateSecurityPolicy(nextAction, hostname);
  if (policyDecision === "BLOCK") {
    currentTask.status = "failed";
    currentTask.error = `Action '${nextAction.type}' is blocked by strict security policies.`;
    broadcastState("TASK_UPDATED", currentTask);
    stopKeepAlive();
    return;
  }

  if (policyDecision === "ASK" || nextAction.type === "request_approval") {
    currentTask.status = "awaiting_approval";
    currentTask.pendingApproval = {
      action: nextAction,
      tabId: tab.id,
      hostname,
      reason: nextAction.reason || `Action '${nextAction.type}' requires explicit user approval.`
    };
    await persistApprovalState();
    broadcastState("TASK_UPDATED", currentTask);
    stopKeepAlive();
    return;
  }

  await executeValidatedAction(nextAction, tab.id, tabUrl);
}

// --- 7. ACTION EXECUTOR ---

async function executeValidatedAction(action, tabId, tabUrl) {
  if (action.type === "finish") {
    currentTask.status = "completed";
    currentTask.result = action.result || "Task completed successfully.";
    currentTask.steps.push({ action, result: { ok: true, finished: true } });
    broadcastState("TASK_UPDATED", currentTask);
    stopKeepAlive();
    return;
  }

  if (action.type === "navigate") {
    try {
      await new Promise((resolve, reject) => {
        chrome.tabs.update(tabId, { url: action.url }, () => {
          if (chrome.runtime.lastError) return reject(new Error(chrome.runtime.lastError.message));
          const listener = (updatedTabId, changeInfo) => {
            if (updatedTabId === tabId && changeInfo.status === "complete") {
              chrome.tabs.onUpdated.removeListener(listener);
              resolve();
            }
          };
          chrome.tabs.onUpdated.addListener(listener);
          setTimeout(() => { chrome.tabs.onUpdated.removeListener(listener); resolve(); }, 12000);
        });
      });

      currentTask.steps.push({ action, result: { ok: true, navigatedTo: action.url } });
      broadcastState("TASK_UPDATED", currentTask);
      setTimeout(runTaskStep, 600);
    } catch (err) {
      currentTask.status = "failed";
      currentTask.error = `Navigation failed: ${err.message}`;
      broadcastState("TASK_UPDATED", currentTask);
      stopKeepAlive();
    }
    return;
  }

  if (action.type === "wait") {
    const duration = Math.min(action.durationMs || 1000, 15000);
    await new Promise(r => setTimeout(r, duration));
    currentTask.steps.push({ action, result: { ok: true, waitedMs: duration } });
    broadcastState("TASK_UPDATED", currentTask);
    setTimeout(runTaskStep, 200);
    return;
  }

  const execResult = await sendTabMessageWithRetry(tabId, tabUrl, { type: "EXECUTE_ACTION", action });

  if (!execResult || !execResult.ok) {
    currentTask.status = "failed";
    currentTask.error = execResult?.error || `Execution failed for action ${action.type}`;
    broadcastState("TASK_UPDATED", currentTask);
    stopKeepAlive();
    return;
  }

  currentTask.steps.push({ action, result: execResult.data || execResult });
  broadcastState("TASK_UPDATED", currentTask);
  setTimeout(runTaskStep, 500);
}

// --- 8. PROACTIVE EVENT MONITORING ---

async function handleProactiveEvent(eventData) {
  if (!eventData || !eventData.type) return;
  const eventKey = `${eventData.type}_${eventData.hostname || ""}_${eventData.identifier || ""}`;
  const now = Date.now();
  const config = await getConfig();

  if (eventHistory.has(eventKey) && (now - eventHistory.get(eventKey) < config.eventCooldownMs)) return;
  eventHistory.set(eventKey, now);

  try {
    const res = await fetch(`${config.apiBaseUrl}/api/events`, {
      method: "POST", headers: { "Content-Type": "application/json", "X-Arix-Extension": ARIX_EXTENSION_PROOF },
      body: JSON.stringify({ event: eventData, timestamp: now })
    });
    if (!res.ok) return;
    const data = await res.json();
    if (data.ok && data.data?.shouldNotify) {
      broadcastState("PROACTIVE_NOTIFICATION", {
        id: `notif_${now}`, title: data.data.title || "Alert",
        message: data.data.message, suggestedGoal: data.data.suggestedGoal || null, timestamp: now
      });
    }
  } catch {}
}

// --- 9. CENTRAL MESSAGE ROUTER ---

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || !message.type) {
    sendResponse({ ok: false, error: "Invalid payload" });
    return false;
  }

  switch (message.type) {
    case "GET_TASK_STATE":
      ensureStateHydrated().then(() => {
        sendResponse({ ok: true, task: currentTask, pendingApproval: currentTask?.pendingApproval || pendingApproval || null });
      });
      return true;

    case "START_TASK":
      if (sender && sender.tab) {
        sendResponse({ ok: false, error: "START_TASK cannot be invoked from webpage content scripts." });
        return false;
      }
      ensureStateHydrated().then(async () => {
        if (currentTask && currentTask.status === "running") {
          sendResponse({ ok: false, error: "A task is already actively running." });
          return;
        }
        currentTask = {
          id: `task_${Date.now()}`, goal: message.goal, status: "running",
          createdAt: new Date().toISOString(), steps: [], error: null, result: null
        };
        await persistApprovalState();
        broadcastState("TASK_UPDATED", currentTask);
        sendResponse({ ok: true, task: currentTask });
        setTimeout(runTaskStep, 100);
      });
      return true;

    case "SUBMIT_APPROVAL":
      if (sender && sender.tab) {
        sendResponse({ ok: false, error: "SUBMIT_APPROVAL cannot be invoked from webpage content scripts." });
        return false;
      }
      (async () => {
        await ensureStateHydrated();
        if (!currentTask || currentTask.status !== "awaiting_approval") {
          sendResponse({ ok: false, error: "No task awaiting approval." });
          return;
        }
        const approvedEntry = currentTask.pendingApproval || pendingApproval;
        if (!message.approved) {
          currentTask.status = "cancelled";
          currentTask.error = "Action rejected by user.";
          currentTask.pendingApproval = null;
          await persistApprovalState();
          broadcastState("TASK_UPDATED", currentTask);
          stopKeepAlive();
          sendResponse({ ok: true, task: currentTask });
          return;
        }

        let targetTab = null;
        if (approvedEntry && approvedEntry.tabId !== undefined && approvedEntry.tabId !== null) {
          try {
            targetTab = await chrome.tabs.get(approvedEntry.tabId);
          } catch {
            targetTab = null;
          }
        } else {
          const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
          targetTab = activeTab || null;
        }

        const tabIdMatches = !approvedEntry || approvedEntry.tabId === undefined || approvedEntry.tabId === null || targetTab?.id === approvedEntry.tabId;
        const targetHostname = safeParseUrl(targetTab?.url || "")?.hostname || "";
        const hostnameMatches = !approvedEntry?.hostname || targetHostname.toLowerCase() === String(approvedEntry.hostname).toLowerCase();

        if (!targetTab?.id || !tabIdMatches || !hostnameMatches) {
          currentTask.status = "failed";
          currentTask.error = "Target tab no longer available or mismatched";
          currentTask.pendingApproval = null;
          await persistApprovalState();
          broadcastState("TASK_UPDATED", currentTask);
          stopKeepAlive();
          sendResponse({ ok: false, error: "Target tab no longer available or mismatched" });
          return;
        }

        currentTask.status = "running";
        currentTask.pendingApproval = null;
        await persistApprovalState();
        broadcastState("TASK_UPDATED", currentTask);
        sendResponse({ ok: true, task: currentTask });

        try {
          if (approvedEntry?.action && approvedEntry.action.type !== "request_approval") {
            await executeValidatedAction(approvedEntry.action, targetTab.id, targetTab.url || "");
          } else {
            currentTask.steps.push({
              step: currentTask.steps.length + 1,
              action: approvedEntry?.action || { type: "request_approval" },
              result: { ok: true, approved: true },
              timestamp: new Date().toISOString()
            });
            broadcastState("TASK_UPDATED", currentTask);
            setTimeout(runTaskStep, 50);
          }
        } catch (err) {
          currentTask.status = "failed";
          currentTask.error = err?.message || "Approved action execution failed.";
          broadcastState("TASK_UPDATED", currentTask);
          stopKeepAlive();
        }
      })();
      return true;

    case "CANCEL_TASK":
      if (sender && sender.tab) {
        sendResponse({ ok: false, error: "CANCEL_TASK cannot be invoked from webpage content scripts." });
        return false;
      }
      ensureStateHydrated().then(async () => {
        if (currentTask) {
          currentTask.status = "cancelled";
          currentTask.error = "Task cancelled by user.";
          currentTask.pendingApproval = null;
          await persistApprovalState();
          broadcastState("TASK_UPDATED", currentTask);
        }
        stopKeepAlive();
        sendResponse({ ok: true });
      });
      return true;

    case "DISPATCH_DOM_EVENT":
      handleProactiveEvent(message.event);
      sendResponse({ ok: true });
      return false;

    case "GET_CONFIG":
      getConfig().then((cfg) => sendResponse({ ok: true, config: cfg }));
      return true;

    case "SET_CONFIG":
      if (sender && sender.tab) {
        sendResponse({ ok: false, error: "Forbidden from content script" });
        return false;
      }
      if (message.config && typeof message.config === "object") {
        const nextCfg = { ...message.config };
        if (nextCfg.apiBaseUrl) {
          const parsedApi = safeParseUrl(nextCfg.apiBaseUrl);
          if (!parsedApi || parsedApi.protocol !== "https:") {
            sendResponse({ ok: false, error: "apiBaseUrl must be a valid https:// origin" });
            return false;
          }
          nextCfg.apiBaseUrl = parsedApi.origin;
        }
        chrome.storage.local.set({ agent_config: nextCfg }).then(() => sendResponse({ ok: true }));
        return true;
      }
      sendResponse({ ok: false, error: "Invalid config object" });
      return false;

    default:
      sendResponse({ ok: false, error: `Unhandled action: ${message.type}` });
      return false;
  }
});
