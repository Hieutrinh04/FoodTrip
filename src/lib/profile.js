import { VN_PHONE } from './bookingStay.js'

// A traveller's own details live in the Supabase Auth account (user_metadata),
// which only they can change. They prefill bookings and tour reservations;
// nothing here is shown to other people.

export const NAME_MAX = 60
import { PASSWORD_MIN, passwordProblem } from './passwordPolicy.js'

export { PASSWORD_MIN }
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

const clean = (value) => String(value ?? '').replace(/\s+/g, ' ').trim()
export const plainPhone = (value) => String(value ?? '').replace(/[\s.-]/g, '')

/** What the account knows: a sign-up name, or the one a Google/Facebook profile gave. */
export function profileOf(user) {
  const meta = user?.user_metadata ?? {}
  return { name: clean(meta.full_name ?? meta.name ?? ''), phone: plainPhone(meta.phone ?? '') }
}

/** The field that is wrong, or null. A phone number is optional but must be a Vietnamese mobile. */
export function profileError({ name, phone }) {
  const n = clean(name)
  if (n.length < 2 || n.length > NAME_MAX) return 'name'
  if (phone && !VN_PHONE.test(plainPhone(phone))) return 'phone'
  return null
}

/** The metadata to save: trimmed, with an empty phone removed rather than stored blank. */
export function profileUpdate({ name, phone }) {
  return { full_name: clean(name), phone: phone ? plainPhone(phone) : null }
}

export function emailError(email, current) {
  const e = String(email ?? '').trim().toLowerCase()
  if (!EMAIL.test(e)) return 'email'
  if (e === String(current ?? '').toLowerCase()) return 'same-email'
  return null
}

export function passwordError(password, confirm) {
  if (passwordProblem(password)) return 'password'
  if (password !== confirm) return 'confirm'
  return null
}

/** Zalo accounts carry a placeholder address on this domain (see supabase/functions/_shared/zaloAuth.js). */
export const isZaloAccount = (user) => typeof user?.email === 'string' && user.email.toLowerCase().endsWith('@zalo.foodtrip.invalid')
/** The address to show or prefill: none for Zalo accounts. */
export const contactEmail = (user) => (isZaloAccount(user) ? '' : user?.email ?? '')

/** An account made with Google, Facebook or Zalo has no FoodTrip password to change. */
export const hasPassword = (user) => !isZaloAccount(user) && ((user?.identities ?? [{ provider: 'email' }]).some((i) => i.provider === 'email') || user?.app_metadata?.provider === 'email')
