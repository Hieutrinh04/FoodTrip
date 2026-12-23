import { Link } from 'react-router-dom'
import { ShoppingBag } from '@phosphor-icons/react'
import { useTripCart } from './tripCartStore.js'
import { useLanguage } from '../../i18n/LanguageContext.jsx'

export function TripCartBar() {
  const cart = useTripCart()
  const { lang } = useLanguage()
  const count = cart.items.length
  if (!count) return null
  const vi = lang === 'vi'
  const label = vi ? 'Giỏ chuyến đi' : 'Trip cart'
  const status = cart.pending ? (vi ? 'Kiểm tra đơn' : 'Check order') : label
  const quantity = vi ? 'dịch vụ' : count === 1 ? 'service' : 'services'
  return <aside aria-label={label} className="ml-auto flex shrink-0 items-center gap-3">
    {cart.editing && <button type="button" onClick={() => cart.startEdit(null)}
      className="hidden min-h-11 items-center text-sm underline sm:inline-flex">
      {vi ? 'Huỷ sửa' : 'Cancel edit'}
    </button>}
    <Link to="/checkout" aria-label={vi ? 'Xem giỏ chuyến đi' : 'View trip cart'}
      className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-chili hover:underline">
      <ShoppingBag aria-hidden="true" size={19} weight="bold" />
      <span className={cart.pending ? 'text-xs' : 'hidden sm:inline'}>{status}</span>
      <span className="inline-flex min-h-6 min-w-6 items-center justify-center rounded-full bg-chili px-1.5 text-xs text-chili-ink">
        {count} <span className="sr-only">{quantity}</span>
      </span>
    </Link>
  </aside>
}
