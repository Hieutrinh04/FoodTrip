// "Có lễ hội / chợ đêm gì ở Đà Lạt?" — answered from published food events
// (src/lib/foodEvents.js), not by the trained model: its label set stays as
// trained, and the chat recognises these questions itself, as it does dishes.

import { plain } from '../../supabase/functions/_shared/placeNames.js'
import { getCity } from '../data/destinations.js'
import { eventSchedule, eventTitle, listEvents, STATUS_LABEL, withStatus } from './foodEvents.js'

const EVENT_WORDS = /\b(le hoi|festival|cho dem|night market|pho di bo|walking street|su kien|events?|hoi cho|food fair|pho am thuc|hoi am thuc|tuan le am thuc)\b/
// Questions about the site's own bookings or tours are not event searches.
const NOT_EVENTS = /\b(dat phong|huy|hoan tien|thanh toan|don cua toi|tour cua toi|dang ky doi tac|hop tac)\b/

/** Whether a message asks which food events, markets or festivals are on. */
export const asksEvents = (message) => {
  const text = plain(message)
  return EVENT_WORDS.test(text) && !NOT_EVENTS.test(text)
}

/**
 * Published events in the trip's city, on now or coming. Asks for the city
 * when none is known (`need: 'dest'`); FoodTrip only lists its own cities.
 */
export async function eventsAnswer(trip, lang = 'vi', { list = listEvents, now = Date.now() } = {}) {
  const vi = lang === 'vi'
  const all = { to: '/su-kien', label: vi ? 'Tất cả sự kiện' : 'All events' }
  const city = trip?.cityId ? getCity(trip.cityId) : null
  if (!city) {
    if (trip?.destinationQuery) return { text: vi ? `FoodTrip chỉ đăng sự kiện ở các thành phố trong danh mục, chưa có ${trip.destinationQuery}.` : `FoodTrip lists events only in its own cities, not ${trip.destinationQuery} yet.`, links: [all] }
    return { text: vi ? 'Bạn muốn xem sự kiện ẩm thực ở thành phố nào?' : 'Which city should I look for food events in?', need: 'dest', links: [all] }
  }
  const here = { to: `/su-kien?city=${city.id}`, label: vi ? `Sự kiện ở ${city.name.vi}` : `Events in ${city.name.en}` }
  let rows
  try { rows = await list({ cityId: city.id }) } catch { return { text: vi ? 'Mình chưa tải được sự kiện lúc này, thử lại sau nhé.' : 'I could not load events right now — try again later.', links: [here] } }
  const coming = withStatus(rows, now).filter((e) => e.when.status !== 'past').slice(0, 3)
  if (!coming.length) return { text: vi ? `Chưa có sự kiện ẩm thực nào được đăng ở ${city.name.vi} trong thời gian tới.` : `No food events are posted in ${city.name.en} for the coming days.`, links: [here] }
  const lines = coming.map((e) => `• ${eventTitle(e, lang)} — ${eventSchedule(e, lang)} (${STATUS_LABEL[e.when.status][lang].toLowerCase()})`)
  return {
    text: [vi ? `Sự kiện ẩm thực ở ${city.name.vi} (do FoodTrip duyệt — kiểm tra trang chính thức trước khi đi):` : `Food events in ${city.name.en} (reviewed by FoodTrip — check the official page before you go):`, ...lines].join('\n'),
    links: [...coming.map((e) => ({ to: `/su-kien/${e.id}`, label: eventTitle(e, lang) })), here],
  }
}
