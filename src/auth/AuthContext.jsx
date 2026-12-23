/* oxlint-disable react/only-export-components -- provider and its hook intentionally share one private context */
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { supabase, hasSupabase, supabaseConfig } from '../lib/supabaseClient.js'
import { enabledProviders, registerWithEmail, resendConfirmation, signInWithProvider } from '../lib/authEmail.js'
import { AVATAR_BUCKET, avatarOf, ownAvatarPath, squareAvatar } from '../lib/avatar.js'
import { useToast } from '../components/ui/Toast.jsx'
import { sessionDrafts } from '../lib/sessionDrafts.js'
import { zaloAppId, zaloAuthorizeUrl } from '../lib/zaloLogin.js'

const AuthContext = createContext(null)

function emailContext() {
  let storage
  try { storage = window.localStorage } catch { /* Account email still works without return-page storage. */ }
  return { origin: window.location.origin, returnTo: window.location.pathname + window.location.search, storage }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(hasSupabase)
  const [recovery, setRecovery] = useState(false)
  const [authError, setAuthError] = useState(false)
  // Google / Facebook sign-in is offered only when the project has turned it on.
  const [providers, setProviders] = useState({ google: false, facebook: false, known: false })
  const draftOwner = useRef(null)
  const toast = useToast()
  useEffect(() => {
    if (!hasSupabase) return undefined
    let active = true
    Promise.all([enabledProviders(supabaseConfig.url, supabaseConfig.anonKey), zaloAppId(supabaseConfig)])
      .then(([result, zalo]) => { if (active) setProviders({ ...result, zalo }) })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!hasSupabase) return

    let active = true
    let eventReceived = false
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return
      eventReceived = true
      const nextOwner = session?.user?.id ?? null
      if (event === 'SIGNED_OUT' || (draftOwner.current && draftOwner.current !== nextOwner)) sessionDrafts.clear()
      draftOwner.current = nextOwner
      setUser(session?.user ?? null)
      setLoading(false)
      setAuthError(false)
      if (event === 'PASSWORD_RECOVERY') setRecovery(true)
      if (event === 'SIGNED_OUT') setRecovery(false)
    })
    supabase.auth.getSession().then(({ data, error }) => {
      if (!active || eventReceived) return
      draftOwner.current = data.session?.user?.id ?? null
      setUser(data.session?.user ?? null)
      setAuthError(Boolean(error))
      setLoading(false)
    }).catch(() => { if (active && !eventReceived) { setAuthError(true); setLoading(false) } })
    return () => { active = false; listener.subscription.unsubscribe() }
  }, [])

  const value = useMemo(
    () => ({
      user,
      loading,
      recovery,
      authError,
      hasAuth: hasSupabase,
      providers,
      async signInWith(provider) {
        if (provider === 'zalo') {
          if (!providers.zalo) return { error: 'provider-not-enabled' }
          try {
            const { origin, returnTo, storage } = emailContext()
            window.location.assign(await zaloAuthorizeUrl({ appId: providers.zalo, origin, returnTo, storage: window.sessionStorage, local: storage }))
            return { error: null }
          } catch { return { error: 'zalo-start-failed' } }
        }
        return signInWithProvider(supabase?.auth, provider, emailContext())
      },
      async signUp(email, password, { displayName = '' } = {}) {
        return registerWithEmail(supabase?.auth, { email, password, displayName, ...emailContext() })
      },
      async resendVerification(email) {
        return resendConfirmation(supabase?.auth, { email, ...emailContext() })
      },
      async signIn(email, password) {
        if (!hasSupabase) return { error: 'no-supabase' }
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        return { error: error?.code || error?.message || null }
      },
      // Every sign-out button (menu, mobile menu, admin) goes through here, so
      // the notice is shown once for all of them.
      async signOut() {
        if (!hasSupabase) return { error: 'no-supabase' }
        const { error } = await supabase.auth.signOut()
        if (error) {
          toast.error({ vi: 'Chưa đăng xuất được. Hãy kiểm tra mạng rồi thử lại.', en: 'Could not sign out. Check your connection and try again.' })
          return { error: error.code || error.message }
        }
        toast.success({ vi: 'Đã đăng xuất. Hẹn gặp lại bạn!', en: 'Signed out. See you soon!' })
        return { error: null }
      },
      async requestPasswordReset(email) {
        if (!hasSupabase) return { error: 'no-supabase' }
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` })
        return { error: error?.message ?? null }
      },
      async resetPassword(password) {
        if (!hasSupabase || !recovery) return { error: 'recovery-required' }
        const { error } = await supabase.auth.updateUser({ password })
        if (!error) setRecovery(false)
        return { error: error?.message ?? null }
      },
      // The signed-in person's own details. Supabase emits USER_UPDATED, which
      // refreshes `user` above; the returned user is applied at once as well.
      async updateProfile(data) {
        if (!hasSupabase || !user) return { error: 'auth-required' }
        const { data: result, error } = await supabase.auth.updateUser({ data })
        if (!error && result?.user) setUser(result.user)
        return { error: error?.code || error?.message || null }
      },
      // Supabase sends a confirmation link; the address changes only once it is opened.
      async changeEmail(email) {
        if (!hasSupabase || !user) return { error: 'auth-required' }
        const { error } = await supabase.auth.updateUser({ email: email.trim() }, { emailRedirectTo: `${window.location.origin}/account` })
        return { error: error?.code || error?.message || null }
      },
      async changePassword(password) {
        if (!hasSupabase || !user) return { error: 'auth-required' }
        const { error } = await supabase.auth.updateUser({ password })
        return { error: error?.code || error?.message || null }
      },
      // A new photo replaces the old one; the old file is removed only after
      // the account points at the new one, so a failure never leaves no photo.
      async uploadAvatar(file) {
        if (!hasSupabase || !user) return { error: 'auth-required' }
        try {
          const { blob, ext } = await squareAvatar(file)
          const path = `${user.id}/avatar-${Date.now()}.${ext}`
          const up = await supabase.storage.from(AVATAR_BUCKET).upload(path, blob, { contentType: blob.type, cacheControl: '31536000' })
          if (up.error) return { error: 'upload-failed' }
          const url = supabase.storage.from(AVATAR_BUCKET).getPublicUrl(path).data.publicUrl
          const previous = ownAvatarPath(avatarOf(user), user.id)
          const { data: result, error } = await supabase.auth.updateUser({ data: { avatar_url: url } })
          if (error) { await supabase.storage.from(AVATAR_BUCKET).remove([path]); return { error: error.code || error.message } }
          if (result?.user) setUser(result.user)
          if (previous) await supabase.storage.from(AVATAR_BUCKET).remove([previous])
          return { error: null }
        } catch {
          return { error: 'avatar-read' }
        }
      },
      async removeAvatar() {
        if (!hasSupabase || !user) return { error: 'auth-required' }
        const previous = ownAvatarPath(avatarOf(user), user.id)
        const { data: result, error } = await supabase.auth.updateUser({ data: { avatar_url: null, picture: null } })
        if (error) return { error: error.code || error.message }
        if (result?.user) setUser(result.user)
        if (previous) await supabase.storage.from(AVATAR_BUCKET).remove([previous])
        return { error: null }
      },
      // Reasons the account cannot be deleted yet (codes), or [] when it can.
      async accountDeletionBlockers() {
        if (!hasSupabase || !user) return { error: 'auth-required', blockers: [] }
        const { data, error } = await supabase.rpc('account_deletion_blockers')
        return { error: error ? 'check-failed' : null, blockers: data ?? [] }
      },
      async deleteAccount(confirmEmail) {
        if (!hasSupabase || !user) return { error: 'auth-required' }
        const { error } = await supabase.functions.invoke('delete-account', { body: { confirmEmail } })
        if (error) {
          let body = {}
          try { body = await error.context?.json?.() ?? {} } catch { /* not JSON */ }
          return { error: body.error ?? 'delete-failed', blockers: body.blockers ?? [] }
        }
        // The user no longer exists on the server: only the local session is left to clear.
        await supabase.auth.signOut({ scope: 'local' }).catch(() => {})
        setUser(null)
        toast.success({ vi: 'Đã xoá tài khoản và toàn bộ dữ liệu cá nhân.', en: 'Your account and personal data were deleted.' })
        return { error: null }
      },
    }),
    [user, loading, recovery, authError, providers, toast],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
