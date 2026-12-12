// Painters share one deterministic random stream for colour and relief. Keep
// consuming that stream when a channel is not requested, without asking Canvas
// to rasterize invisible paths or parse thousands of unused CSS colours.
const noop = () => {}
const gradient = { addColorStop: noop }
export function paintSink() {
  return {
    fillStyle: '', strokeStyle: '', lineWidth: 1,
    fillRect: noop, beginPath: noop, closePath: noop, ellipse: noop, fill: noop,
    moveTo: noop, lineTo: noop, stroke: noop, bezierCurveTo: noop,
    createLinearGradient: () => gradient,
  }
}
