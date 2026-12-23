import {constrainedWalkDevice} from './walkDeviceBudget.js'

/** CPU payloads only: cap both caches together; never retain a second world. */
export function walkWarmBudget(device={}) {
  const weak=constrainedWalkDevice(device)
  // Colour/facade painting is costlier to repeat than merging small geometry.
  // Keep the existing image budget; weak devices halve geometry payloads.
  return {images:4*1024*1024,buffers:weak?2*1024*1024:4*1024*1024,ttl:45000}
}
