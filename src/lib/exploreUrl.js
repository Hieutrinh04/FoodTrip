// Explore's view as a link: the city, the search, the filters and the place
// open, in the query string, so the address bar always shares what is on screen.

/** The query string for an Explore view; defaults are left out. */
export function exploreParams({ city = 'all', q = '', category = 'all', food = 'all', place = null }) {
  const params = new URLSearchParams()
  if (city && city !== 'all') params.set('city', city)
  if (q?.trim()) params.set('q', q.trim())
  if (category && category !== 'all') params.set('category', category)
  if (food && food !== 'all') params.set('food', food)
  if (place) params.set('place', place)
  return params
}

// The 3D landmarks are a view of Explore too: the map at /explore?view=3d
// (with ?o=<landmark> for the one open), and each landmark's walkable grounds
// at /explore/3d/<landmark>. The old /kham-pha-3d links redirect here.
export const EXPLORE_3D_VIEW = '3d'

/** The 3D map, optionally with one landmark open. */
export function explore3dPath(landmarkId = null) {
  return landmarkId ? `/explore?view=3d&o=${encodeURIComponent(landmarkId)}` : '/explore?view=3d'
}

/** One landmark's walkable grounds. */
export const walkPath = (landmarkId) => `/explore/3d/${encodeURIComponent(landmarkId)}`
