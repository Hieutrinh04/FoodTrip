import { useLayoutEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { warmWalkShaders } from '../../lib/warmWalkShaders.js'
import { prepareWalkDraw } from '../../lib/prepareWalkDraw.js'

// Also used by the isolated production comparison fixture.
const PREPARE_ENTRY = true

export default function WalkFirstFrame({ world, id, input, onReady, frameSubmitted }) {
  const pending = useRef(null)
  useLayoutEffect(() => {
    const frame = { serial: 0, delta: 0, submittedAt: 0 }
    const controls = input.current
    const state = { started: false, waiting: false, prepared: false, yieldFrames: 0, announced: false, cancelled: false, frame }
    pending.current = state
    controls.renderFrame = frame
    const visibility = () => { frame.submittedAt = frame.delta = 0 }
    document.addEventListener('visibilitychange', visibility)
    return () => {
      state.cancelled = true
      document.removeEventListener('visibilitychange', visibility)
      if (controls.renderFrame === frame) delete controls.renderFrame
    }
  }, [input])
  // A positive priority takes ownership of the final render, after actor/camera
  // updates. Keep the loading UI responsive while the GPU links its programs.
  useFrame(({ gl, scene, camera }) => {
    const state = pending.current
    if (!state || state.cancelled) return
    if (!state.started) {
      state.started = true
      const warmup = warmWalkShaders(gl, world.current, camera, scene)
      if (warmup) {
        state.waiting = true
        warmup.then(() => { if (!state.cancelled) state.waiting = false })
      }
    }
    if (state.waiting) return
    if (!state.prepared) {
      state.prepared = true
      if (PREPARE_ENTRY) { prepareWalkDraw(gl, scene, camera); state.yieldFrames = 1; return }
    }
    if (state.yieldFrames > 0) { state.yieldFrames--; return }
    const probe = import.meta.env.MODE === 'e2e' && gl.domElement.hasAttribute('data-measure-orbit')
    const calls = probe && gl.info.render.calls, tris = probe && gl.info.render.triangles
    gl.render(scene, camera)
    if (probe) gl.domElement.dispatchEvent(new CustomEvent('orbitframe', {detail:{
      at: performance.now(), calls: gl.info.render.calls-calls, tris: gl.info.render.triangles-tris,
      width: gl.domElement.width, yaw: input.current.camera?.yaw,
    }}))
    const at = performance.now(), frame = state.frame
    frame.delta = frame.submittedAt ? (at - frame.submittedAt) / 1000 : 0
    frame.submittedAt = at; frame.serial++
    if (!state.announced) {
      state.announced = true; gl.domElement.dataset.sceneReady = 'ready'
      gl.domElement.dataset.entryDpr = String(gl.getPixelRatio())
      onReady?.(id)
      queueMicrotask(() => frameSubmitted?.())
    }
  }, 1)
  return null
}
