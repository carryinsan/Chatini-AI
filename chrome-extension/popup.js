let selectedModel = 'oracle';
let pageContext = null;

// Domain URL for your deployed Vercel Backend
const BACKEND_URL = "https://lexis-ai-chatini.vercel.app";
const ARIX_EXTENSION_PROOF = "arix-gods-eye-v1";

document.addEventListener('DOMContentLoaded', async () => {
  // Model Selector Logic
  const modelBtns = document.querySelectorAll('.model-btn');
  modelBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      modelBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      selectedModel = btn.getAttribute('data-model');
    });
  });

  // Extract page context from active tab
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs[0] && tabs[0].id) {
      chrome.tabs.sendMessage(tabs[0].id, { action: "EXTRACT_PAGE_CONTEXT" }, (response) => {
        const info = document.getElementById('context-info');
        if (chrome.runtime.lastError || !response || !response.success) {
          info.innerHTML = "<strong>Page Context:</strong> Restricted system page or extension reloading.";
          return;
        }
        pageContext = response.context;
        const safeTitle = escapeHtml(String(pageContext.title || 'Untitled').substring(0, 35));
        const safeSel = pageContext.selectedText
          ? `<br><strong>Selected:</strong> "${escapeHtml(String(pageContext.selectedText).substring(0, 50))}..."`
          : '';
        info.innerHTML = `<strong>Page:</strong> ${safeTitle}...${safeSel}`;
      });
    }
  });

  // Handle Analysis Click
  document.getElementById('analyze-btn').addEventListener('click', handlePageAnalysis);
});

async function handlePageAnalysis() {
  const inputEl = document.getElementById('extension-input');
  const btn = document.getElementById('analyze-btn');
  const statusEl = document.getElementById('status-text');

  const userText = inputEl.value.trim() || "Analyze this webpage and summarize key insights, risks, and facts.";

  btn.disabled = true;
  btn.innerText = "Analyzing Web Context...";
  statusEl.innerText = "Routing to ArixAI Edge...";

  let compiledPrompt = userText;
  if (pageContext) {
    compiledPrompt = `[SYSTEM: USER IS READING THIS WEBPAGE]:\nURL: ${pageContext.url}\nTitle: ${pageContext.title}\n${pageContext.selectedText ? `Selected Highlight: ${pageContext.selectedText}\n` : ''}Full Content Snapshot: ${pageContext.bodyText}\n\n[USER QUERY]:\n${userText}`;
  }

  try {
    const response = await fetch(`${BACKEND_URL}/api/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Arix-Extension': ARIX_EXTENSION_PROOF
      },
      body: JSON.stringify({
        messages: [{ role: 'user', content: compiledPrompt }],
        modelId: selectedModel,
        researchContext: "",
        userProfile: {}
      })
    });

    if (!response.ok) {
      let errMsg = `Request failed (${response.status}).`;
      try {
        const errData = await response.json();
        if (errData?.error) errMsg = String(errData.error);
      } catch (_) {}
      statusEl.innerText = errMsg;
      btn.disabled = false;
      btn.innerText = "Analyze Web Page";
      return;
    }

    if (!response.ok || !response.body) {
      throw new Error(`Backend HTTP ${response.status}`);
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let fullText = "";
    let sseBuffer = "";
    let hitUiError = false;

    const processLine = (rawLine) => {
      const line = rawLine.trim();
      if (!line.startsWith('data: ')) return;
      const payloadStr = line.slice(6).trim();
      if (!payloadStr || payloadStr === '[DONE]') return;
      try {
        const data = JSON.parse(payloadStr);
        if (data.ui_error) {
          fullText = `[Quota Exceeded]: ${data.ui_error}`;
          hitUiError = true;
          return;
        }
        const chunkText = data.choices?.[0]?.delta?.content || data.candidates?.[0]?.content?.parts?.[0]?.text || "";
        fullText += chunkText;
      } catch (_) {}
    };

    while (!hitUiError) {
      const { done, value } = await reader.read();
      if (value) {
        sseBuffer += decoder.decode(value, { stream: true });
        const lines = sseBuffer.split('\n');
        sseBuffer = lines.pop() || "";
        for (const rawLine of lines) {
          processLine(rawLine);
          if (hitUiError) break;
        }
      }
      if (done) {
        if (sseBuffer.trim() && !hitUiError) processLine(sseBuffer);
        break;
      }
    }

    chrome.runtime.sendMessage({
      action: "EXECUTE_OVERLAY_QUERY",
      payload: {
        modelId: selectedModel,
        responseText: fullText || "Analysis complete."
      }
    }, (resp) => {
      if (chrome.runtime.lastError || (resp && resp.ok === false)) {
        statusEl.innerText = `Overlay error: ${chrome.runtime.lastError?.message || resp?.error || 'Injection failed'}`;
        btn.disabled = false;
        btn.innerText = "Analyze Web Page";
        return;
      }
      statusEl.innerText = "Canvas Injected into Tab!";
      window.close();
    });

  } catch (err) {
    statusEl.innerText = "Network Error communicating with ArixAI backend.";
    btn.disabled = false;
    btn.innerText = "Analyze Web Page";
  }
}

function escapeHtml(text) {
  return String(text ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[m]));
}
