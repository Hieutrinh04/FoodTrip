import { useEffect, useId, useRef, useState } from 'react'
import { DotsThree, Trash } from '@phosphor-icons/react'
import { useLanguage } from '../../i18n/LanguageContext.jsx'
import { useTripCart } from '../checkout/tripCartStore.js'
import { useToast } from '../ui/Toast.jsx'

export default function ActivityBar({ children }) {
  const { lang } = useLanguage()
  const vi = lang === 'vi'
  const cart = useTripCart()
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const menu = useRef(null)
  const trigger = useRef(null)
  const panelId = useId()
  const count = cart.items.length

  useEffect(() => {
    if (!open) return
    function closeOutside(event) {
      if (!menu.current?.contains(event.target)) setOpen(false)
    }
    function escape(event) {
      if (event.key === 'Escape') {
        setOpen(false)
        trigger.current?.focus()
      }
    }
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('focusin', closeOutside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('focusin', closeOutside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  function endSession() {
    try {
      cart.endSession()
      toast.success({ vi: 'Đã kết thúc phiên thao tác và xoá bản nháp.', en: 'Activity ended and drafts cleared.' })
    } catch {
      toast.error({ vi: 'Hãy kiểm tra yêu cầu đặt chỗ đang gửi trước khi xoá phiên.', en: 'Check your pending booking before ending this session.' })
    }
  }

  return <div className="no-print border-b border-line bg-surface">
    <div className="mx-auto flex max-w-[1200px] items-center gap-2 px-3 sm:gap-4 sm:px-5 md:px-8">
      {children}
      <div ref={menu} className={`relative ${count ? 'border-l border-line pl-1' : 'ml-auto'}`}>
        <button type="button" ref={trigger} aria-label={vi ? 'Tuỳ chọn chuyến đi' : 'Trip options'}
          aria-expanded={open} aria-controls={open ? panelId : undefined} onClick={() => setOpen(!open)}
          className="flex size-11 items-center justify-center rounded-full text-ink-muted hover:bg-paper-2 hover:text-ink aria-expanded:bg-paper-2">
          <DotsThree size={24} weight="bold" aria-hidden="true" />
        </button>
        {open && <div id={panelId} className="absolute right-0 top-full z-40 w-72 max-w-[calc(100vw-32px)] rounded-xl border border-line bg-surface p-2 text-sm shadow-lifted">
          {!!count && <p role="status" className="px-3 py-2 text-ink-muted">
            {cart.pending
              ? (vi ? 'Mở giỏ để kiểm tra đơn đã gửi trước khi xoá phiên.' : 'Open your cart to check the submitted order first.')
              : (vi ? `${count} dịch vụ đã chọn · Chưa thanh toán` : `${count} selected · Unpaid`)}
          </p>}
          {cart.editing && <button type="button" className="min-h-11 w-full rounded-lg px-3 text-left hover:bg-paper-2 sm:hidden"
            onClick={() => { cart.startEdit(null); setOpen(false) }}>{vi ? 'Huỷ sửa' : 'Cancel edit'}</button>}
          <button type="button" disabled={!!cart.pending} onClick={endSession}
            className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left font-semibold text-chili hover:bg-paper-2 disabled:opacity-50">
            <Trash size={17} aria-hidden="true" />
            {count ? (vi ? 'Xoá giỏ và kết thúc phiên' : 'Clear cart and end session') : (vi ? 'Xoá phiên thao tác' : 'End activity session')}
          </button>
        </div>}
      </div>
    </div>
  </div>
}
