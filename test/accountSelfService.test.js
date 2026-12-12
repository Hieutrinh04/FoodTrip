import { test } from 'node:test'
import assert from 'node:assert/strict'
import { deleteAccount } from '../supabase/functions/_shared/accountDeletion.js'
import { avatarFileError, avatarOf, ownAvatarPath } from '../src/lib/avatar.js'

const USER = { id: 'u-1', email: 'an@example.test' }

function fakes({ user = USER, blockers = [], prepareError = null, deleteError = null, files = {} } = {}) {
  const calls = []
  const storage = {
    from: (bucket) => ({
      list: async (prefix) => ({ data: files[`${bucket}/${prefix}`] ?? [], error: null }),
      remove: async (paths) => { calls.push(['remove', bucket, paths]); return { error: null } },
    }),
  }
  const admin = {
    auth: {
      getUser: async (token) => (token === 'good' && user ? { data: { user }, error: null } : { data: { user: null }, error: { message: 'bad jwt' } }),
      admin: { deleteUser: async (id) => { calls.push(['deleteUser', id]); return { error: deleteError } } },
    },
    rpc: async (name, args) => { calls.push([name, args]); return { error: prepareError } },
    storage,
  }
  const asCaller = () => ({ rpc: async (name) => { calls.push(['caller', name]); return { data: blockers, error: null } } })
  return { admin, asCaller, calls }
}

test('deleting needs a valid session and the account email typed back', async () => {
  const f = fakes()
  assert.equal((await deleteAccount({ token: 'bad', confirmEmail: USER.email, ...f })).status, 401)
  assert.equal((await deleteAccount({ token: 'good', confirmEmail: 'other@example.test', ...f })).status, 400)
  assert.deepEqual(f.calls, [], 'nothing is touched before both checks pass')
})

test('an account with records to settle is refused with the reasons, and nothing is deleted', async () => {
  const f = fakes({ blockers: ['booking-record', 'stay-partner'] })
  const result = await deleteAccount({ token: 'good', confirmEmail: ' AN@example.test ', ...f })
  assert.equal(result.status, 409)
  assert.deepEqual(result.body.blockers, ['booking-record', 'stay-partner'])
  assert.equal(f.calls.some(([name]) => name === 'deleteUser' || name === 'prepare_account_deletion'), false)
})

test('a race caught by the server-side re-check stops the deletion', async () => {
  const f = fakes({ prepareError: { message: 'account-has-records' } })
  const result = await deleteAccount({ token: 'good', confirmEmail: USER.email, ...f })
  assert.equal(result.status, 409)
  assert.equal(f.calls.some(([name]) => name === 'deleteUser'), false)
})

test('a clean account: re-checked, own photos removed (nested folders too), then the user deleted', async () => {
  const f = fakes({ files: {
    'avatars/u-1': [{ id: 'a', name: 'avatar-1.webp' }],
    'community-photos/u-1': [{ id: null, name: 'post-9' }],
    'community-photos/u-1/post-9': [{ id: 'p', name: 'x.jpg' }],
  } })
  const result = await deleteAccount({ token: 'good', confirmEmail: USER.email, ...f })
  assert.equal(result.status, 200)
  assert.deepEqual(f.calls, [
    ['caller', 'account_deletion_blockers'],
    ['prepare_account_deletion', { p_user: 'u-1' }],
    ['remove', 'avatars', ['u-1/avatar-1.webp']],
    ['remove', 'community-photos', ['u-1/post-9/x.jpg']],
    ['deleteUser', 'u-1'],
  ])
})

test('avatars: own uploads are recognised, provider pictures shown, only https', () => {
  const url = 'https://p.supabase.co/storage/v1/object/public/avatars/u-1/avatar-9.webp'
  assert.equal(ownAvatarPath(url, 'u-1'), 'u-1/avatar-9.webp')
  assert.equal(ownAvatarPath(url, 'u-2'), null, 'never someone else\'s file')
  assert.equal(ownAvatarPath('https://lh3.googleusercontent.com/a/x', 'u-1'), null)
  assert.equal(avatarOf({ user_metadata: { avatar_url: url } }), url)
  assert.equal(avatarOf({ user_metadata: { picture: 'https://lh3.googleusercontent.com/a/x' } }), 'https://lh3.googleusercontent.com/a/x')
  assert.equal(avatarOf({ user_metadata: { avatar_url: 'javascript:alert(1)' } }), null)
  assert.equal(avatarFileError({ type: 'image/gif', size: 10 }), 'avatar-type')
  assert.equal(avatarFileError({ type: 'image/png', size: 11 * 1024 * 1024 }), 'avatar-size')
  assert.equal(avatarFileError({ type: 'image/webp', size: 2000 }), null)
})
