import { useLayoutEffect } from 'react'
import { useThree } from '@react-three/fiber'
import { createWalkEnvironmentMap } from '../../lib/walkEnvironmentMap.js'

export default function WalkEnvironmentMap({ period, weather }) {
  const { gl, scene } = useThree()
  useLayoutEffect(() => {
    const map = createWalkEnvironmentMap(period, weather)
    const previous = { texture: scene.environment, intensity: scene.environmentIntensity }
    try { map.capture(gl) }
    catch (error) { map.dispose(); throw error }
    scene.environment = map.target.texture; scene.environmentIntensity = map.intensity
    return () => {
      if (scene.environment === map.target.texture) {
        scene.environment = previous.texture; scene.environmentIntensity = previous.intensity
      }
      map.dispose()
    }
  }, [gl, scene, period, weather])
  return null
}
