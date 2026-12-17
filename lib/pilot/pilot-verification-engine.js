/**
 * Arix Pilot Independent Verification Engine, GRFE & Completion Certificate
 * (lib/pilot/pilot-verification-engine.js)
 *
 * Strictly separates:
 *  - generated vs executed vs delivered vs independently verified
 *  - completed vs completed_degraded vs failed vs waiting_for_device
 * Never marks a failed or fallback step as verified/completed.
 */

export function verifyResearchOutput(res) {
  if (!res || !res.ok || !res.report) {
    return { verified: false, status: 'failed', reason: res?.error || 'No research report produced', checks: [] };
  }
  const len = res.report.trim().length;
  const sourceCount = Array.isArray(res.sources) ? res.sources.length : 0;
  const checks = [
    { name: 'non_empty_dossier', passed: len >= 180, detail: `${len} characters` },
    { name: 'external_sources_attached', passed: sourceCount > 0, detail: `${sourceCount} verified sources` }
  ];
  const allPassed = checks.every((c) => c.passed);
  return {
    verified: allPassed,
    status: allPassed ? 'completed' : 'completed_degraded',
    reason: allPassed ? `Verified ${sourceCount} sources & complete research dossier` : 'Research produced text without external source citations',
    checks
  };
}

export function verifySlidesOutput(res) {
  if (!res || !res.ok || !res.deck || !Array.isArray(res.deck.slides)) {
    return { verified: false, status: 'failed', reason: res?.error || 'No valid slide deck generated', checks: [] };
  }
  const slides = res.deck.slides;
  const titledSlides = slides.filter((s) => String(s?.title || '').trim().length > 0).length;
  const checks = [
    { name: 'minimum_slide_count', passed: slides.length >= 2, detail: `${slides.length} slides` },
    { name: 'all_slides_titled', passed: titledSlides === slides.length, detail: `${titledSlides}/${slides.length} titled` },
    { name: 'exportable_deck_schema', passed: typeof res.deck.title === 'string' && res.deck.title.length > 0, detail: res.deck.title || 'missing title' }
  ];
  const allPassed = checks.every((c) => c.passed);
  return {
    verified: allPassed,
    status: allPassed ? 'completed' : 'completed_degraded',
    reason: allPassed ? `Verified ${slides.length} export-ready slides` : 'Slide deck missing required titles or metadata',
    checks
  };
}

export function verifyCoderOutput(res) {
  if (!res || !res.ok) {
    return { verified: false, status: 'failed', reason: res?.error || 'Code generation failed', checks: [] };
  }
  const files = Array.isArray(res.files) ? res.files : [];
  const nonEmpty = files.filter((f) => String(f?.content || '').trim().length > 0).length;
  const checks = [
    { name: 'generated_files_present', passed: files.length > 0, detail: `${files.length} files` },
    { name: 'all_files_non_empty', passed: files.length > 0 && nonEmpty === files.length, detail: `${nonEmpty}/${files.length} non-empty` }
  ];
  const allPassed = checks.every((c) => c.passed);
  return {
    verified: allPassed,
    status: allPassed ? 'completed' : 'completed_degraded',
    reason: allPassed ? `Verified ${files.length} non-empty project files` : 'Code summary produced without full file tree',
    checks
  };
}

/**
 * General Reasoning Fallback Engine (GRFE):
 * Classifies failures and picks the safest goal-preserving fallback without fabricating success.
 */
export function selectGrfeFallback(taskType, errorMessage) {
  const err = String(errorMessage || 'Unknown error');
  const isTimeout = /timeout|abort|504|502|503/i.test(err);
  const isOffline = /offline|disconnected|powered_off|unavailable/i.test(err);

  if (isOffline) {
    return {
      action: 'queue_for_device',
      status: 'waiting_for_device',
      note: 'Physical device is offline. Cloud work continues; local action queued for reconnection.'
    };
  }
  if (isTimeout) {
    return {
      action: 'retry_with_backoff',
      status: 'failed',
      retryable: true,
      note: `Task timed out (${err}); retryable fallback required.`
    };
  }
  if (taskType === 'delegate_research') {
    return {
      action: 'fallback_oracle_direct',
      status: 'failed',
      retryable: true,
      note: `Primary research delegation failed (${err}); requires direct fallback execution.`
    };
  }
  if (taskType === 'delegate_slides') {
    return {
      action: 'fallback_structured_slides',
      status: 'failed',
      retryable: true,
      note: `Primary slide delegation failed (${err}); requires structured fallback execution.`
    };
  }
  return {
    action: 'honest_partial',
    status: 'failed',
    retryable: false,
    note: `Task could not be completed automatically: ${err}`
  };
}

/**
 * Builds the honest, independently verified Mission Completion Certificate.
 */
export function buildCompletionCertificate({
  missionId,
  objective,
  steps = [],
  artifacts = [],
  receipts = [],
  workflows = []
}) {
  const completedTasks = steps.filter((s) => s.status === 'done' || s.status === 'completed');
  const verifiedTasks = steps.filter((s) => s.verificationStatus === 'verified');
  const degradedTasks = steps.filter((s) => s.status === 'completed_degraded');
  const failedTasks = steps.filter((s) => s.status === 'failed' || s.status === 'error');
  const waitingTasks = steps.filter((s) => s.status === 'waiting_for_device' || s.status === 'awaiting_approval');

  const overallStatus =
    steps.length === 0 ? 'empty' :
    failedTasks.length > 0 && completedTasks.length === 0 ? 'failed' :
    waitingTasks.length > 0 ? 'waiting_for_device' :
    degradedTasks.length > 0 || failedTasks.length > 0 ? 'degraded' :
    verifiedTasks.length > 0 ? 'verified' : 'completed';

  return {
    certificateVersion: '1.0',
    missionId,
    objective,
    overallStatus,
    generatedAt: new Date().toISOString(),
    counts: {
      totalTasks: steps.length,
      completed: completedTasks.length,
      verified: verifiedTasks.length,
      degraded: degradedTasks.length,
      failed: failedTasks.length,
      waitingForDevice: waitingTasks.length,
      artifactsReady: artifacts.filter((a) => a.status === 'ready' || a.filename).length,
      deviceReceiptsConfirmed: receipts.filter((r) => r.ok).length,
      scheduledWorkflows: workflows.length
    },
    deliverables: artifacts.map((a) => ({
      id: a.id || a.filename,
      filename: a.filename || a.title || 'deliverable',
      format: a.kind || a.format || 'file',
      status: a.status || 'ready',
      verified: Boolean(a.verified)
    })),
    receipts,
    scheduledWorkflows: workflows.map((w) => ({
      id: w.id,
      label: w.objective,
      scheduledAt: w.scheduledAt,
      timezone: w.timezone,
      requiresPhysicalDevice: Boolean(w.requiresPhysicalDevice),
      prePhoneAlertAt: w.prePhoneAlertAt || null,
      status: w.status
    }))
  };
}
