/* oxlint-disable react/only-export-components -- provider and its hook share one private context */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { MotionConfig } from 'framer-motion'
import { applyMotionAttribute, deviceReducesMotion, effectiveMotion, nextMotionChoice, readMotionChoice, saveMotionChoice } from '../lib/motionPreference.js'

const MotionPreferenceContext = createContext(null)

/**
 * The site's motion switch: "auto" follows the device, "on"/"off" are the
 * visitor's. It keeps <html data-motion> current for the CSS and tells
 * framer-motion the same through MotionConfig, so both agree.
 */
export function MotionPreferenceProvider({ children }) {
  const [choice, setChoiceState] = useState(readMotionChoice)
  const [reduces, setReduces] = useState(deviceReducesMotion)

  useEffect(() => {
    const query = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
    if (!query) return undefined
    const update = () => setReduces(query.matches)
    query.addEventListener?.('change', update)
    return () => query.removeEventListener?.('change', update)
  }, [])

  const effective = effectiveMotion(choice, reduces)
  useEffect(() => { applyMotionAttribute(choice, reduces) }, [choice, reduces])

  const setChoice = useCallback((next) => { saveMotionChoice(next); setChoiceState(next) }, [])
  const cycle = useCallback(() => {
    const next = nextMotionChoice(choice)
    setChoice(next)
    return next
  }, [choice, setChoice])

  const value = useMemo(() => ({ choice, effective, reduces, setChoice, cycle }), [choice, effective, reduces, setChoice, cycle])
  return (
    <MotionPreferenceContext.Provider value={value}>
      <MotionConfig reducedMotion={effective === 'on' ? 'never' : 'always'}>{children}</MotionConfig>
    </MotionPreferenceContext.Provider>
  )
}

const FALLBACK = { choice: 'auto', effective: 'on', reduces: false, setChoice: () => {}, cycle: () => 'auto' }

/** { choice: 'auto'|'on'|'off', effective: 'on'|'off', reduces, setChoice, cycle }. */
export function useMotionPreference() {
  return useContext(MotionPreferenceContext) ?? FALLBACK
}
