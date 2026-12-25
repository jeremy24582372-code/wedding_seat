/**
 * @typedef {'prepare' | 'execute' | 'reverse' | 'cancel'} OnboardingIntentKind
 *
 * @typedef {Object} OnboardingIntent
 * @property {number} runId
 * @property {number} commandId
 * @property {string} stepId
 * @property {OnboardingIntentKind} kind
 * @property {string=} targetStepId
 *
 * @typedef {'ready' | 'success' | 'error' | 'cancelled'} OnboardingResultStatus
 *
 * @typedef {Object} OnboardingResult
 * @property {number} runId
 * @property {number | string} commandId
 * @property {string} stepId
 * @property {OnboardingIntentKind} kind
 * @property {OnboardingResultStatus} status
 * @property {string=} error
 * @property {'coach' | 'target'=} source
 */

/**
 * @param {number} runId
 * @param {number} commandId
 * @param {string} stepId
 * @param {OnboardingIntentKind} kind
 * @param {string=} targetStepId
 * @returns {OnboardingIntent}
 */
/** Set once the tour has been finished or closed. */
export const ONBOARDING_STORAGE_KEY = 'wedding-seat-onboarding-done';

export function createOnboardingIntent(runId, commandId, stepId, kind, targetStepId) {
  return {
    runId,
    commandId,
    stepId,
    kind,
    ...(targetStepId ? { targetStepId } : {}),
  };
}

/**
 * @param {OnboardingIntent} intent
 * @param {OnboardingResultStatus} status
 * @param {{ error?: string, source?: 'coach' | 'target' }} options
 * @returns {OnboardingResult}
 */
export function createOnboardingResult(intent, status, options = {}) {
  return {
    runId: intent.runId,
    commandId: intent.commandId,
    stepId: intent.stepId,
    kind: intent.kind,
    status,
    ...(options.error ? { error: options.error } : {}),
    ...(options.source ? { source: options.source } : {}),
  };
}

/**
 * Claims an intent exactly once for a component instance.
 *
 * @param {OnboardingIntent | null | undefined} intent
 * @param {Set<string>} handledCommandIds
 * @returns {boolean}
 */
export function claimOnboardingIntent(intent, handledCommandIds) {
  if (!intent) return false;
  const commandKey = `${intent.runId}:${intent.commandId}`;
  if (handledCommandIds.has(commandKey)) return false;
  handledCommandIds.add(commandKey);

  if (handledCommandIds.size > 80) {
    const oldestCommandKey = handledCommandIds.values().next().value;
    handledCommandIds.delete(oldestCommandKey);
  }

  return true;
}

/**
 * Builds a result for a user activating the highlighted control directly.
 *
 * @param {number} runId
 * @param {string} stepId
 * @param {OnboardingResultStatus} status
 * @param {string=} error
 * @returns {OnboardingResult}
 */
export function createTargetOnboardingResult(runId, stepId, status, error) {
  return {
    runId,
    commandId: `target:${stepId}:${Date.now()}`,
    stepId,
    kind: 'execute',
    status,
    ...(error ? { error } : {}),
    source: 'target',
  };
}
