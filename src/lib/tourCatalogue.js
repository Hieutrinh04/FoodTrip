import { tourRpc } from './tours.js'
import { mergeTourCatalogue } from './tourSearch.js'

// The tour catalogue, grouped by tour, fetched once per page load and shared by
// every place that lists tours (Explore search, home page, city pages).
let catalogue = null
let pending = null

export function loadTourCatalogue() {
  if (catalogue) return Promise.resolve(catalogue)
  pending ??= Promise.all([tourRpc('tour_catalog'),tourRpc('tour_directory')])
    .then(([rows,directory]) => { catalogue = mergeTourCatalogue(rows,directory); return catalogue })
    .finally(() => { pending = null })
  return pending
}

export const cachedTourCatalogue = () => catalogue
