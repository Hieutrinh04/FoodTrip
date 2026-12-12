// The assistant's rule baseline: which intent a message has, from keywords.
// Used when the trained model (ml/assistant) is not deployed, answers too
// slowly or is unsure — and as the bar the model has to beat (see
// scripts/eval-assistant.js). Plain JS, shared by Deno, the browser and Node.

import { plain } from '../placeNames.js'
import { dishLedSearch, isDishExplanation, isAmbiguousDishSearch } from './dishRequest.js'

// Each intent's phrases (accents off) and how much one of them counts.
const PATTERNS = [
  ['booking_cancel_refund', 3, /\b(huy|hoan tien|hoan lai|refund|cancel|tra phong som|doi y)\b/],
  ['booking_payment', 3, /\b(thanh toan|chuyen khoan|chuyen tien|vnpay|sepay|quet ma|qr|tra tien|tien coc|dat coc|giu phong|het han thanh toan)\b/],
  ['booking_status', 2, /\b(don (cua toi|dat|phong)|tinh trang|trang thai|xac nhan chua|da xac nhan|kiem tra don|thong bao)\b/],
  ['booking_how', 2, /\b(khach san (?:o|tai|gan|nao)|dat phong|dat khach san|book|booking|dat cho o|dat homestay|o dau|khach san nao)\b/],
  ['tour_info', 3, /\b(tour|hdv|huong dan vien|tour guide|giu cho tour)\b/],
  ['share_video', 3, /\b(chia se (quan|video)|dan link|link tiktok|link youtube|video review|dang video|tiktok|youtube)\b/],
  ['saved_trips', 2, /\b(luu lich trinh|luu chuyen|chia se lich trinh|xuat (file|excel|pdf)|chuyen di cua toi|bat dau chuyen di|link lich trinh)\b/],
  ['reviews', 3, /\b(danh gia|review cho|viet nhan xet|cham diem khach san|nhan xet)\b/],
  ['account', 3, /\b(dang nhap|dang ky|tai khoan|mat khau|quen pass|doi pass|email xac nhan|log ?in|sign ?up)\b/],
  // The profile page: outweighs booking_how's generic "ở đâu" and place_info's "số điện thoại".
  ['account', 5, /\b(anh dai dien|hinh dai dien|avatar|anh ho so|thong tin ca nhan|ho so ca nhan|doi ho ten|doi ten|sua ten|ho ten cua (toi|minh)|so dien thoai cua (toi|minh)|cap nhat so dien thoai|doi so dien thoai|doi email|email dang nhap)\b/],
  // How the site works as a whole: the greeting introduces what FoodTrip does.
  ['greeting', 4, /\b((web|trang web|foodtrip|app) (nay )?(dung|xai|su dung) (the nao|sao|ra sao)|huong dan su dung|foodtrip (lam duoc gi|la gi)|web nay (lam duoc gi|de lam gi))\b/],
  ['partner', 4, /\b(hop tac|doi tac|duoc duyet|xet duyet|duyet ho so|dang ky (khach san|homestay|tour)|chu khach san|kinh doanh|dang ban phong|nha cung cap)\b/],
  ['contact_support', 2, /\b(lien he|hotline|ho tro|bao loi|gop y|cskh|cham soc khach hang)\b/],
  ['modify_plan', 3, /\b(doi (quan|cho|diem|gio|thu tu)|thay (quan|diem|cho)|them (1|mot|\d+) ngay|bot (1|mot|\d+) ngay|sua lich|chinh lich|bo diem|xoa diem)\b/],
  ['estimate_cost', 4, /\b(het bao nhieu|ton bao nhieu|chi phi|kinh phi|bao nhieu tien|co du khong|du khong|co du|co du khong|ton kem|du tru|mang bao nhieu|uoc tinh|tong cong)\b/],
  ['ask_weather', 4, /\b(thoi tiet|co mua|mua khong|mua nhieu|nang hay mua|lanh khong|nong khong|nhiet do|du bao|ao mua|troi (dep|mua|nang))\b/],
  ['place_info', 3, /\b(may gio mo cua|gio mo cua|mo cua (luc|may)|dia chi|so dien thoai|may sao|co dong khong|con mo khong|thong tin quan|co ngon khong)\b/],
  ['find_food', 2, /\b(an gi|quan (ngon|an|cafe|ca phe)|quan [a-z]+( [a-z]+)? ngon|[a-z]+ ngon (o|tai|nhat)|gan day|gan toi|goi y (vai |cac |mot so )?quan|tim quan|(?:liet ke|danh sach|de xuat|goi y) (?:cac |nhung |vai |mot so )?(?:quan|nha hang|cho an)|nha hang (ngon|o|tai)|o dau ngon|mon gi)\b/],
  ['plan_trip', 2, /\b(lich trinh|len lich|ke hoach|du lich|di choi|chuyen di|muon (di|ghe)|dinh di|tu van du lich|\d+\s*n\s*\d+\s*d|\d+\s*ngay|cuoi tuan|ngan sach|\d+\s*(trieu|tr|k)\b)/],
  ['greeting', 2, /^(xin chao|chao|hello|hi|alo|hey|chao ban|chao shop)\b/],
  ['thanks', 2, /\b(cam on|thank|thanks|tam biet|bye|ok cam on)\b/],
]

const ENGLISH = [
  ['plan_trip', /\b(plan|itinerary|\d+ days?|budget)\b/],
  ['estimate_cost', /\b(how much|cost|expenses|afford)\b/],
  ['ask_weather', /\b(weather|forecast|will it rain|temperature)\b/],
  ['find_food', /\b(what to eat|where to eat|good (?:food|pho|restaurants?)|find (?:food|restaurants?)|find (?!hotels?\b|tours?\b)\w+(?: \w+)? (?:in|near)|recommend (?:food|restaurants?))\b/],
  ['place_info', /\b(opening hours|when does .* open|address of|phone number)\b/],
  ['booking_status', /\b(status of my booking|my booking status)\b/],
  ['booking_cancel_refund', /\b(refund|cancel)\b/],
  ['booking_payment', /\b(pay|payment|transferred|transfer)\b/],
  ['tour_info', /\btour\b/],
  ['modify_plan', /\b(swap|replace|reorder|change a place)\b/],
  ['share_video', /\b(share a place|tiktok|facebook|youtube|video)\b/],
  ['partner', /\b(partner|tour operator)\b/],
  ['account', /\b(forgot password|reset (?:my )?password|delete my account|sign in|log in)\b/],
]

/** "địa chỉ ăn ngon" means recommendations; "địa chỉ Phở Thìn" means one place.
 * Interpret the food request as a phrase before scoring isolated words like địa chỉ.
 */
export function isFoodDiscovery(message) {
  if (isDishExplanation(message) || isAmbiguousDishSearch(message)) return false
  if (dishLedSearch(message)) return true
  const t = plain(message)
  // "An" alone also occurs in Hội An; require a food noun or eating phrase.
  const food = /\b(quan|nha hang|an (?:gi|uong|ngon|o dau)|cho an|am thuc|cafe|ca phe|food|restaurant|eat)\b/.test(t)
  if (/\b(len lich|lap (?:lich trinh|ke hoach)|tao lich trinh)\b/.test(t)) return false
  const collection = /\b(cac|nhung|vai|mot so|danh sach|liet ke|goi y|de xuat|recommend|list|suggest)\b/.test(t)
  const generic = /\b((?:dia chi|dia diem|diem|cho|quan|nha hang) (?:de |nen )?(?:an|am thuc|ngon)|an (?:gi|o dau|ngon|uong)|where to eat|quan nao|quan (?:duoi|tam|khoang|re)\b|(?:quan chay|ca phe|cafe|coffee|vegetarian restaurants?) (?:o|tai|in|near))\b/.test(t)
  const namedFact = /\b(dia chi (?:cua|chinh xac)|so dien thoai|gio mo cua|may gio|mo cua luc|co ngon khong|con mo khong|phone number|opening hours)\b/.test(t)
  return food && !namedFact && (collection || generic)
}

// Vietnamese letters with a diacritic: the message was typed with accents.
const ACCENTED = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i
const VI_WORD = (words) => new RegExp(`(?<![\\p{L}\\p{M}])(?:${words})(?![\\p{L}\\p{M}])`, 'u')
const CHANGE_VERB = VI_WORD('đổi|thay|bớt|thêm|bỏ (?:điểm|chùa|quán)')
const PLAN_STOP = VI_WORD('quán|điểm|chùa|ăn trưa|taxi|xe máy|khách sạn')

/**
 * A request to change a stop in the trip ("đổi quán khác", "bỏ chùa", "thêm
 * taxi"). Without accents "chưa thấy" reads as "chua thay" — *thay* (replace)
 * and *chùa* (pagoda) — so an accented message is read with its accents, and
 * an unaccented "chua thay" (not yet seen) is not a change.
 */
function changesAPlace(message, t) {
  const text = String(message ?? '').normalize('NFC').toLowerCase()
  if (ACCENTED.test(text)) return CHANGE_VERB.test(text) && PLAN_STOP.test(text)
  const s = t.replace(/\b(?:chua|khong|van chua) thay\b/g, ' ')
  return (/\b(?:doi|thay|bot|them)\b/.test(s) || /\bbo (?:diem|chua|quan)\b/.test(s)) && /\b(?:quan|diem|chua|an trua|taxi|xe may|khach san)\b/.test(s)
}

/**
 * @returns {{ intent: string, confidence: number, source: 'rules' }} — confidence
 *          is how far the best intent is ahead (0.3 when nothing matched).
 */
export function ruleIntent(message) {
  const t = plain(message)
  if (!t) return { intent: 'out_of_scope', confidence: 0.3, source: 'rules' }
  const score = {}
  for (const [intent, weight, re] of PATTERNS) {
    const hits = t.match(new RegExp(re.source, 'g'))?.length ?? 0
    if (hits) score[intent] = (score[intent] ?? 0) + weight * hits
  }
  for (const [intent, re] of ENGLISH) if (re.test(t)) score[intent] = Math.max(score[intent] ?? 0, intent === 'plan_trip' ? 2 : 4)
  if (isFoodDiscovery(message)) {
    score.find_food = Math.max(score.find_food ?? 0, 4)
    // A list of food addresses is a search, not a request to name one restaurant.
    delete score.place_info
    if (!/\b(khach san|homestay|dat phong|hotel|booking)\b/.test(t)) delete score.booking_how
  }
  // A dish definition is not the generic "món gì" discovery request.
  if (isDishExplanation(message) || isAmbiguousDishSearch(message)) delete score.find_food
  // A question about money while planning ("lịch trình 3 triệu") is planning, not payment.
  if (score.plan_trip && score.booking_payment && !/thanh toan|chuyen khoan|vnpay|sepay/.test(t)) delete score.booking_payment
  // Paying for a tour is about tours (they are not paid on the site), not room payment.
  if (score.tour_info && score.booking_payment && !/phong|khach san|homestay/.test(t)) delete score.booking_payment
  // Feature questions outrank isolated nouns ("tour", "lịch trình", "địa chỉ").
  // Match actions and their objects; do not learn individual evaluation sentences.
  const feature = (intent) => { score[intent] = Math.max(score[intent] ?? 0, 7) }
  if (/\b(khach san|homestay|hotel)\b/.test(t) && /\b(tham khao|khong dat duoc|tim khach san)\b/.test(t)) feature('booking_how')
  if (/\b(?:don (?:dat phong|cua (?:toi|minh))|tour (?:da dat|roi))\b/.test(t) && /\b(xem|nam o dau|tinh trang|trang thai|sao .*bi huy)\b/.test(t)) feature('booking_status')
  if (/\b(?:dat tour roi|xem lai tour da dat)\b/.test(t)) feature('booking_status')
  if (/\b(?:lich trinh|chuyen di)\b/.test(t) && /\b(?:gui|chia se|xuat|da luu|luu dau|minh luu)\b/.test(t)) feature('saved_trips')
  if (/\b(?:theo doi|chia se) vi tri\b/.test(t) && /\b(?:nhau|nhom|ban be)\b/.test(t)) feature('saved_trips')
  if (!score.booking_payment && /\b(?:bao loi|web bi loi|khong load duoc|khong tai duoc|gap nhan vien|noi chuyen voi nhan vien)\b/.test(t)) feature('contact_support')
  if (!score.booking_payment && /\b(?:thong tin|dia chi)\b.*\b(?:sai|khong dung)\b/.test(t)) feature('contact_support')
  if (!score.partner && !/\bdoi (?:tac|tien)\b/.test(t) && changesAPlace(message, t)) feature('modify_plan')
  if (/\b(?:sang|toi|trua) ngay \d+\b/.test(t) && /\b(?:cho minh|doi|them)\b/.test(t)) feature('modify_plan')
  if (!score.modify_plan && /\b(?:quan .+ nao ngon|an o dau|co gi an (?:khuya|toi|sang))\b/.test(t) && !score.ask_weather && !score.booking_cancel_refund) feature('find_food')
  const ranked = Object.entries(score).sort((a, b) => b[1] - a[1])
  if (!ranked.length) return { intent: 'out_of_scope', confidence: 0.3, source: 'rules' }
  const [best, top] = ranked[0]
  const second = ranked[1]?.[1] ?? 0
  return { intent: best, confidence: Math.min(0.95, 0.5 + (top - second) / (top + 2)), source: 'rules' }
}
