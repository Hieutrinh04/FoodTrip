import { useEffect, useRef, useState } from 'react'
import { useMotionPreference } from '../../motion/MotionPreference.jsx'

const INTERACTIVE = 'a, button, [role="button"], summary, label, select'
const TEXT_ENTRY = 'input, textarea, [contenteditable="true"]'

/** True on a mouse or trackpad (not touch) while the site's motion is on. */
function usePointerMotion() {
  const { effective } = useMotionPreference()
  const [fine, setFine] = useState(false)
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined
    const query = window.matchMedia('(hover: hover) and (pointer: fine)')
    const update = () => setFine(query.matches)
    update()
    query.addEventListener?.('change', update)
    return () => query.removeEventListener?.('change', update)
  }, [])
  return fine && effective === 'on'
}

/**
 * Everything the mouse does to the page, from one listener:
 * - a soft ring follows the cursor, grows over things you can click and steps
 *   aside over text fields;
 * - `.lift` / `.spotlight` cards carry a light that follows the cursor
 *   (--mx, --my);
 * - `.magnetic` buttons lean towards the cursor;
 * - `[data-parallax]` scenes get --px / --py (-1…1) so their layers drift.
 * Nothing is drawn on touch screens or with reduced motion.
 */
export default function PointerEffects() {
  const on = usePointerMotion()
  const ring = useRef(null)

  useEffect(() => {
    if (!on) return undefined
    const target = { x: -100, y: -100 }
    const ringAt = { x: -100, y: -100 }
    let frame = 0, pending = null, magnet = null, visible = false

    const release = () => { if (magnet) { magnet.style.transform = ''; magnet = null } }

    const apply = () => {
      frame = 0
      const e = pending
      if (!e) return
      pending = null
      const el = e.target instanceof Element ? e.target : null

      const card = el?.closest('.lift, .spotlight')
      if (card) {
        const r = card.getBoundingClientRect()
        card.style.setProperty('--mx', `${e.clientX - r.left}px`)
        card.style.setProperty('--my', `${e.clientY - r.top}px`)
      }

      const pull = el?.closest('.magnetic')
      if (pull !== magnet) release()
      if (pull && !pull.matches(':disabled')) {
        const r = pull.getBoundingClientRect()
        const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2)
        pull.style.transform = `translate(${(dx * 0.22).toFixed(1)}px, ${(dy * 0.3).toFixed(1)}px)`
        magnet = pull
      }

      for (const scene of document.querySelectorAll('[data-parallax]')) {
        const r = scene.getBoundingClientRect()
        if (r.bottom < 0 || r.top > window.innerHeight) continue
        scene.style.setProperty('--px', (((e.clientX - r.left) / r.width) * 2 - 1).toFixed(3))
        scene.style.setProperty('--py', (((e.clientY - r.top) / r.height) * 2 - 1).toFixed(3))
      }

      const ringEl = ring.current
      if (ringEl) {
        ringEl.dataset.state = el?.closest(TEXT_ENTRY) ? 'text' : el?.closest(INTERACTIVE) ? 'link' : 'idle'
      }
    }

    // The ring trails the cursor a little.
    let trail = 0
    const follow = () => {
      trail = 0
      const settled = Math.abs(target.x - ringAt.x) + Math.abs(target.y - ringAt.y) < .5
      ringAt.x += (target.x - ringAt.x) * 0.2
      ringAt.y += (target.y - ringAt.y) * 0.2
      if (settled) { ringAt.x = target.x; ringAt.y = target.y }
      if (ring.current) ring.current.style.transform = `translate3d(${ringAt.x}px, ${ringAt.y}px, 0)`
      if (!settled) trail = requestAnimationFrame(follow)
    }

    const move = (e) => {
      if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return
      target.x = e.clientX; target.y = e.clientY
      if (!visible) { visible = true; ringAt.x = target.x; ringAt.y = target.y; ring.current?.classList.add('is-on') }
      pending = e
      if (!trail) trail = requestAnimationFrame(follow)
      if (!frame) frame = requestAnimationFrame(apply)
    }
    const leave = () => {
      cancelAnimationFrame(frame)
      cancelAnimationFrame(trail)
      frame = trail = 0
      pending = null
      visible = false
      release()
      ring.current?.classList.remove('is-on', 'is-down')
    }
    const down = () => ring.current?.classList.add('is-down')
    const up = () => ring.current?.classList.remove('is-down')

    window.addEventListener('pointermove', move, { passive: true })
    window.addEventListener('pointerdown', down, { passive: true })
    window.addEventListener('pointerup', up, { passive: true })
    document.documentElement.addEventListener('pointerleave', leave)
    return () => {
      cancelAnimationFrame(frame); cancelAnimationFrame(trail); release()
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerdown', down)
      window.removeEventListener('pointerup', up)
      document.documentElement.removeEventListener('pointerleave', leave)
    }
  }, [on])

  if (!on) return null
  return <div ref={ring} className="cursor-ring" aria-hidden="true" />
}
