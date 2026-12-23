// Whether the site moves. The visitor's own choice wins; "auto" follows the
// device (the operating system's "reduce motion" / Windows "Animation
// effects"). The answer is written to <html data-motion="on|off">, which the
// CSS motion rules and the framer-motion config both read.

export const MOTION_KEY = 'ft-motion'
export const MOTION_CHOICES = ['auto', 'on', 'off']

/** 'on' | 'off' from a choice and whether the device asks for less motion. */
export function effectiveMotion(choice, deviceReduces) {
  if (choice === 'on' || choice === 'off') return choice
  return deviceReduces ? 'off' : 'on'
}

/** The next choice when the button is pressed: auto → on → off → auto. */
export function nextMotionChoice(choice) {
  const i = MOTION_CHOICES.indexOf(choice)
  return MOTION_CHOICES[(i + 1) % MOTION_CHOICES.length]
}

export function readMotionChoice(storage = globalThis.localStorage) {
  try {
    const v = storage?.getItem(MOTION_KEY)
    return MOTION_CHOICES.includes(v) ? v : 'auto'
  } catch { return 'auto' }
}

export function saveMotionChoice(choice, storage = globalThis.localStorage) {
  try {
    if (choice === 'auto') storage?.removeItem(MOTION_KEY)
    else storage?.setItem(MOTION_KEY, choice)
  } catch { /* Storage is optional: the choice lasts for this visit. */ }
}

export function deviceReducesMotion() {
  try { return Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) } catch { return false }
}

// Unknown capabilities keep the full experience. This only affects decorations.
export function lightEffects(device = globalThis.navigator) {
  const limited = n => n > 0 && n <= 4
  return limited(device?.hardwareConcurrency) || limited(device?.deviceMemory) || device?.connection?.saveData === true
}

/** Sets <html data-motion> before the first paint, so nothing flashes or jumps. */
export function applyMotionAttribute(choice = readMotionChoice(), reduces = deviceReducesMotion()) {
  const value = effectiveMotion(choice, reduces)
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.motion = value
    document.documentElement.dataset.effects = lightEffects() ? 'light' : 'full'
  }
  return value
}
