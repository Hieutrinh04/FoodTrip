export function SimulationBadge({ lang = 'vi' }) {
  return <span className="inline-flex rounded-full border border-lantern/40 bg-lantern/15 px-2.5 py-1 font-utility text-2xs font-bold text-ink">{lang === 'vi' ? 'FoodTrip · Giả lập' : 'FoodTrip · Simulation'}</span>
}

export default function BusSimulationNotice({ lang = 'vi' }) {
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-lantern/40 bg-lantern/10 p-3 text-sm">
      <SimulationBadge lang={lang} />
      <p className="min-w-0 flex-[1_1_28rem] text-ink-muted">{lang === 'vi'
        ? 'Chuyến mô phỏng không có xe đón. Nếu thanh toán qua QR, bạn sẽ chuyển tiền thật. Hãy kiểm tra số tiền trước khi chuyển.'
        : 'Simulated trips have no pickup. QR payments transfer real money. Check the amount before paying.'}</p>
    </div>
  )
}
