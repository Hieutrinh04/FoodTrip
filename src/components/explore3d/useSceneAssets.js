import { useEffect } from 'react'
import { sceneAssets } from '../../lib/sceneAssets.js'

export function useSceneAssets() {
  useEffect(() => sceneAssets.retain(), [])
}
