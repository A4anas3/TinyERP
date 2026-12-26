/**
 * Generates an idempotency key for payment, refund, government fee, or call attempts.
 * Reuse the same key for retries of the same logical action; generate fresh for new actions.
 */
export function generateRequestKey(prefix?: string): string {
  const raw =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
  return prefix ? `${prefix}-${raw}` : raw;
}
