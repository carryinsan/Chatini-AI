// Chrome Extension Background Worker
chrome.runtime.onInstalled.addListener(() => {
  console.log("ArixAI Gods-Eye Extension active.");
});

// Relay messages between Popup and Content Scripts securely
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (!sender || sender.id !== chrome.runtime.id || sender.tab) {
    sendResponse({ ok: false, error: "Unauthorized message sender." });
    return false;
  }
  if (!request || typeof request !== "object") {
    sendResponse({ ok: false, error: "Invalid request payload." });
    return false;
  }
  if (request.action === "EXECUTE_OVERLAY_QUERY") {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs && tabs[0] && tabs[0].id) {
        chrome.tabs.sendMessage(tabs[0].id, {
          action: "INJECT_ARIX_CANVAS",
          payload: request.payload
        }, { frameId: 0 }, (res) => {
          if (chrome.runtime.lastError) {
            sendResponse({ ok: false, error: chrome.runtime.lastError.message });
          } else {
            sendResponse(res || { ok: true });
          }
        });
      } else {
        sendResponse({ ok: false, error: "No active tab found." });
      }
    });
    return true; // Keep channel open for async response
  }
});
