// What a FoodTrip password must be, and how strong it looks. The same rules are
// set on the Supabase Auth server (supabase/config.toml: minimum length 8,
// letters and digits), so the browser check only explains them early.

export const PASSWORD_MIN = 8

// The passwords leaked most often, plus the obvious local ones.
const COMMON = new Set([
  '12345678', '123456789', '1234567890', 'password', 'password1', 'password123', 'qwerty123', 'qwertyuiop',
  '11111111', '00000000', 'abc12345', 'abcd1234', 'iloveyou', 'admin123', 'welcome1', 'matkhau', 'matkhau123',
  'foodtrip', 'foodtrip1', 'foodtrip123', 'vietnam1', 'vietnam123', 'anhyeuem', 'anhyeuem1', 'hanoi123', 'saigon123',
])

/** Each rule and whether the password meets it, in the order they are shown. */
export function passwordChecks(password, { email = '' } = {}) {
  const p = String(password ?? '')
  const lower = p.toLowerCase()
  const local = String(email).toLowerCase().split('@')[0]
  return [
    { id: 'length', ok: p.length >= PASSWORD_MIN },
    { id: 'letter', ok: /\p{L}/u.test(p) },
    { id: 'digit', ok: /\d/.test(p) },
    { id: 'common', ok: p.length > 0 && !COMMON.has(lower) && !/^(.)\1+$/.test(p) },
    { id: 'email', ok: p.length > 0 && !(local.length >= 3 && lower.includes(local)) },
  ]
}

/** The first rule the password breaks, or null when it is acceptable. */
export function passwordProblem(password, context) {
  return passwordChecks(password, context).find((c) => !c.ok)?.id ?? null
}

/** 0 (empty or unacceptable) … 4 (strong): length, character variety, and not common. */
export function passwordStrength(password, context) {
  const p = String(password ?? '')
  if (!p || passwordProblem(p, context)) return p.length >= 4 ? 1 : 0
  let score = 1
  if (p.length >= 12) score += 1
  if (/[a-z]/.test(p) && /[A-Z]/.test(p)) score += 1
  if (/[^\p{L}\d]/u.test(p)) score += 1
  if (p.length >= 16) score += 1
  return Math.min(4, score)
}
