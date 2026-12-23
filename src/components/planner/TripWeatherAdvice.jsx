import { useEffect, useMemo, useState } from 'react'
import { ArrowSquareOut, CalendarBlank, Cloud, CloudRain, CloudSun, CloudLightning, Drop, Info, ShieldWarning, Sun, Warning, Wind } from '@phosphor-icons/react'
import { fetchTripWeather, seasonalTravelRisk, summarizeTripWeather, weatherKind } from '../../lib/tripWeather.js'

const C = {
  vi: {
    title: 'Thời tiết trong chuyến đi',
    loading: 'Đang lấy dự báo mới nhất…',
    unavailable: 'Chưa lấy được dự báo lúc này. Bạn vẫn có thể xem khuyến nghị theo mùa bên dưới.',
    tooFar: 'Ngày đi còn ngoài phạm vi dự báo 16 ngày. FoodTrip chỉ đánh giá theo mùa và sẽ có dự báo chính xác hơn khi gần ngày khởi hành.',
    noLocation: 'Chưa xác định được tâm điểm đến để lấy dự báo.',
    stormHigh: 'Chuyến đi rơi vào giai đoạn cao điểm mùa bão của khu vực.',
    stormMedium: 'Thời gian này nằm trong mùa có thể xuất hiện bão hoặc áp thấp nhiệt đới.',
    noStormSeason: 'Không nằm trong mùa bão điển hình của khu vực.',
    stormDisclaimer: 'Đây là đánh giá rủi ro theo mùa, không khẳng định sẽ có bão vào ngày đi.',
    rainSeason: 'Đang trong mùa mưa', drySeason: 'Ngoài mùa mưa chính',
    forecastGood: 'Thời tiết nhìn chung thuận lợi cho lịch trình.',
    forecastRain: (n, total) => `Có khả năng mưa trong ${n}/${total} ngày có dự báo.`,
    forecastSevere: (n) => `${n} ngày có dấu hiệu mưa dông, mưa lớn hoặc gió giật mạnh.`,
    partial: (n, total) => `Hiện mới có dự báo cho ${n}/${total} ngày của chuyến đi.`,
    adviceTitle: 'Gợi ý cho bạn',
    severeAdvice: 'Ưu tiên lịch trình linh hoạt, chuẩn bị điểm tham quan trong nhà và tránh hoạt động biển khi có cảnh báo gió mạnh.',
    rainAdvice: 'Mang áo mưa gọn nhẹ, giày chống trượt và chừa thêm thời gian di chuyển.',
    sunAdvice: 'Chuẩn bị nước uống, kem chống nắng và tránh hoạt động ngoài trời giữa trưa.',
    stormAdvice: 'Nên chọn phòng/vé có thể hoàn huỷ và kiểm tra bản tin chính thức trước ngày đi 3–5 ngày.',
    refreshAdvice: 'Hãy mở lại lịch trình khi còn dưới 16 ngày để nhận dự báo từng ngày.',
    source: 'Dữ liệu dự báo: Open-Meteo', official: 'Kiểm tra cảnh báo bão chính thức',
    rainChance: (n) => `${Math.round(n)}% mưa`, gust: (n) => `Gió giật ${Math.round(n)} km/h`,
    sunny: 'Nắng', partlyCloudy: 'Ít mây', cloudy: 'Nhiều mây', rain: 'Mưa', storm: 'Mưa dông',
  },
  en: {
    title: 'Weather during your trip', loading: 'Fetching the latest forecast…',
    unavailable: 'The forecast is unavailable right now. Seasonal guidance is still shown below.',
    tooFar: 'The trip is beyond the 16-day forecast window. FoodTrip is showing seasonal risk only and can provide a more precise forecast closer to departure.',
    noLocation: 'The destination centre could not be located for a forecast.',
    stormHigh: 'Your trip falls in this region’s peak tropical-storm season.',
    stormMedium: 'These dates fall in a season when tropical storms may occur.',
    noStormSeason: 'These dates are outside the region’s typical tropical-storm season.',
    stormDisclaimer: 'This is seasonal risk guidance and does not mean a storm will occur on your dates.',
    rainSeason: 'Rainy season', drySeason: 'Outside the main rainy season',
    forecastGood: 'The forecast generally looks suitable for the itinerary.',
    forecastRain: (n, total) => `Rain is possible on ${n} of ${total} forecast days.`,
    forecastSevere: (n) => `${n} day(s) show thunderstorms, heavy rain or strong gusts.`,
    partial: (n, total) => `A forecast is currently available for ${n} of ${total} trip days.`,
    adviceTitle: 'Suggestions',
    severeAdvice: 'Keep the plan flexible, prepare indoor alternatives and avoid sea activities when strong-wind warnings are active.',
    rainAdvice: 'Pack a light raincoat and non-slip shoes, and allow extra travel time.',
    sunAdvice: 'Bring water and sunscreen, and avoid long outdoor activities around midday.',
    stormAdvice: 'Choose refundable bookings and check official warnings 3–5 days before departure.',
    refreshAdvice: 'Open the itinerary again within 16 days of departure for a daily forecast.',
    source: 'Forecast data: Open-Meteo', official: 'Check official storm warnings',
    rainChance: (n) => `${Math.round(n)}% rain`, gust: (n) => `Gusts ${Math.round(n)} km/h`,
    sunny: 'Sunny', partlyCloudy: 'Partly cloudy', cloudy: 'Cloudy', rain: 'Rain', storm: 'Thunderstorms',
  },
}

const weatherIcons = {
  sunny: Sun, partlyCloudy: CloudSun, cloudy: Cloud, rain: CloudRain, storm: CloudLightning,
}

function ForecastDay({ day, lang }) {
  const c = C[lang]
  const kind = day.weatherCode == null ? null : weatherKind(day.weatherCode)
  const Icon = weatherIcons[kind] ?? CalendarBlank
  const tone = kind === 'storm' ? 'text-chili' : kind === 'sunny' ? 'text-lantern'
    : kind === 'rain' ? 'text-sky-700 dark:text-sky-300' : 'text-herb'
  const date = new Date(day.date + 'T12:00:00')
  const temperatures = [day.temperatureMin, day.temperatureMax].filter(Number.isFinite).map(Math.round)
  return (
    <article className="min-w-0 rounded-xl border border-line bg-paper/50 p-3 sm:p-4">
      <time dateTime={day.date} className="block text-sm font-bold">
        {date.toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-GB', {weekday:'short', day:'2-digit', month:'2-digit'})}
      </time>
      <div className="my-2 flex flex-wrap items-center gap-x-3 gap-y-1">
        <Icon className={tone} weight="duotone" size={34} aria-hidden />
        <div>
          {temperatures.length > 0 && <p className="text-lg font-bold leading-tight tabular-nums sm:text-xl">{temperatures.join('–')}°C</p>}
          {kind && <p className="text-sm font-semibold text-ink-muted">{c[kind]}</p>}
        </div>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold tabular-nums">
        {day.precipitationProbability != null && <span className="inline-flex items-center gap-1.5">
          <Drop size={16} weight="duotone" className="shrink-0 text-herb" aria-hidden />{c.rainChance(day.precipitationProbability)}
        </span>}
        {day.windGustMax >= 35 && <span className="inline-flex items-center gap-1.5 text-chili">
          <Wind size={16} className="shrink-0" aria-hidden />{c.gust(day.windGustMax)}
        </span>}
      </div>
    </article>
  )
}

export default function TripWeatherAdvice({ cityId, location, startDate, duration, lang = 'vi' }) {
  const c = C[lang]
  const [expanded, setExpanded] = useState(false)
  const [status, setStatus] = useState('loading')
  const [forecast, setForecast] = useState({ kind: 'seasonal', days: [] })
  const seasonal = useMemo(
    () => seasonalTravelRisk({ cityId, location, startDate, duration }),
    [cityId, duration, location, startDate],
  )

  useEffect(() => {
    setExpanded(false)
    setForecast({ kind: 'seasonal', days: [] })
    if (!location || !startDate) {
      setStatus('no-location')
      return
    }
    setStatus('loading')
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      fetchTripWeather({ location, startDate, duration, signal: controller.signal })
        .then((result) => {
          if (controller.signal.aborted) return
          if (result.kind === 'forecast' && !result.days.length) { setStatus('error'); return }
          setForecast(result)
          setStatus(result.kind === 'forecast' ? 'ready' : 'seasonal')
        })
        .catch((error) => {
          if (error.name !== 'AbortError') setStatus('error')
        })
    }, 250)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [duration, location, startDate])

  const days = forecast.days
  const summary = summarizeTripWeather(days)
  const visibleDays = expanded || days.length <= 5 ? days : days.slice(0, 4)
  const advice = []
  if (seasonal.inStormSeason) advice.push(c.stormAdvice)
  if (summary.severeDays) advice.push(c.severeAdvice)
  else if (summary.rainyDays) advice.push(c.rainAdvice)
  else if (summary.sunnyDays) advice.push(c.sunAdvice)
  if (status === 'seasonal' || (status === 'ready' && forecast.days.length < duration)) advice.push(c.refreshAdvice)

  const stormText = seasonal.inPeakStormSeason ? c.stormHigh : seasonal.inStormSeason ? c.stormMedium : c.noStormSeason
  const stormClass = seasonal.inPeakStormSeason ? 'border-chili/40 bg-chili/5 text-chili' : seasonal.inStormSeason ? 'border-lantern/40 bg-lantern/10 text-ink' : 'border-herb/30 bg-herb/5 text-herb'

  return (
    <section className="rounded-2xl border border-line bg-surface font-display" aria-label={c.title} aria-live="polite">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-t-2xl border-b border-line bg-herb/5 p-4 sm:px-6">
        <h3 className="flex items-center gap-2 text-lg font-bold sm:text-xl">
          <CloudSun size={26} weight="duotone" className="shrink-0 text-herb" aria-hidden />{c.title}
        </h3>
        {days.length > 0 && <span className="inline-flex items-center gap-1.5 rounded-full bg-herb/10 px-3 py-1.5 text-sm font-semibold text-herb">
          <CalendarBlank size={16} aria-hidden />{lang === 'vi' ? 'Dự báo' : 'Forecast'} {days.length}/{duration} {lang === 'vi' ? 'ngày' : 'days'}
        </span>}
      </div>
      <div className="p-4 sm:px-6 sm:py-5">
      {status === 'loading' && <p className="flex items-center gap-2 text-sm text-ink-muted"><span className="h-4 w-4 animate-spin rounded-full border-2 border-line-strong border-t-chili" /> {c.loading}</p>}
      {status === 'error' && <p className="flex items-start gap-2 text-sm text-ink-muted"><Warning size={16} className="mt-0.5 shrink-0" /> {c.unavailable}</p>}
      {status === 'seasonal' && <p className="flex items-start gap-2 text-sm text-ink-muted"><CalendarBlank size={16} className="mt-0.5 shrink-0" /> {c.tooFar}</p>}
      {status === 'no-location' && <p className="text-sm text-ink-muted">{c.noLocation}</p>}

      {forecast.days.length > 0 && (
        <>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,7.5rem),1fr))] gap-2 sm:grid-cols-[repeat(auto-fit,minmax(185px,1fr))] sm:gap-3">
            {visibleDays.map(day => <ForecastDay key={day.date} day={day} lang={lang} />)}
          </div>
          {days.length > 5 && <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}
            className="mt-2 min-h-11 rounded-full border border-line-strong px-4 text-sm font-semibold hover:text-chili">
            {expanded ? (lang === 'vi' ? 'Thu gọn' : 'Show less') : (lang === 'vi' ? 'Xem thêm ' + (days.length - 4) + ' ngày' : 'Show ' + (days.length - 4) + ' more days')}
          </button>}
          <div className="mt-3 flex items-start gap-2 text-sm font-semibold">
            {summary.severeDays ? <ShieldWarning size={17} className="mt-0.5 shrink-0 text-chili" /> : summary.rainyDays ? <CloudRain size={17} className="mt-0.5 shrink-0 text-lantern" /> : <Sun size={17} className="mt-0.5 shrink-0 text-herb" />}
            <span>{summary.severeDays ? c.forecastSevere(summary.severeDays) : summary.rainyDays ? c.forecastRain(summary.rainyDays, summary.totalDays) : c.forecastGood}</span>
          </div>
          {forecast.days.length < duration && <p className="mt-2 text-sm text-ink-muted">{c.partial(forecast.days.length, duration)}</p>}
        </>
      )}

      <div className={'mt-4 grid gap-3 ' + (advice.length ? 'md:grid-cols-2' : '')}>
      <div className={'rounded-xl border p-4 ' + stormClass}>
        <div className="flex items-start gap-2 text-sm font-semibold"><ShieldWarning size={17} className="mt-0.5 shrink-0" /> {stormText}</div>
        <p className="mt-1 pl-6 text-sm leading-relaxed text-ink-muted">{seasonal.inRainSeason ? c.rainSeason : c.drySeason} · {c.stormDisclaimer}</p>
      </div>

      {advice.length > 0 && (
        <div className="rounded-xl border border-line bg-paper/40 p-4">
          <div className="mb-1 flex items-center gap-2 text-sm font-bold"><Info className="text-herb" size={17} /> {c.adviceTitle}</div>
          <ul className="space-y-1.5 pl-5 text-sm leading-relaxed text-ink-muted">
            {advice.map((item) => <li key={item} className="list-disc">{item}</li>)}
          </ul>
        </div>
      )}

      </div>
      </div>
      <div className="flex flex-wrap justify-between gap-x-4 border-t border-line px-4 py-1 text-sm font-semibold sm:px-6">
        <a href="https://open-meteo.com/en/docs" target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1.5 text-ink-muted hover:text-chili">{c.source} <ArrowSquareOut size={15} className="shrink-0" /></a>
        <a href="https://nchmf.gov.vn/" target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1.5 text-ink-muted hover:text-chili">{c.official} <ArrowSquareOut size={15} className="shrink-0" /></a>
      </div>
    </section>
  )
}
