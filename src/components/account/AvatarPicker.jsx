import { useRef, useState } from 'react'
import { Camera, Trash } from '@phosphor-icons/react'
import { useAuth } from '../../auth/AuthContext.jsx'
import { useToast } from '../ui/Toast.jsx'
import { avatarFileError, avatarOf } from '../../lib/avatar.js'
import { profileOf } from '../../lib/profile.js'

const COPY = {
  vi: {
    change: 'Đổi ảnh đại diện', add: 'Thêm ảnh đại diện', remove: 'Xoá ảnh', uploading: 'Đang tải ảnh…', done: 'Đã cập nhật ảnh đại diện.', removed: 'Đã xoá ảnh đại diện.',
    hint: 'JPG, PNG hoặc WebP, tối đa 10 MB. Ảnh được cắt vuông và thu nhỏ trước khi tải lên.',
    errors: { 'avatar-type': 'Chọn ảnh JPG, PNG hoặc WebP.', 'avatar-size': 'Ảnh lớn hơn 10 MB.', 'avatar-read': 'Không đọc được ảnh này. Hãy chọn ảnh khác.', fallback: 'Chưa cập nhật được ảnh. Hãy thử lại sau.' },
  },
  en: {
    change: 'Change photo', add: 'Add a photo', remove: 'Remove photo', uploading: 'Uploading…', done: 'Profile photo updated.', removed: 'Profile photo removed.',
    hint: 'JPG, PNG or WebP, up to 10 MB. The photo is cropped square and shrunk before upload.',
    errors: { 'avatar-type': 'Choose a JPG, PNG or WebP image.', 'avatar-size': 'That image is larger than 10 MB.', 'avatar-read': 'That image could not be read. Choose another.', fallback: 'Could not update the photo. Please try again later.' },
  },
}

/** The person's photo with buttons to replace or remove it. */
export default function AvatarPicker({ lang }) {
  const c = COPY[lang] ?? COPY.vi
  const { user, uploadAvatar, removeAvatar } = useAuth()
  const toast = useToast()
  const input = useRef(null)
  const [status, setStatus] = useState({ state: 'idle' })
  const photo = avatarOf(user)
  const initial = (profileOf(user).name[0] ?? user?.email?.[0] ?? '?').toUpperCase()
  const busy = status.state === 'busy'

  async function choose(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const problem = avatarFileError(file)
    if (problem) return setStatus({ state: 'error', error: problem })
    setStatus({ state: 'busy' })
    const { error } = await uploadAvatar(file)
    setStatus(error ? { state: 'error', error } : { state: 'idle' })
    if (!error) toast.success(c.done)
  }
  async function remove() {
    setStatus({ state: 'busy' })
    const { error } = await removeAvatar()
    setStatus(error ? { state: 'error', error } : { state: 'idle' })
    if (!error) toast.success(c.removed)
  }

  return (
    <div className="flex items-center gap-4">
      {photo
        ? <img src={photo} alt="" referrerPolicy="no-referrer" className="h-20 w-20 shrink-0 rounded-full border border-line object-cover" />
        : <span aria-hidden="true" className="grid h-20 w-20 shrink-0 place-items-center rounded-full bg-chili font-display text-3xl font-bold text-chili-ink">{initial}</span>}
      <div className="grid min-w-0 gap-2">
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={() => input.current?.click()} className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-line-strong bg-surface px-4 py-2 font-utility text-sm font-semibold hover:border-chili hover:text-chili disabled:opacity-50">
            <Camera size={16} />{busy ? c.uploading : photo ? c.change : c.add}
          </button>
          {photo && <button type="button" disabled={busy} onClick={remove} className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 py-2 font-utility text-sm font-semibold text-ink-muted hover:text-chili disabled:opacity-50"><Trash size={16} />{c.remove}</button>}
        </div>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={choose} />
        <p className="text-xs text-ink-muted">{c.hint}</p>
        {status.state === 'error' && <p role="alert" className="text-sm text-chili">{c.errors[status.error] ?? c.errors.fallback}</p>}
      </div>
    </div>
  )
}
