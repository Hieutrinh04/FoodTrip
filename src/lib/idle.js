// Signing an unattended admin session out. Pure, so it can be tested: given
// when the visitor last did something, what should happen now?

export const ADMIN_IDLE_MINUTES = 30
export const ADMIN_WARN_MINUTES = 2

/** 'active' | 'warn' (the last minutes before sign-out) | 'expired'. */
export function idleState(now, lastActivity, limitMs = ADMIN_IDLE_MINUTES * 60e3, warnMs = ADMIN_WARN_MINUTES * 60e3) {
  const idle = Math.max(0, now - lastActivity)
  if (idle >= limitMs) return 'expired'
  if (idle >= limitMs - warnMs) return 'warn'
  return 'active'
}
