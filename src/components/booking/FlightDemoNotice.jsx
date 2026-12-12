export default function FlightDemoNotice({ lang = 'vi' }) {
  return <p className="rounded-xl border border-lantern/40 bg-lantern/10 p-4 text-sm" data-testid="flight-demo-notice">{lang === 'vi'
    ? 'MÁY BAY DEMO · FoodTrip Air Demo là hãng giả lập. Chuyến bay, giá, ghế và thanh toán chỉ để thử nghiệm; không có chuyến bay thật, không xuất vé hàng không và không thu tiền ngân hàng.'
    : 'DEMO FLIGHTS · FoodTrip Air Demo is fictional. Flights, fares, seats and payments are for testing only. No real flight, airline ticket or bank charge is provided.'}</p>
}
