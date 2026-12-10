import { useCallback, useEffect, useRef } from 'react'
import { ArrowUp, ArrowDown, ArrowLeft, ArrowRight } from '@phosphor-icons/react'
import { stickVector } from '../../lib/walkControls.js'
import './WalkControls.css'

export default function WalkJoystick({ input, labels }) {
  const root = useRef(null), thumb = useRef(null), pointer = useRef(null), timer = useRef(null)
  const bounds = useRef(null)
  const reset = useCallback(() => {
    pointer.current = null; bounds.current = null; input.current.stick = null
    if (thumb.current) thumb.current.style.transform = 'translate(0px, 0px)'
  }, [input])
  useEffect(() => {
    const clear = () => { clearTimeout(timer.current); reset() }
    window.addEventListener('blur', clear); window.addEventListener('resize', clear); document.addEventListener('visibilitychange', clear)
    window.visualViewport?.addEventListener('resize', clear)
    return () => { clear(); window.removeEventListener('blur', clear); window.removeEventListener('resize', clear); document.removeEventListener('visibilitychange', clear); window.visualViewport?.removeEventListener('resize', clear) }
  }, [input, reset])
  const move = (e) => {
    if (pointer.current !== e.pointerId) return
    const rect = bounds.current
    if (!rect) return
    const x = e.clientX - rect.left - rect.width / 2, y = e.clientY - rect.top - rect.height / 2
    const value = stickVector(x, y)
    input.current.stick = value
    thumb.current.style.transform = `translate(${value.x * 30}px, ${value.y * 30}px)`
  }
  const start = (e) => {
    if (pointer.current !== null) return
    e.preventDefault(); clearTimeout(timer.current); pointer.current = e.pointerId
    bounds.current = root.current.getBoundingClientRect()
    root.current.setPointerCapture(e.pointerId); move(e)
  }
  const end = (e) => { if (pointer.current === e.pointerId) reset() }
  const nudge = (e, x, y) => {
    if (e.detail !== 0) return
    clearTimeout(timer.current); input.current.stick = { x, y }
    timer.current = setTimeout(reset, 180)
  }
  return <div ref={root} role="group" aria-label={labels.movement} className="pointer-events-auto relative h-28 w-28 touch-none select-none rounded-full border border-line-strong bg-surface/85 shadow-lifted backdrop-blur"
    onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
    <div ref={thumb} className="pointer-events-none absolute left-9 top-9 h-10 w-10 rounded-full border border-line-strong bg-ink/80 shadow-soft" />
    {[[labels.forward, ArrowUp, 0, -1, 'left-10 top-0'], [labels.backStep, ArrowDown, 0, 1, 'bottom-0 left-10'], [labels.left, ArrowLeft, -1, 0, 'left-0 top-10'], [labels.right, ArrowRight, 1, 0, 'right-0 top-10']].map(([name, Icon, x, y, position]) =>
      <button key={name} type="button" aria-label={name} onClick={(e) => nudge(e, x, y)} className={`absolute grid h-8 w-8 place-items-center rounded-full text-ink-muted focus-visible:bg-chili focus-visible:text-chili-ink ${position}`}><Icon size={15} weight="bold" /></button>)}
  </div>
}
