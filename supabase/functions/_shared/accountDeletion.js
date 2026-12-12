// Deleting one's own account, in steps a test can drive with fake clients.
// `admin` is a service-role client; `asCaller(token)` makes a client that
// acts as the signed-in person. Plain JS, shared by Deno and Node tests.

const FOLDERS = ['avatars', 'community-photos']

/** Removes every file under <bucket>/<user id>/ (the person's own photos). */
async function removeOwnFiles(storage, userId) {
  for (const bucket of FOLDERS) {
    // Community photos sit one folder deeper (<user>/<post>/<file>).
    const stack = [userId]
    while (stack.length) {
      const prefix = stack.pop()
      const { data, error } = await storage.from(bucket).list(prefix, { limit: 1000 })
      if (error || !data?.length) continue
      const files = data.filter((item) => item.id).map((item) => `${prefix}/${item.name}`)
      for (const folder of data.filter((item) => !item.id)) stack.push(`${prefix}/${folder.name}`)
      if (files.length) await storage.from(bucket).remove(files)
    }
  }
}

/**
 * @returns {{ status: number, body: object }}
 * 401 no valid session · 400 the typed email does not match · 409 records to
 * settle first (body.blockers) · 500 a step failed · 200 deleted.
 */
export async function deleteAccount({ token, confirmEmail, admin, asCaller }) {
  const { data, error } = await admin.auth.getUser(token)
  const user = data?.user
  if (error || !user) return { status: 401, body: { error: 'auth-required' } }
  if (String(confirmEmail ?? '').trim().toLowerCase() !== String(user.email ?? '').toLowerCase()) {
    return { status: 400, body: { error: 'confirm-mismatch' } }
  }
  const caller = asCaller(token)
  const check = await caller.rpc('account_deletion_blockers')
  if (check.error) return { status: 500, body: { error: 'check-failed' } }
  if (check.data?.length) return { status: 409, body: { error: 'account-has-records', blockers: check.data } }

  const prepared = await admin.rpc('prepare_account_deletion', { p_user: user.id })
  if (prepared.error) {
    return /account-has-records/.test(prepared.error.message ?? '')
      ? { status: 409, body: { error: 'account-has-records', blockers: [] } }
      : { status: 500, body: { error: 'prepare-failed' } }
  }
  // Files first: once the user is gone nothing ties these folders to anyone.
  try { await removeOwnFiles(admin.storage, user.id) } catch { /* the account is still deleted; files are public photos */ }
  const removed = await admin.auth.admin.deleteUser(user.id)
  if (removed.error) return { status: 500, body: { error: 'delete-failed' } }
  return { status: 200, body: { deleted: true } }
}
