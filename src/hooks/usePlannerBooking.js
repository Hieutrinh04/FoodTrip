import { useNavigate } from 'react-router-dom'
import { useTripCart } from '../components/checkout/tripCartStore.js'
import { useToast } from '../components/ui/Toast.jsx'

export function usePlannerBooking() {
  const navigate = useNavigate()
  const cart = useTripCart()
  const toast = useToast()

  return function saveSelection(build) {
    try {
      const value = build()
      const items = Array.isArray(value) ? value : [value]
      cart.add(items.map(item => ({ ...item, fromPlanner: true })))
      navigate('/plan')
      toast.success({
        vi: 'Đã lưu lựa chọn vào giỏ. Hoàn tất lịch trình để thanh toán chung.',
        en: 'Selection saved. Finish your itinerary to pay together.',
      })
    } catch (error) {
      toast.error({ vi: error.message, en: 'Could not save this selection. Check the trip cart.' })
    }
  }
}
