import { NEXUS_DOMAINS, ANDROID_PERMISSION_GROUPS, NEXUS_AUTONOMY_LEVELS, NEXUS_CONNECTORS } from './nexus-registry.js';
import { NexusLiveVoice } from './nexus-live.js';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[char]));
const state = { missions: [], flows: [], tasks: [], policies: [], audit: [], autonomy: {}, report: null, plan: null, user: null };
const API = '/api/nexus';
let liveVoice = null;
let liveConnecting = false;

function toast(message) {
  const node = $('#toast');
  node.textContent = message;
  node.classList.add('show');
  window.clearTimeout(toast.timer);
  toast.timer = window.setTimeout(() => node.classList.remove('show'), 3200);
}

async function request(action, payload = {}) {
  const response = await fetch(API, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...payload })
  });
  let data;
  try { data = await response.json(); } catch { throw new Error(`NEXUS returned an unreadable response (${response.status}).`); }
  if (!response.ok || !data.ok) throw new Error(data.error || `NEXUS request failed (${response.status}).`);
  return data;
}

function updateLiveUi(message, kind = 'info') {
  const status = $('#voice-status');
  if (status) status.textContent = `NEXUS AMBIENT · ${message}`;
  const button = $('#live-voice-btn');
  if (button) {
    button.textContent = liveVoice?.connected ? '■ Stop Live voice' : '◉ Start Live voice';
    button.disabled = liveConnecting;
    button.className = liveVoice?.connected ? 'button primary' : 'button ghost';
  }
  const active = Boolean(liveVoice?.connected);
  if (!active) {
    const camera = $('#live-camera-preview');
    if (camera) camera.classList.add('hidden');
    const cameraButton = $('#live-camera-btn');
    if (cameraButton) cameraButton.textContent = 'Start live camera';
  }
  ['live-text-btn', 'live-image-btn', 'live-camera-btn'].forEach(id => {
    const node = $('#' + id);
    if (node) node.disabled = !active;
  });
  if (status) status.dataset.state = kind;
  const capability = $('#live-capability-status');
  if (capability) setStatus(capability, liveVoice?.connected ? 'Connected' : liveConnecting ? 'Connecting' : 'User initiated', liveVoice?.connected ? 'good' : 'wait');
}

function appendLiveTranscript(role, text) {
  const target = $('#live-transcript');
  if (!target || !text) return;
  const line = document.createElement('p');
  const label = document.createElement('strong');
  label.textContent = role === 'you' ? 'You: ' : 'Arix: ';
  const value = document.createElement('span');
  value.textContent = String(text);
  line.append(label, value);
  target.append(line);
  while (target.children.length > 36) target.firstElementChild.remove();
  target.scrollTop = target.scrollHeight;
}

function announceStatus(message) {
  if ($('#voice-updates-enabled')?.checked === false) return;
  const text = String(message || '').trim();
  if (!text) return;
  if (liveVoice?.speak(text)) return;
  if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = navigator.language || 'en-IN';
    utterance.rate = 1;
    window.speechSynthesis.speak(utterance);
  } catch { /* Speech is an optional foreground browser capability. */ }
}

async function toggleLiveVoice() {
  if (!liveVoice) {
    toast('Sign in and load NEXUS before starting Live voice.');
    return;
  }
  if (liveVoice.connected || liveVoice.connecting) {
    await liveVoice.disconnect();
    updateLiveUi('Live voice disconnected. Microphone and camera are off.');
    return;
  }
  liveConnecting = true;
  updateLiveUi('Connecting to Gemini 3.8 Live…', 'pending');
  try {
    await liveVoice.connect();
    updateLiveUi('Connected. Speak naturally; Arix will respond aloud.');
  } catch (error) {
    toast(error.message);
    updateLiveUi(error.message, 'bad');
  } finally {
    liveConnecting = false;
    updateLiveUi(liveVoice.connected ? 'Connected · microphone active' : 'Not connected. You can type an instruction instead.', liveVoice.connected ? 'good' : 'info');
  }
}

async function shareLiveImage() {
  const file = $('#live-image-input')?.files?.[0];
  if (!file) return;
  try {
    await liveVoice.sendImage(file);
    toast('Image sent to the active Gemini Live session.');
    announceStatus('I received your image and am examining it now.');
  } catch (error) { toast(error.message); }
  finally { $('#live-image-input').value = ''; }
}

async function toggleLiveCamera() {
  const video = $('#live-camera-preview');
  const button = $('#live-camera-btn');
  if (!video || !button || !liveVoice?.connected) return;
  if (liveVoice.cameraStream) {
    liveVoice.stopCamera();
    video.classList.add('hidden');
    button.textContent = 'Start live camera';
    updateLiveUi('Live camera stopped. Microphone session remains active.');
    return;
  }
  try {
    video.classList.remove('hidden');
    await liveVoice.startCamera(video);
    button.textContent = 'Stop live camera';
  } catch (error) {
    video.classList.add('hidden');
    toast(error.message);
  }
}

function initLiveVoice() {
  liveVoice = new NexusLiveVoice({
    onStatus: (message, kind) => updateLiveUi(message, kind),
    onTranscript: appendLiveTranscript,
    onMissionCreated: async mission => {
      await refreshState();
      showSection('missions');
      toast(`Mission saved for approval: ${mission.title || 'NEXUS mission'}`);
    },
    onError: error => {
      toast(error.message || 'Gemini Live reported an error.');
      updateLiveUi(error.message || 'Gemini Live error.', 'bad');
    }
  });
  updateLiveUi('Ready. Tap Start Live voice to grant microphone access.');
}

async function checkSession() {
  const response = await fetch('/api/otp', {
    method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'session' })
  });
  const data = await response.json().catch(() => ({}));
  return data.authenticated ? data : null;
}

function setStatus(element, label, kind = '') {
  if (!element) return;
  element.textContent = label;
  element.className = `status ${kind}`.trim();
}

function showSection(name) {
  $$('[id^="section-"]').forEach(section => section.classList.toggle('hidden', section.id !== `section-${name}`));
  $$('#nav button').forEach(button => button.classList.toggle('active', button.dataset.section === name));
  if (name === 'missions') renderMissions();
  if (name === 'flows') renderFlows();
  if (name === 'domains') renderDomains();
  if (name === 'mindguard') renderMindguard();
  if (name === 'permissions') renderPermissions($('#permission-search')?.value || '');
  if (name === 'connectors') renderConnectors();
  if (name === 'trust') renderTrust();
}

function statusKind(status) {
  if (['completed', 'stored'].includes(status)) return 'good';
  if (['waiting_for_android', 'waiting_for_connector', 'waiting_for_capability', 'partially_completed', 'awaiting_approval'].includes(status)) return 'wait';
  if (['requires_manual_review', 'failed'].includes(status)) return 'bad';
  return '';
}

function renderMission(item) {
  const actions = (item.plan?.actions || []).map(action => `<div class="action-row"><span><strong>${esc(action.description)}</strong><br><span class="subtle">${esc(action.domain)} · ${esc(action.execution)}</span></span><span class="status ${statusKind(action.status)}">${esc((action.status || 'planned').replaceAll('_',' '))}</span></div>`).join('');
  const approval = item.status === 'awaiting_approval' ? `<button class="button primary small" data-approve="${esc(item.id)}">Approve reviewed plan</button>` : '';
  return `<article class="mission"><div class="item-top"><div><div class="item-title">${esc(item.title || 'NEXUS mission')}</div><div class="item-desc">Created ${esc(new Date(item.createdAt || Date.now()).toLocaleString())}</div></div><span class="status ${statusKind(item.status)}">${esc((item.status || 'unknown').replaceAll('_',' '))}</span></div><div class="item-desc">${esc(item.plan?.summary || '')}</div><div class="action-list">${actions || '<div class="subtle">No actions in this mission.</div>'}</div><div class="action-line"><span>${(item.plan?.actions || []).length} proposed action(s) · ${esc(item.plan?.timezone || 'timezone not supplied')}</span><div class="toolbar">${approval}<button class="button ghost small" data-delete-mission="${esc(item.id)}">Delete</button></div></div></article>`;
}

function renderMissions() {
  const all = state.missions.slice().reverse();
  const html = all.map(renderMission).join('') || '<div class="empty">No missions yet. Use the NEXUS instruction box to build your first plan.</div>';
  $('#all-missions').innerHTML = html;
  $('#recent-missions').innerHTML = all.slice(0, 3).map(renderMission).join('') || '<div class="empty">No missions yet. Tell Arix what you want to happen.</div>';
  $$('[data-approve]').forEach(button => button.addEventListener('click', () => approveMission(button.dataset.approve)));
  $$('[data-delete-mission]').forEach(button => button.addEventListener('click', () => deleteMission(button.dataset.deleteMission)));
}

async function approveMission(id) {
  if (!window.confirm('Approve this mission plan? Local task records may be created. Device and external actions will remain pending until the required connection exists.')) return;
  try { const data = await request('approve_mission', { missionId: id }); await refreshState(); const actions = data.mission?.plan?.actions || []; const completed = actions.filter(item => item.status === 'completed' || item.status === 'stored').length; const waiting = actions.filter(item => String(item.status || '').startsWith('waiting_for_') || item.status === 'requires_manual_review').length; toast('Mission approved. Review each action status for what actually ran.'); announceStatus(`Mission approved. ${completed} local action or record step completed or stored. ${waiting} action${waiting === 1 ? '' : 's'} still need a connected device, provider or manual review.`); }
  catch (error) { toast(error.message); }
}

async function deleteMission(id) {
  if (!window.confirm('Delete this mission from your NEXUS records?')) return;
  try { await request('delete_mission', { missionId: id }); await refreshState(); toast('Mission deleted.'); announceStatus('The mission was deleted from your NEXUS account.'); }
  catch (error) { toast(error.message); }
}

function renderFlows() {
  const root = $('#flow-list');
  root.innerHTML = state.flows.slice().reverse().map(flow => `<article class="flow"><div class="item-top"><div><div class="item-title">${esc(flow.name)}</div><div class="item-desc">WHEN ${esc(flow.trigger)}</div></div><span class="status ${flow.runtimeStatus === 'paused' ? '' : 'wait'}">${esc(flow.runtimeStatus || 'stored not running').replaceAll('_',' ')}</span></div><div class="item-desc">IF: ${esc((flow.conditions || []).join('; ') || 'No conditions')}<br>UNLESS: ${esc((flow.exceptions || []).join('; ') || 'No exceptions')}<br>THEN: ${esc((flow.steps || []).join(' → ') || 'No steps')}</div><div class="action-line"><span>Definition only · persistent runner unavailable</span><div class="toolbar"><button class="button ghost small" data-flow-revise="${esc(flow.id)}">Revise with Arix</button>${flow.revisionHistory?.length ? `<button class="button ghost small" data-flow-undo="${esc(flow.id)}">Undo revision</button>` : ''}<button class="button ghost small" data-flow-op="${esc(flow.id)}" data-op="${flow.enabled ? 'pause' : 'resume'}">${flow.enabled ? 'Pause' : 'Enable definition'}</button><button class="button danger small" data-flow-op="${esc(flow.id)}" data-op="delete">Delete</button></div></div></article>`).join('') || '<div class="empty">No flows saved yet.</div>';
  $$('[data-flow-op]').forEach(button => button.addEventListener('click', async () => {
    try { await request('flow_update', { flowId: button.dataset.flowOp, operation: button.dataset.op }); await refreshState(); toast('Flow definition updated.'); announceStatus(button.dataset.op === 'delete' ? 'The flow definition was deleted.' : button.dataset.op === 'pause' ? 'The flow definition was paused. No workflow runner is active.' : 'The flow definition was enabled as a saved definition, but it is not running because no trigger scheduler is connected.'); }
    catch (error) { toast(error.message); }
  }));
  $$('[data-flow-revise]').forEach(button => button.addEventListener('click', async () => {
    const instruction = window.prompt('Describe how Arix should change this flow. Existing conditions and exceptions will be preserved unless you ask to change them.');
    if (!instruction?.trim()) return;
    try { await request('flow_revise', { flowId: button.dataset.flowRevise, instruction: instruction.trim() }); await refreshState(); toast('Flow revised and previous version saved.'); announceStatus('The flow definition was revised. The previous version was kept so it can be restored. The flow is not running until a scheduler is deployed.'); }
    catch (error) { toast(error.message); }
  }));
  $$('[data-flow-undo]').forEach(button => button.addEventListener('click', async () => {
    if (!window.confirm('Undo the most recent revision to this flow?')) return;
    try { await request('flow_undo', { flowId: button.dataset.flowUndo }); await refreshState(); toast('Previous flow revision restored.'); announceStatus('The previous flow definition was restored. It remains a saved definition, not an active scheduled workflow.'); }
    catch (error) { toast(error.message); }
  }));
}

function renderDomains() {
  $('#domain-grid').innerHTML = NEXUS_DOMAINS.map(domain => {
    const current = state.autonomy[domain.id] || 'assistant';
    return `<article class="domain-card"><div class="domain-icon">${esc(domain.icon)}</div><h3>${esc(domain.name)}</h3><p>${esc(domain.summary)}</p><select aria-label="${esc(domain.name)} autonomy" data-autonomy="${esc(domain.id)}">${NEXUS_AUTONOMY_LEVELS.map(level => `<option value="${level.id}" ${level.id === current ? 'selected' : ''}>${esc(level.name)}</option>`).join('')}</select></article>`;
  }).join('');
  $$('[data-autonomy]').forEach(select => select.addEventListener('change', async () => {
    try { await request('autonomy_update', { domain: select.dataset.autonomy, level: select.value }); state.autonomy[select.dataset.autonomy] = select.value; toast('Autonomy policy saved. It does not grant Android or connector permissions.'); announceStatus(`Your ${select.dataset.autonomy} autonomy preference was saved. This setting does not grant device or external service access.`); }
    catch (error) { toast(error.message); }
  }));
}

function renderMindguard() {
  $('#mindguard-list').innerHTML = state.policies.filter(policy => policy.domain === 'wellbeing' || /screen|focus|instagram|social|usage/i.test(policy.name + ' ' + policy.description)).slice().reverse().map(policy => `<div class="task"><div class="item-top"><span class="item-title">${esc(policy.name)}</span><span class="status wait">${esc(policy.enforcementStatus || 'stored not enforced').replaceAll('_',' ')}</span></div><div class="item-desc">${esc(policy.description || JSON.stringify(policy.config || {}))}</div></div>`).join('') || '<div class="empty">No MindGuard policies saved.</div>';
  renderReport();
}

function renderReport() {
  const report = state.report;
  if (!report) { $('#report-content').textContent = 'No report loaded.'; return; }
  $('#report-content').innerHTML = `<div class="grid metrics" style="margin:0;grid-template-columns:repeat(3,minmax(0,1fr))"><div class="metric"><div class="label">Missions saved</div><div class="value">${Number(report.missionsCreated || 0)}</div></div><div class="metric"><div class="label">Tasks completed</div><div class="value">${Number(report.tasksCompleted || 0)}</div></div><div class="metric"><div class="label">Flows enabled</div><div class="value">${Number(report.enabledFlows || 0)}</div></div></div><div class="callout info">Device usage: not available. ${esc(report.deviceUsage?.reason || 'No Android device snapshot was supplied.')}</div><div class="subtle" style="margin-top:8px">Generated ${esc(new Date(report.generatedAt).toLocaleString())} · source: ${esc(report.source || 'NEXUS records')}</div>`;
}

function renderPermissions(search = '') {
  const target = $('#permission-groups');
  const term = String(search || '').toLowerCase().trim();
  let total = 0;
  target.innerHTML = ANDROID_PERMISSION_GROUPS.map((group, index) => {
    const rows = group.items.filter(item => !term || `${item.id} ${item.label} ${item.detail} ${item.access}`.toLowerCase().includes(term));
    if (!rows.length) return '';
    total += rows.length;
    return `<details class="permission-group" ${term || index === 0 ? 'open' : ''}><summary>${esc(group.title)} <span>${rows.length} entries</span></summary><div class="group-intro">${esc(group.intro)}</div>${rows.map(item => `<div class="permission-row"><strong>${esc(item.id)}<br><span class="subtle">${esc(item.label)}</span></strong><p>${esc(item.detail)}</p><span class="access-tag ${String(item.access).includes('restricted') ? 'restrict' : ''}">${esc(item.access.replaceAll('_',' '))}</span></div>`).join('')}</details>`;
  }).join('') || '<div class="empty">No permission entries match that search.</div>';
  $('#permission-count').textContent = `${total} listed entries · requested inventory`;
}

function renderConnectors() {
  $('#connector-grid').innerHTML = NEXUS_CONNECTORS.map(connector => `<article class="connector-card"><div class="item-top"><h3>${esc(connector.name)}</h3><span class="status wait">Not connected</span></div><p>${esc(connector.description)}</p><div class="subtle">Domains: ${esc(connector.domains.join(', '))}</div></article>`).join('');
}

function renderTrust() {
  $('#autonomy-levels').innerHTML = NEXUS_AUTONOMY_LEVELS.map(level => `<article class="task"><div class="item-title">${esc(level.name)}</div><div class="item-desc">${esc(level.note)}</div></article>`).join('');
  $('#audit-list').innerHTML = state.audit.slice().reverse().slice(0, 30).map(entry => `<div class="task"><div class="item-top"><span class="item-title">${esc(entry.type.replaceAll('_',' '))}</span><span class="subtle">${esc(new Date(entry.at).toLocaleString())}</span></div><div class="item-desc">${esc(JSON.stringify(entry.detail || {}))}</div></div>`).join('') || '<div class="empty">No audit events recorded.</div>';
}

function renderTaskList() {
  const target = $('#nexus-task-list');
  if (!target) return;
  const tasks = state.tasks.slice().reverse();
  target.innerHTML = tasks.map(task => `<article class="task"><div class="item-top"><div><div class="item-title">${esc(task.title)}</div><div class="item-desc">${esc(task.type || 'task')} · ${task.dueAt ? `Due ${esc(new Date(task.dueAt).toLocaleString())}` : 'No due time'}</div></div><span class="status ${task.status === 'completed' ? 'good' : task.status === 'open' ? 'wait' : ''}">${esc(task.status)}</span></div>${task.details ? `<div class="item-desc">${esc(task.details)}</div>` : ''}<div class="action-line"><span>Created ${esc(new Date(task.createdAt || Date.now()).toLocaleString())}</span><div class="toolbar">${task.status !== 'completed' ? `<button class="button ghost small" data-task-status="${esc(task.id)}" data-status="completed">Complete</button>` : `<button class="button ghost small" data-task-status="${esc(task.id)}" data-status="open">Reopen</button>`}${task.status !== 'dismissed' ? `<button class="button ghost small" data-task-status="${esc(task.id)}" data-status="dismissed">Dismiss</button>` : ''}</div></div></article>`).join('') || '<div class="empty">No tasks or reminders yet. Tell Arix what you need to remember.</div>';
  $$('[data-task-status]').forEach(button => button.addEventListener('click', async () => {
    try { await request('task_update', { taskId: button.dataset.taskStatus, status: button.dataset.status }); await refreshState(); const spoken = button.dataset.status === 'completed' ? 'Task marked complete.' : button.dataset.status === 'dismissed' ? 'Task dismissed.' : 'Task reopened.'; toast('Task status updated.'); announceStatus(spoken); }
    catch (error) { toast(error.message); }
  }));
}

function renderTasks() {
  $('#metric-missions').textContent = state.missions.length;
  $('#metric-tasks').textContent = state.tasks.filter(task => task.status === 'open').length;
  $('#metric-flows').textContent = state.flows.length;
  $('#metric-policies').textContent = state.policies.length;
  renderMissions();
  renderTaskList();
}

async function refreshState() {
  const data = await request('bootstrap');
  Object.assign(state, data.state || {});
  state.report = data.report || null;
  renderTasks();
  renderFlows();
  renderDomains();
  renderMindguard();
  renderTrust();
  setStatus($('#cloud-status'), 'Connected', 'good');
}

async function compile() {
  const input = $('#intent-input');
  const instruction = input.value.trim();
  if (!instruction) { toast('Describe the outcome you want NEXUS to manage.'); return; }
  const button = $('#compile-btn');
  button.disabled = true; button.textContent = 'Building plan…';
  try {
    const data = await request('compile', { instruction, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, now: new Date().toISOString() });
    state.plan = data.plan;
    renderPlan(data.plan);
    announceStatus('I prepared a proposed mission plan. Review its actions and approve it before any eligible local action runs. Device and external actions still require their real connections.');
  } catch (error) { toast(error.message); }
  finally { button.disabled = false; button.textContent = '✦ Build my plan'; }
}

function renderPlan(plan) {
  const box = $('#plan-preview');
  box.classList.remove('hidden');
  box.innerHTML = `<div class="panel-head"><div><h2>Proposed mission plan</h2><p>${esc(plan.summary)}</p></div><span class="status wait">Review required</span></div><div class="item-desc"><strong>Objective:</strong> ${esc(plan.objective)}</div><div class="action-list">${plan.actions.map(action => `<div class="action-row"><span><strong>${esc(action.description)}</strong><br><span class="subtle">${esc(action.domain)} · ${esc(action.type)} · ${esc(action.execution.replaceAll('_',' '))}</span></span><span class="status wait">Approval</span></div>`).join('') || '<div class="empty">The compiler did not identify a concrete action. Refine the instruction.</div>'}</div>${plan.policies.length ? `<h3 style="font-size:12px;margin:15px 0 7px">Proposed policies</h3>${plan.policies.map(policy => `<div class="action-row"><strong>${esc(policy.name)}</strong><span class="subtle">${esc(policy.domain)}</span></div>`).join('')}` : ''}${plan.flows.length ? `<h3 style="font-size:12px;margin:15px 0 7px">Proposed flows</h3>${plan.flows.map(flow => `<div class="action-row"><strong>${esc(flow.name)}</strong><span class="subtle">${esc(flow.trigger)}</span></div>`).join('')}` : ''}<div class="callout info">${esc(plan.executionNotice)}</div><div class="toolbar" style="margin-top:14px"><button class="button primary" id="save-mission-btn" ${plan.actions.length ? '' : 'disabled'}>Save mission for approval</button><button class="button ghost" id="discard-plan-btn">Discard plan</button></div>`;
  $('#save-mission-btn')?.addEventListener('click', savePlan);
  $('#discard-plan-btn')?.addEventListener('click', () => { state.plan = null; box.classList.add('hidden'); box.innerHTML = ''; });
}

async function savePlan() {
  try {
    await request('save_mission', { plan: state.plan });
    state.plan = null;
    $('#plan-preview').classList.add('hidden');
    $('#plan-preview').innerHTML = '';
    await refreshState();
    toast('Mission saved. Approve it from Mission Control after reviewing the actions.');
    announceStatus('Your mission was saved. Please review it in Mission Control and approve it before any eligible local actions run. Device and external actions are still waiting for their real connections.');
    showSection('missions');
  } catch (error) { toast(error.message); }
}

async function saveFlow() {
  const flow = {
    name: $('#flow-name').value.trim(),
    trigger: $('#flow-trigger').value.trim(),
    conditions: $('#flow-conditions').value.split('\n').map(x => x.trim()).filter(Boolean),
    exceptions: $('#flow-exceptions').value.split('\n').map(x => x.trim()).filter(Boolean),
    steps: $('#flow-steps').value.split('\n').map(x => x.trim()).filter(Boolean)
  };
  if (!flow.name || !flow.trigger || !flow.steps.length) { toast('Add a name, trigger and at least one step.'); return; }
  try {
    await request('flow_save', { flow });
    ['flow-name','flow-trigger','flow-conditions','flow-exceptions','flow-steps'].forEach(id => $('#' + id).value = '');
    await refreshState();
    toast('Flow definition saved. Its trigger runner is not yet connected.');
    announceStatus('Your Flow definition was saved, but its scheduled trigger runner is not connected yet. It is not running.');
  } catch (error) { toast(error.message); }
}

async function saveMindguard() {
  const app = $('#mg-app').value.trim();
  const limit = Number($('#mg-limit').value);
  if (!app || !Number.isInteger(limit) || limit < 1 || limit > 1440) { toast('Enter an app/category and a valid daily limit.'); return; }
  const policy = {
    name: `${app} daily goal`, domain: 'wellbeing',
    description: `Daily goal ${limit} minutes for ${app}. Focus window: ${$('#mg-focus').value.trim() || 'not set'}. Exceptions: ${$('#mg-exception').value.trim() || 'not set'}.`,
    config: { app, dailyLimitMinutes: limit, focusWindow: $('#mg-focus').value.trim(), exceptions: $('#mg-exception').value.trim(), enforcement: 'android_companion_required' }
  };
  try { await request('policy_save', { policy }); await refreshState(); toast('MindGuard policy saved. It is not enforced by the website.'); announceStatus('Your MindGuard policy was saved. The website does not measure device usage or enforce app blocking.'); }
  catch (error) { toast(error.message); }
}

async function refreshReport() {
  try { const data = await request('report'); state.report = data.report; renderReport(); toast('Report refreshed from NEXUS records.'); announceStatus(`Your NEXUS report is ready. It includes ${data.report?.missionsCreated || 0} missions and ${data.report?.tasksCreated || 0} recorded tasks. It does not contain device usage statistics.`); }
  catch (error) { toast(error.message); }
}

async function purge() {
  if (!window.confirm('Permanently delete all NEXUS missions, flows, tasks, policies, reports and audit records for your account? This cannot be undone.')) return;
  if (!window.confirm('Confirm deletion of all NEXUS data?')) return;
  try { await request('purge'); Object.assign(state, { missions: [], flows: [], tasks: [], policies: [], audit: [], autonomy: {}, report: null }); renderTasks(); renderFlows(); renderMindguard(); renderTrust(); toast('NEXUS data deleted.'); announceStatus('Your NEXUS records were deleted from this account.'); }
  catch (error) { toast(error.message); }
}


function bindUI() {
  $$('#nav button').forEach(button => button.addEventListener('click', () => showSection(button.dataset.section)));
  $$('[data-go]').forEach(button => button.addEventListener('click', () => showSection(button.dataset.go)));
  $$('[data-prompt]').forEach(button => button.addEventListener('click', () => { $('#intent-input').value = button.dataset.prompt; $('#intent-input').focus(); }));
  $('#compile-btn').addEventListener('click', compile);
  $('#live-voice-btn').addEventListener('click', toggleLiveVoice);
  $('#live-text-btn').addEventListener('click', () => { const message = $('#intent-input').value.trim(); if (!message) { toast('Type a message first.'); return; } try { liveVoice.sendText(message); appendLiveTranscript('you', message); $('#intent-input').value = ''; } catch (error) { toast(error.message); } });
  $('#live-image-btn').addEventListener('click', () => $('#live-image-input').click());
  $('#live-image-input').addEventListener('change', shareLiveImage);
  $('#live-camera-btn').addEventListener('click', toggleLiveCamera);
  $('#intent-input').addEventListener('keydown', event => { if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') compile(); });
  $('#save-flow-btn').addEventListener('click', saveFlow);
  $('#save-mindguard').addEventListener('click', saveMindguard);
  $('#refresh-report').addEventListener('click', refreshReport);
  $('#purge-nexus').addEventListener('click', purge);
  $('#permission-search').addEventListener('input', event => renderPermissions(event.target.value));
}

async function init() {
  bindUI();
  const session = await checkSession().catch(() => null);
  if (!session) {
    $('#app-shell').classList.add('hidden');
    $('#login-required').classList.remove('hidden');
    $('#account-label').textContent = 'Sign in required';
    return;
  }
  state.user = session.user || { username: session.username, arixName: session.arixName };
  $('#account-label').textContent = `Signed in · ${state.user.username || state.user.arixName || 'ArixAI account'}`;
  initLiveVoice();
  const native = globalThis.ArixNative;
  if (native && typeof native.getCapabilities === 'function') {
    try {
      const capabilities = await native.getCapabilities();
      if (capabilities?.connected === true) {
        $('#device-label').textContent = 'Android companion connected';
        $('#device-dot').classList.remove('warn'); $('#device-dot').classList.add('ok');
      }
    } catch { /* Keep unavailable state when bridge verification fails. */ }
  }
  try { await refreshState(); }
  catch (error) {
    setStatus($('#cloud-status'), 'Unavailable', 'bad');
    toast(error.message);
  }
}

init();
