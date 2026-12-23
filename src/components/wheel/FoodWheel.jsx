import { useEffect, useRef, useState } from 'react'
import { ForkKnife } from '@phosphor-icons/react'
import { useLanguage } from '../../i18n/LanguageContext.jsx'
import { wheelItemLabel } from '../../lib/foodWheelLabel.js'

const COLORS = ['#E8532F', '#2F6F4F', '#E8A33D', '#3D6B8A', '#8A4FE8', '#C94F6F']

function polarToCartesian(cx, cy, r, angleDeg) {
  const a = ((angleDeg - 90) * Math.PI) / 180
  return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) }
}

function wedgePath(cx, cy, r, startAngle, endAngle) {
  const start = polarToCartesian(cx, cy, r, endAngle)
  const end = polarToCartesian(cx, cy, r, startAngle)
  const largeArc = endAngle - startAngle <= 180 ? 0 : 1
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y} Z`
}

function easeOutQuint(t) {
  return 1 - Math.pow(1 - t, 5)
}

const SIZE = 300
const CX = SIZE / 2
const CY = SIZE / 2
const R = SIZE / 2 - 6
const BULBS = 18
const LABEL_RADIUS = R * 0.66
const SPIN_DURATION_MS = 3200

export default function FoodWheel({ items, onResult, spinLabel, spinningLabel, disabled }) {
  const { lang } = useLanguage()
  const [spinning, setSpinning] = useState(false)
  const svgRef = useRef(null)
  const rotationRef = useRef(0)
  const textRefs = useRef([])
  const n = items.length
  const step = 360 / n
  const maxLabelWidth = 2 * LABEL_RADIUS * Math.sin(((step / 2) * Math.PI) / 180) * 0.86

  useEffect(() => {
    textRefs.current.forEach((el) => {
      if (!el) return
      el.removeAttribute('textLength')
      el.removeAttribute('lengthAdjust')
      const natural = el.getComputedTextLength()
      if (natural > maxLabelWidth) {
        el.setAttribute('textLength', String(maxLabelWidth))
        el.setAttribute('lengthAdjust', 'spacingAndGlyphs')
      }
    })
  }, [lang, items, maxLabelWidth])

  function spin() {
    if (spinning || disabled || n < 2) return
    setSpinning(true)
    const targetIndex = Math.floor(Math.random() * n)
    const segMid = targetIndex * step + step / 2
    const extraSpins = 5 * 360
    const startRotation = rotationRef.current
    const delta = extraSpins + ((360 - segMid) - (startRotation % 360) + 360) % 360
    const endRotation = startRotation + delta
    const startTime = performance.now()
    let rafId = null

    // Driven by rAF + direct style writes (not a CSS transition) so the spin
    // always plays even where a global `prefers-reduced-motion` CSS reset
    // forces transition-duration to ~0 — this animation IS the feature.
    // Completion itself is a plain setTimeout below, not the rAF loop, since
    // rAF is throttled/paused entirely for backgrounded tabs — the result
    // must still land on time even if the visual frames get skipped.
    function frame(now) {
      const t = Math.min(1, (now - startTime) / SPIN_DURATION_MS)
      const current = startRotation + delta * easeOutQuint(t)
      if (svgRef.current) svgRef.current.style.transform = `rotate(${current}deg)`
      if (t < 1) rafId = requestAnimationFrame(frame)
    }
    rafId = requestAnimationFrame(frame)

    window.setTimeout(() => {
      if (rafId) cancelAnimationFrame(rafId)
      rotationRef.current = endRotation
      if (svgRef.current) svgRef.current.style.transform = `rotate(${endRotation}deg)`
      setSpinning(false)
      onResult(items[targetIndex])
    }, SPIN_DURATION_MS)
  }

  return (
    <div className="flex flex-col items-center gap-8">
      <div data-spinning={spinning || undefined} className="relative aspect-square w-[min(280px,calc(100vw-5rem))] sm:w-[360px] sm:h-[360px] md:w-[420px] md:h-[420px] lg:w-[380px] lg:h-[380px]">
        {/* A dark rim with lights around it, like a fairground wheel. */}
        <div aria-hidden="true" className="absolute -inset-4 rounded-full bg-[#241a12] shadow-lifted ring-1 ring-white/10" />
        <div aria-hidden="true" className="absolute -inset-4">
          {Array.from({ length: BULBS }, (_, i) => {
            const a = (i / BULBS) * Math.PI * 2
            return <span key={i} className="wheel-bulb absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#f6c871]" style={{ left: `${50 + Math.cos(a) * 48.2}%`, top: `${50 + Math.sin(a) * 48.2}%` }} />
          })}
        </div>
        {/* The pointer: a map pin aimed at the winning slice. */}
        <svg aria-hidden="true" width="36" height="44" viewBox="0 0 36 44" className="absolute left-1/2 -top-7 z-10 -translate-x-1/2 drop-shadow-[0_4px_6px_rgba(0,0,0,0.3)]">
          <path d="M18 43 L5 19 A15 15 0 1 1 31 19 Z" fill="var(--chili)" stroke="var(--surface)" strokeWidth="2.5" strokeLinejoin="round" />
          <circle cx="18" cy="16" r="5.5" fill="var(--surface)" />
        </svg>
        <svg
          ref={svgRef}
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          className="relative w-full h-full"
          style={{ transformOrigin: '50% 50%', transform: `rotate(${rotationRef.current}deg)` }}
        >
          {items.map((item, i) => {
            const startAngle = i * step
            const endAngle = startAngle + step
            const midAngle = startAngle + step / 2
            const labelPos = polarToCartesian(CX, CY, LABEL_RADIUS, midAngle)
            const textRotate = midAngle > 90 && midAngle < 270 ? midAngle + 180 : midAngle
            return (
              <g key={i}>
                <path d={wedgePath(CX, CY, R, startAngle, endAngle)} fill={COLORS[i % COLORS.length]} stroke="#fff" strokeWidth="1.5" />
                <text
                  ref={(el) => (textRefs.current[i] = el)}
                  x={labelPos.x}
                  y={labelPos.y}
                  transform={`rotate(${textRotate}, ${labelPos.x}, ${labelPos.y})`}
                  textAnchor="middle"
                  fontSize="13"
                  fontWeight="700"
                  fill="#fff"
                >
                  {wheelItemLabel(item, lang)}
                </text>
              </g>
            )
          })}
        </svg>
        {/* The hub stays upright while the wheel turns. */}
        <div aria-hidden="true" className="absolute left-1/2 top-1/2 grid h-[17%] w-[17%] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-4 border-[#241a12] bg-surface text-chili shadow-soft">
          <ForkKnife size={22} weight="fill" />
        </div>
      </div>
      <button
        type="button"
        onClick={spin}
        disabled={spinning || disabled || n < 2}
        className="magnetic press shine inline-flex items-center gap-2.5 font-display font-bold text-sm min-h-11 px-8 py-3 rounded-full bg-chili text-chili-ink shadow-soft hover:shadow-lifted disabled:opacity-60"
      >
        {spinning ? spinningLabel : spinLabel}
      </button>
    </div>
  )
}
