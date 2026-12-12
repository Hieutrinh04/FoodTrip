import { findWalkRoute } from './walkNavigation.js'

self.onmessage = ({ data }) => {
  try { self.postMessage({ request: data.request, path: findWalkRoute(data.scene, data.start, data.spotId) }) }
  catch { self.postMessage({ request: data.request, path: null }) }
}
