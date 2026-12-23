import { SpeakerHigh, SpeakerSlash } from '@phosphor-icons/react'
import { PERIODS, WEATHER } from '../../lib/walkEnvironment.js'
import { WALK_QUALITY } from '../../lib/walkControls.js'

const TEXT = {
  vi: { title: 'Không gian tham quan', simulated: 'Bối cảnh mô phỏng, bạn có thể đổi bất cứ lúc nào.', light: 'Ánh sáng', weather: 'Thời tiết',
    auto: 'Theo giao diện', day: 'Ban ngày', sunset: 'Hoàng hôn', night: 'Ban đêm', clear: 'Trời quang', rain: 'Mưa nhẹ', mist: 'Sương mù',
    on: 'Bật âm thanh', off: 'Tắt âm thanh', volume: 'Âm lượng môi trường', optIn: 'Gió, nước và hoạt động có hướng trái/phải khi dùng tai nghe. Có tiếng mưa dưới mái, bước chân trên nền ướt; âm thanh tạm dừng khi ẩn trang.',
    quality: 'Chất lượng hình ảnh', qualityOptions: { auto: 'Tự động', smooth: 'Ưu tiên mượt', sharp: 'Ưu tiên chi tiết' }, qualityHint: 'Ưu tiên mượt giảm bóng đổ và tự hạ độ phân giải cảnh khi khung hình chậm.',
    reduced: 'Đang giảm chuyển động: giữ ánh sáng và sương, tắt hạt mưa và chuyển động mây.', error: 'Chưa bật được âm thanh trên trình duyệt này. Bạn có thể thử lại.' },
  en: { title: 'Tour atmosphere', simulated: 'Simulated conditions. Change them at any time.', light: 'Lighting', weather: 'Weather',
    auto: 'Match appearance', day: 'Daytime', sunset: 'Sunset', night: 'Night', clear: 'Clear skies', rain: 'Light rain', mist: 'Mist',
    on: 'Enable sound', off: 'Mute sound', volume: 'Ambient volume', optIn: 'Headphones reveal wind, water and activity directions. Hear sheltered rain and wet footsteps; sound pauses when the page is hidden.',
    quality: 'Image quality', qualityOptions: { auto: 'Automatic', smooth: 'Prefer smoothness', sharp: 'Prefer detail' }, qualityHint: 'Prefer smoothness reduces shadows and adapts scene resolution when frames remain slow.',
    reduced: 'Reduced motion: lighting and mist remain; raindrops and cloud motion are off.', error: 'Could not enable sound in this browser. You can try again.' },
}

export default function EnvironmentPanel({ environment, lang, motion, showFps, toggleFps }) {
  const c = TEXT[lang], a = environment
  return <>
    <h2 className="text-lg font-bold">{c.title}</h2>
    <p className="mt-1 text-xs text-ink-muted">{c.simulated}</p>
    <label className="mt-4 block text-xs font-bold">{c.light}
      <select aria-label={c.light} value={a.period} onChange={(e) => a.setPeriod(e.target.value)} className="mt-1 block w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm">
        {PERIODS.map((value) => <option key={value} value={value}>{c[value]}</option>)}
      </select>
    </label>
    <label className="mt-3 block text-xs font-bold">{c.weather}
      <select aria-label={c.weather} value={a.weather} onChange={(e) => a.setWeather(e.target.value)} className="mt-1 block w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm">
        {WEATHER.map((value) => <option key={value} value={value}>{c[value]}</option>)}
      </select>
    </label>
    <label className="mt-3 block text-xs font-bold">{c.quality}
      <select aria-label={c.quality} value={a.quality} onChange={(e) => a.setQuality(e.target.value)} className="mt-1 block w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm">
        {WALK_QUALITY.map((value) => <option key={value} value={value}>{c.qualityOptions[value]}</option>)}
      </select>
    </label>
    <p className="mt-1 text-xs text-ink-muted">{c.qualityHint}</p>
    <label className="mt-3 flex min-h-11 items-center gap-2 text-sm">
      <input type="checkbox" className="size-4 accent-herb" checked={showFps} onChange={toggleFps} />
      {lang==='vi'?'Hiện FPS khi xem toàn cảnh':'Show FPS in aerial view'}
    </label>
    <button type="button" aria-pressed={a.enabled} onClick={a.toggleSound} className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-line bg-ink px-3 py-2.5 text-sm font-bold text-paper">
      {a.enabled ? <SpeakerHigh size={18} /> : <SpeakerSlash size={18} />}{a.enabled ? c.off : c.on}
    </button>
    <label className="mt-3 block text-xs font-bold">{c.volume} <span className="float-right font-utility">{Math.round(a.volume * 100)}%</span>
      <input type="range" min="0" max="100" step="1" value={Math.round(a.volume * 100)} onChange={(e) => a.setVolume(Number(e.target.value) / 100)} className="mt-2 block w-full accent-chili" />
    </label>
    <p className="mt-2 text-xs leading-relaxed text-ink-muted">{c.optIn}</p>
    {!motion && <p className="mt-3 rounded-xl bg-paper-2 p-2 text-xs text-ink-muted">{c.reduced}</p>}
    {a.audioError && <p role="alert" className="mt-2 text-xs text-chili">{c.error}</p>}
  </>
}
