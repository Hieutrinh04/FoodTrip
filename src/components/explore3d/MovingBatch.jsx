import { useLayoutEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { movingInstances } from '../../lib/movingInstances.js'

/** Rigid scenery traffic; all route updates run before this upload. */
export default function MovingBatch({ children }) {
  const root = useRef(null), fleet = useRef(null)
  useLayoutEffect(() => {
    const next = movingInstances(root.current)
    fleet.current = next
    return () => { next.dispose(); fleet.current = null }
  }, [children])
  useFrame(({ camera }) => fleet.current?.update(camera), -1)
  return <group ref={root} userData={{ dynamic: true }}>{children}</group>
}
