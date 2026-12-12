import { useSearchParams } from 'react-router-dom'
import BusSearch from './BusSearch.jsx'
import Flights from './Flights.jsx'

export default function Tickets() {
  const [params] = useSearchParams()
  return params.get('type') === 'flight' ? <Flights /> : <BusSearch />
}
