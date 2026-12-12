import { CITIES } from '../data/destinations.js'
import { destinationNames, inDestination } from './tourTrip.js'

/**
 * The destination's own photo, for a tour whose operator has not added one or
 * whose photo will not load. It is shown labelled as a picture of the place,
 * never as the tour's photo. The destination field decides; the title is only
 * consulted when the destination names no city ("Hà Nội – Sa Pa" starts in
 * one city and runs in another, so the field wins).
 */
export function destinationPhoto(tour) {
  const withPhoto = CITIES.filter((city) => city.image)
  const city = withPhoto.find((c) => inDestination({ destination: tour?.destination ?? '', title: '' }, destinationNames(c, c.id)))
    ?? withPhoto.find((c) => inDestination({ destination: '', title: tour?.title ?? '' }, destinationNames(c, c.id)))
  return city ? { src: city.image, name: city.name } : null
}
