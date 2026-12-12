import { Navigate, useLocation, useParams } from 'react-router-dom'
import { explore3dPath, walkPath } from '../../lib/exploreUrl.js'

/** /kham-pha-3d[?o=…] and /kham-pha-3d/<id>, the 3D explorer's first addresses, now part of Explore. */
export default function Legacy3DRedirect() {
  const { id } = useParams()
  const { search } = useLocation()
  if (id) return <Navigate to={walkPath(id)} replace />
  return <Navigate to={explore3dPath(new URLSearchParams(search).get('o'))} replace />
}
