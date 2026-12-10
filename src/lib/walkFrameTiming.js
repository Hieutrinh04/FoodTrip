/** Sample submitted scene frames, not RAF ticks skipped while the GPU is busy. */
export function sampleWalkFrame(state, frame) {
  if (!frame || frame.serial === state.serial) return null
  state.serial = frame.serial
  return frame.delta > 0 ? frame.delta : null
}
