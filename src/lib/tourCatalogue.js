import { tourRpc } from './tours.js'
import { groupTours } from './tourSearch.js'

// The tour catalogue, grouped by tour, fetched once per page load and shared by
// every place that lists tours (Explore search, home page, city pages).
let catalogue = null
let pending = null

export function loadTourCatalogue() {
  if (catalogue) return Promise.resolve(catalogue)
  pending ??= tourRpc('tour_catalog')
    .then((rows) => { catalogue = groupTours(rows); return catalogue })
    .finally(() => { pending = null })
  return pending
}

export const cachedTourCatalogue = () => catalogue
