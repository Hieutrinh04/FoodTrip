import { useSearchParams } from 'react-router-dom'
import { EXPLORE_3D_VIEW } from '../lib/exploreUrl.js'

/** Which part of Explore is showing: the food map ('places'), or the 3D landmarks ('3d'). */
export function useExploreView() {
  const [params] = useSearchParams()
  return params.get('view') === EXPLORE_3D_VIEW ? EXPLORE_3D_VIEW : 'places'
}
