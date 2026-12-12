// Small geometry for the 3D explorer: where a place sits on the stylised map,
// and which way to look from a viewpoint. Kept pure so it can be tested.

/** Map centre (lat, lng) and one unit per degree, with longitude narrowed by cos(latitude). */
export const MAP_ORIGIN = { lat: 16, lng: 106 }
const LNG_SCALE = Math.cos((MAP_ORIGIN.lat * Math.PI) / 180)

/** A point on the ground plane: x east, z south (three.js has −z as "into the screen" = north). */
export function project({ lat, lng }) {
  return [(lng - MAP_ORIGIN.lng) * LNG_SCALE, -(lat - MAP_ORIGIN.lat)]
}

/** Compass bearing in degrees (0 = north, 90 = east) from one point to another. */
export function bearing(from, to) {
  const r = (d) => (d * Math.PI) / 180
  const y = Math.sin(r(to.lng - from.lng)) * Math.cos(r(to.lat))
  const x = Math.cos(r(from.lat)) * Math.sin(r(to.lat)) - Math.sin(r(from.lat)) * Math.cos(r(to.lat)) * Math.cos(r(to.lng - from.lng))
  return Math.round(((Math.atan2(y, x) * 180) / Math.PI + 360) % 360)
}

/** Google Maps' Street View page for a viewpoint, facing `heading`; works without any key. */
export function streetViewLink({ lat, lng }, heading = 0, pitch = 5) {
  return `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lng}&heading=${heading}&pitch=${pitch}`
}
