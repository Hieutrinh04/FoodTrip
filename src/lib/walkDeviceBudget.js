/** Positive capability hints only; missing hints do not classify a device as weak. */
export function constrainedWalkDevice({ hardwareConcurrency, deviceMemory } = {}) {
  return [hardwareConcurrency, deviceMemory].some((value) => Number.isFinite(value) && value > 0 && value <= 4)
}
