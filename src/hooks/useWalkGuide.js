import { useCallback, useEffect, useRef, useState } from 'react'
import { nearestSpot, spawnOf } from '../lib/walk.js'
import { routeProgress } from '../lib/walkNavigation.js'
import { resetWalkInput } from '../lib/walkControls.js'
import { advanceTour, arriveTravel, createTravel } from '../lib/walkTour.js'
import { readTourProgress, restoreTourProgress, saveTourProgress } from '../lib/walkTourProgress.js'

export function useWalkGuide(scene, input, placeId, showMarker = true) {
  // Opening the map should refresh the marker without tearing down a tour.
  const markerVisible = useRef(showMarker)
  useEffect(() => {
    markerVisible.current = showMarker
    const c = input.current
    if (showMarker && c.position) setPosition({ ...c.position, heading:c.heading ?? 0, cameraYaw:c.cameraYaw ?? 0, room:c.environment?.indoors ?? null })
  }, [showMarker,input])
  const [position, setPosition] = useState(() => ({ ...spawnOf(scene), heading: 0, cameraYaw: 0, room: null }))
  const [navigation, setNavigation] = useState(null), [travel, setTravel] = useState(null)
  const [savedTour, setSavedTour] = useState(() => readTourProgress(placeId, scene))
  const discardSavedTour = useCallback(() => {
    saveTourProgress(placeId, null, scene); setSavedTour(null)
  }, [placeId, scene])
  useEffect(() => {
    if (travel?.mode === 'tour') setSavedTour(saveTourProgress(placeId, travel, scene))
  }, [placeId, scene, travel])
  useEffect(() => {
    const save = () => { if (input.current.travel?.mode === 'tour') saveTourProgress(placeId, input.current.travel, scene) }
    window.addEventListener('pagehide', save)
    return () => window.removeEventListener('pagehide', save)
  }, [placeId, scene, input])
  const worker = useRef(null), epoch = useRef(0), lastRequest = useRef(0)
  const disposeJob = useCallback(() => { epoch.current++; worker.current?.terminate(); worker.current = null }, [])
  const publish = useCallback(() => {
    const t = input.current.travel
    setTravel((old) => !t ? null : old?.status === t.status && old?.stopIndex === t.stopIndex && old?.reason === t.reason && old?.reached.length === t.reached.length && old?.skipped.length === t.skipped.length && old?.request === t.request ? old : { ...t })
  }, [input])
  const cancel = useCallback(() => {
    const endingTour = input.current.travel?.mode === 'tour'
    disposeJob(); input.current.travel = input.current.guide = null
    resetWalkInput(input.current); setNavigation(null); setTravel(null)
    if (endingTour) discardSavedTour()
  }, [input, disposeJob, discardSavedTour])
  const select = useCallback((spotId, traveller = null, preserveMotion = false, destination = null) => {
    if (!destination && input.current.life) return
    if (!destination && !scene.spots.some((s) => s.id === spotId)) return
    worker.current?.terminate(); worker.current = null
    if (input.current.directAction?.travel !== traveller) input.current.directAction = null
    if(!preserveMotion)resetWalkInput(input.current, 'selection')
    input.current.travel = traveller
    const request = ++epoch.current, start = { ...(input.current.position ?? spawnOf(scene)) }
    lastRequest.current = performance.now()
    if (traveller) { traveller.status = 'planning'; traveller.reason = null; traveller.request = request; traveller.cursor = 1; traveller.waypoint = null }
    const arrived = !destination && nearestSpot(start, scene)?.id === spotId
    const guide = { request, spotId, status: arrived ? 'arrived' : 'finding', path: arrived ? [start] : null, index: 0, remaining: 0 }
    input.current.guide = guide; setNavigation({ ...guide })
    if (arrived && traveller) arriveTravel(traveller)
    publish()
    if (arrived) return
    try {
      const job = new Worker(new URL('../lib/walkRoute.worker.js', import.meta.url), { type: 'module' })
      worker.current = job
      const finish = (path) => {
        job.terminate()
        if (request !== epoch.current) return
        worker.current = null
        const next = { ...guide, path, status: path ? 'following' : 'unavailable', ...routeProgress(path, input.current.position ?? start) }
        input.current.guide = next; setNavigation({ ...next })
        if (traveller && traveller.status === 'planning') { traveller.status = path ? 'walking' : 'blocked'; traveller.reason = path ? null : 'route' }
        publish()
      }
      job.onmessage = ({ data }) => { if (data.request === request) finish(data.path) }
      job.onerror = (event) => { event.preventDefault(); finish(null) }
      job.postMessage({ request, scene, start, spotId, destination })
    } catch {
      const next = { ...guide, status: 'unavailable' }
      input.current.guide = next; setNavigation(next)
      if (traveller) { traveller.status = 'blocked'; traveller.reason = 'route' }
      publish()
    }
  }, [scene, input, publish])
  useEffect(() => {
    const controls = input.current
    controls.walkToFixture = item => {
      const traveller = createTravel([item.id])
      select(item.id, traveller, false, { at: item.approach, y: item.y })
    }
    controls.endFixture = cancel
    controls.approachSpot = spot => {
      if (controls.aerial || document.hidden) return
      const current = controls.travel
      const sameTourStop = current?.mode === 'tour' && current.stops[current.stopIndex] === spot.id
      const traveller = sameTourStop ? current : createTravel([spot.id])
      controls.directAction = { spot, travel: traveller }
      select(spot.id, traveller)
    }
    return () => { delete controls.walkToFixture; delete controls.endFixture; delete controls.approachSpot; controls.directAction = null }
  }, [input, select, cancel])
  const autoWalk = useCallback(() => {
    const id = input.current.guide?.spotId
    if (id) select(id, createTravel([id]))
  }, [input, select])
  const startTour = useCallback((stops) => {
    if (stops.length) select(stops[0], createTravel(stops, 'tour'))
  }, [select])
  const resumeSavedTour = useCallback(() => {
    const restored = restoreTourProgress(savedTour, scene)
    if (restored) select(restored.stops[restored.stopIndex], restored)
  }, [savedTour, scene, select])
  const pause = useCallback(() => { resetWalkInput(input.current, 'user'); publish() }, [input, publish])
  const resume = useCallback(() => {
    const t = input.current.travel
    if (t && ['paused', 'blocked'].includes(t.status)) { t.retries = 0; select(t.stops[t.stopIndex], t) }
  }, [input, select])
  const nextStop = useCallback((skip = false) => {
    const t = input.current.travel, id = advanceTour(t, skip)
    if (id) select(id, t)
    else if (t?.status === 'complete') { disposeJob(); input.current.guide = null; resetWalkInput(input.current); setNavigation(null); publish() }
  }, [input, select, disposeJob, publish])
  useEffect(() => {
    const controls = input.current
    const timer = setInterval(() => {
      if (document.hidden) return
      const p = controls.position ?? spawnOf(scene)
      // Floor changes still drive arrival narration and stair hints while collapsed.
      setPosition((old) => Math.abs(old.y - p.y) > 0.015 || old.room !== (controls.environment?.indoors ?? null) ||
        ((markerVisible.current || controls.guide?.status === 'following') && (Math.hypot(old.x - p.x, old.z - p.z) > 0.015 || Math.abs(old.heading - (controls.heading ?? 0)) > 0.01 || Math.abs(old.cameraYaw - (controls.cameraYaw ?? 0)) > 0.01))
        ? { ...p, heading: controls.heading ?? 0, cameraYaw: controls.cameraYaw ?? 0, room: controls.environment?.indoors ?? null } : old)
      if (controls.life) return
      const guide = controls.guide, t = controls.travel
      if (!guide?.path) { publish(); return }
      const progress = routeProgress(guide.path, p)
      guide.index = progress.index; guide.remaining = progress.remaining
      guide.status = nearestSpot(p, scene)?.id === guide.spotId ? 'arrived' : 'following'
      if (guide.status === 'arrived' && t && !controls.directAction && !['waiting', 'arrived', 'complete'].includes(t.status)) arriveTravel(t)
      const needsRoute = guide.status !== 'arrived' && (progress.offRoute || t?.status === 'blocked' && t.reason === 'obstacle')
      const canRetry = !t || ['walking', 'blocked'].includes(t.status) && t.retries < 2
      if (needsRoute && canRetry && performance.now() - lastRequest.current > 1600 && !worker.current) {
        if (t) t.retries++
        select(guide.spotId, t, !t); return
      }
      setNavigation((old) => old?.status !== guide.status || old?.index !== guide.index || Math.abs((old?.remaining ?? 0) - guide.remaining) > 0.1 ? { ...guide } : old)
      publish()
    }, 250)
    return () => {
      if (controls.travel?.mode === 'tour') saveTourProgress(placeId, controls.travel, scene)
      clearInterval(timer); disposeJob(); controls.guide = controls.travel = null; resetWalkInput(controls)
    }
  }, [scene, input, select, disposeJob, publish, placeId])
  return { position, navigation, travel, savedTour, discardSavedTour, resumeSavedTour, select, cancel, autoWalk, startTour, pause, resume, nextStop }
}
