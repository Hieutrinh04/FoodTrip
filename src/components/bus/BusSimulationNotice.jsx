export function SimulationBadge({ lang = 'vi' }) {
  return <span className="inline-flex rounded-full border border-lantern/40 bg-lantern/15 px-2.5 py-1 font-utility text-2xs font-bold text-ink">{lang === 'vi' ? 'FoodTrip · Giả lập' : 'FoodTrip · Simulation'}</span>
}

export default function BusSimulationNotice({ lang = 'vi' }) {
  return (
    <div className="mt-4 rounded-2xl border border-lantern/40 bg-lantern/10 p-4 text-sm">
      <SimulationBadge lang={lang} />
      <p className="mt-2 text-ink-muted">{lang === 'vi'
        ? 'Trải nghiệm đặt vé với nhà xe giả lập do FoodTrip tạo. Ghế và vé được lưu trong tài khoản, nhưng không có xe đón khách và không thu tiền thật. Các chuyến này luôn có nhãn “Giả lập”.'
        : 'Try booking with FoodTrip’s simulated operators. Seats and tickets are saved to your account, but there is no passenger transport or real payment. These departures are always labelled “Simulation”.'}</p>
    </div>
  )
}
