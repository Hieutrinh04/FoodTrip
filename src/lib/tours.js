import { supabase } from './supabaseClient.js'
import { templateDetails } from '../data/tourTemplates.js'
import { announceBookingChange } from './bookingChanges.js'

const bookingWrites=new Set(['tour_reserve','tour_reserve_party','tour_reserve_party_with_payment','tour_set_reservation','tour_choose_payment','tour_set_refund_account','tour_confirm_direct_payment','admin_complete_tour_refund_checked'])

export async function tourRpc(name, args = {}) {
  if (!supabase) throw new Error('no-supabase')
  const { data, error } = await supabase.rpc(name, args)
  if (error) throw error
  if(bookingWrites.has(name)||(name==='tour_request_for_key'&&data))announceBookingChange()
  return data
}
export async function tourRows(table) {
  if (!supabase) throw new Error('no-supabase')
  const rows=[]
  for(let offset=0;;offset+=500){
    const {data,error}=await supabase.from(table).select('*').order(['tour_members','tour_operator_payouts'].includes(table)?'operator_id':'id').range(offset,offset+499)
    if(error)throw error
    rows.push(...data)
    if(data.length<500)return rows
  }
}
export const TOUR_STATUS = {
  requested: { vi: 'Chờ đối tác xác nhận', en: 'Awaiting operator' },
  confirmed: { vi: 'Đã xác nhận chỗ', en: 'Confirmed' },
  cancelled: { vi: 'Đã hủy', en: 'Cancelled' },
  completed: { vi: 'Đã hoàn thành', en: 'Completed' },
}
export const tourStatusLabel = (status, lang = 'vi') => TOUR_STATUS[status]?.[lang] ?? status
export const tourMoney = (n) => Number(n).toLocaleString('vi-VN') + 'đ'
export const tourDate = (s, lang = 'vi') => new Date(s).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-GB', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' })

const TOUR_ERRORS = {
  'payment-in-progress': ['Đơn đã nhận một phần tiền chuyển khoản. Hãy hoàn tất hoặc liên hệ hỗ trợ đối chiếu trước khi đổi cách trả tiền.', 'A partial bank transfer was received. Complete payment or contact support before changing payment method.'],
  'request-key-conflict': ['Yêu cầu đã được lưu với thông tin khác. Kiểm tra Đặt chỗ của tôi trước khi gửi lại.', 'This request was saved with different details. Check My bookings before retrying.'],
  'refund-changed': ['Khoản hoàn hoặc tài khoản nhận vừa thay đổi. Vui lòng kiểm tra lại.', 'The refund or receiving account changed. Please review it again.'],
  'invalid-schedule': ['Kiểm tra giờ chạy, ngày trong tuần, thời lượng, số chỗ, giá và khoảng duy trì lịch.', 'Check the time, weekdays, duration, capacity, fare and scheduling window.'],
  'payment-method-unavailable': ['Đơn vị tour không nhận cách thanh toán này. Hãy chọn cách còn lại.', 'The operator does not take that way of paying. Choose the other one.'],
  'payment-locked': ['Đơn đã thanh toán hoặc đã kết thúc nên không đổi được cách thanh toán.', 'Paid or closed — the way of paying can no longer change.'],
  'payment-option-required': ['Cần bật ít nhất một cách thanh toán.', 'Keep at least one way to pay.'],
  'PGRST202': ['Tính năng tour đang chờ kích hoạt trên hệ thống. Bạn vẫn có thể sử dụng lịch trình tự túc.', 'Tours are not switched on yet. You can still plan the trip on your own.'],
  '42P01': ['Cổng tour chưa được kích hoạt trên cơ sở dữ liệu. Vui lòng liên hệ quản trị viên.', 'The tour portal is not set up in the database yet. Please contact an administrator.'],
  '23505': ['Yêu cầu hoặc thành viên đã tồn tại. Kiểm tra danh sách trước khi gửi lại.', 'That request or member already exists. Check the list before sending again.'],
  'operator-suspended': ['Đơn vị đang bị FoodTrip tạm khoá nên chưa công bố được tour. Liên hệ FoodTrip để được mở lại.', 'FoodTrip has suspended this operator, so tours cannot be published. Contact FoodTrip to be restored.'],
  'tour-sold-out': ['Chuyến này vừa hết chỗ. Hãy tải lại danh sách.', 'This departure just sold out. Reload the list.'],
  'price-changed': ['Giá đã thay đổi. Hãy tải lại trước khi đặt.', 'The price changed. Reload before reserving.'],
  'invalid-seats': ['Cần ít nhất 1 người lớn và tối đa 20 người (người lớn + trẻ em).', 'At least 1 adult and at most 20 people (adults + children).'],
  'too-many-infants': ['Mỗi người lớn chỉ kèm tối đa 1 em bé miễn phí.', 'At most one free infant per adult.'],
  'lodging-required': ['Hãy chọn hạng lưu trú.', 'Choose a lodging standard.'],
  'lodging-unavailable': ['Tour này không có lựa chọn lưu trú / phòng đơn.', 'This tour has no lodging choice or single rooms.'],
  'invalid-single-rooms': ['Số phòng đơn không được nhiều hơn số người lớn.', 'Single rooms cannot exceed the number of adults.'],
  'invalid-child-ages': ['Tuổi trẻ em "từ" phải nhỏ hơn hoặc bằng "đến".', 'The child age range is reversed.'],
  'departure-unavailable': ['Chuyến này không còn nhận yêu cầu đặt chỗ.', 'This departure no longer takes reservations.'],
  'account-not-found': ['Email này chưa có tài khoản FoodTrip.', 'There is no FoodTrip account with this email.'],
  'owners-only': ['Chỉ chủ đơn vị được thêm thành viên.', 'Only the owner can add members.'],
  'not-your-operator': ['Bạn không có quyền quản lý đơn vị này hoặc đơn vị chưa được duyệt.', 'You cannot manage this operator, or it is not approved yet.'],
  'note-required': ['Vui lòng ghi lý do hủy cho khách.', 'Please give the guest a reason.'],
  'transition-not-allowed': ['Không thể đổi trạng thái này hoặc đã quá thời hạn.', 'That status change is not allowed, or it is too late.'],
  'invalid-photo-type': ['Chỉ nhận ảnh JPG, PNG hoặc WebP.', 'Only JPG, PNG or WebP photos.'],
  'photo-too-large': ['Ảnh tối đa 3 MB.', 'Photos are limited to 3 MB.'],
  'terms-required': ['Hãy đồng ý điều khoản đối tác tour.', 'Please accept the tour partner terms.'],
  'cities-required': ['Chọn ít nhất một tỉnh / thành phố hoạt động.', 'Choose at least one city you operate in.'],
  'tour-incomplete': ['Tour chưa đủ thông tin để công bố — hoàn thành các mục còn trống trong danh sách kiểm tra.', 'The tour is not ready to publish — complete the open items on the checklist.'],
  'invalid-photo-url': ['Ảnh phải là đường dẫn https hoặc được tải lên từ máy.', 'Photos must be an https link or uploaded from your device.'],
  'tour-not-found': ['Tour này không còn mở bán.', 'This tour is no longer on sale.'],
  'invalid-dates': ['Ngày khởi hành phải ở tương lai, ngày kết thúc phải sau khởi hành; mở hằng ngày tối đa 92 ngày một lần.', 'The start must be in the future and the end after the start; daily openings cover up to 92 days.'],
  'unpublish-before-edit': ['Hãy ẩn tour trước khi sửa thông tin cơ bản.', 'Unpublish the tour before editing its basics.'],
  'tour-has-reservations': ['Tour đã có lịch sử đặt chỗ. Hãy tạo tour mới để giữ nguyên thông tin của đơn cũ.', 'This tour has reservations. Create a new tour so past bookings keep their details.'],
  'departure-dates-locked': ['Lịch khởi hành đã có đơn đặt nên không thể đổi giờ. Hãy tạo lịch khởi hành khác.', 'This departure has bookings, so its times cannot change. Create another departure.'],
  'capacity-below-reserved': ['Số chỗ mới không được thấp hơn số chỗ khách đã giữ.', 'Capacity cannot go below the seats already reserved.'],
  'paid-cancel-too-late': ['Tour đã thanh toán chỉ huỷ trực tuyến được trước giờ khởi hành 48 giờ. Hãy liên hệ đơn vị tour.', 'A paid tour can only be cancelled online up to 48 hours before it starts. Please contact the operator.'],
  'refund-account-required': ['Nhập ngân hàng, số tài khoản (6–20 chữ số) và tên chủ tài khoản để nhận hoàn tiền.', 'Enter the bank, account number (6–20 digits) and holder to receive the refund.'],
  'no-pending-refund': ['Không có khoản hoàn tiền nào đang chờ cho đơn này.', 'There is no refund waiting for this reservation.'],
}

// ---- paying for a tour (supabase/migrations/20261119090000_tour_payments.sql) ----

/** Hours before the start up to which a paid tour can be cancelled online for a full refund. */
export const PAID_CANCEL_HOURS = 48

/** The operator has confirmed the seats and nothing has been paid yet. */
export const tourCanPay = (r, now = new Date()) =>
  r?.status === 'confirmed' && (r.payment_status ?? 'unpaid') === 'unpaid' && new Date(r.starts_at) > now

/** 'none' | 'free' (cancel without money involved) | 'refund' (paid, full refund) | 'too-late' (paid, contact the operator). */
export function tourCancelMode(r, now = new Date()) {
  if (!['requested', 'confirmed'].includes(r?.status) || !(new Date(r.starts_at) > now)) return 'none'
  if (r.payment_status !== 'paid') return 'free'
  return new Date(r.starts_at).getTime() - now.getTime() >= PAID_CANCEL_HOURS * 3600 * 1000 ? 'refund' : 'too-late'
}

const PAYMENT_LABEL = {
  unpaid: ['Chưa thanh toán', 'Not paid'],
  paid: ['Đã thanh toán', 'Paid'],
  refunded: ['Đã hoàn tiền', 'Refunded'],
  'refund-pending': ['Đang chờ hoàn tiền', 'Refund pending'],
}

/** The payment state a traveller or operator should see for a reservation. */
export function tourPaymentLabel(r, lang = 'vi') {
  const key = r?.refund_status === 'pending' ? 'refund-pending' : (r?.payment_status ?? 'unpaid')
  return PAYMENT_LABEL[key]?.[lang === 'vi' ? 0 : 1] ?? key
}

/**
 * How a departure may be paid, from the catalogue: { online, direct } — online
 * through FoodTrip once the operator confirms, or directly to the operator.
 * Null when the row predates the choice (it then follows the operator).
 */
export function tourPayOptions(tour) {
  const p = tour?.payment
  if (!p || typeof p !== 'object') return null
  return { online: p.online === true, direct: p.direct === true || p.online !== true }
}

/** The way to record for a tour given the traveller's pick: theirs if the operator offers it, else the one it does. */
export function tourPayMethodFor(tour, choice) {
  const options = tourPayOptions(tour)
  if (!options) return null
  if (options[choice]) return choice
  return options.online ? 'online' : 'direct'
}

/** Records how the traveller pays a reservation (while nothing is paid yet). */
export function chooseTourPayment(id, method) {
  return tourRpc('tour_choose_payment', { p_reservation: id, p_method: method })
}

/** Cancels a paid reservation; the refund goes to the account given. */
export function cancelPaidTour(id, { bank, account, holder }, note = '') {
  return tourRpc('tour_set_reservation', { p_booking: id, p_status: 'cancelled', p_note: note, p_bank: bank, p_account: account, p_holder: holder })
}

/** Where to send a refund the operator's cancellation created. */
export function setTourRefundAccount(id, { bank, account, holder }) {
  return tourRpc('tour_set_refund_account', { p_reservation: id, p_bank: bank, p_account: account, p_holder: holder })
}

export function tourError(e, lang = 'vi') {
  const i = lang === 'vi' ? 0 : 1
  const hit = TOUR_ERRORS[e?.code] ?? Object.entries(TOUR_ERRORS).find(([key]) => e?.message?.includes(key))?.[1]
  return hit?.[i] ?? (lang === 'vi'
    ? 'Chưa thực hiện được. Kiểm tra kết nối, quyền truy cập và migration tour; sau đó thử lại.'
    : 'That did not work. Check your connection and access, then try again.')
}

export * from './tourTrip.js'

/** Whether the user belongs to any tour operator — for the account menu link. */
export async function isTourMember(userId) {
  if (!supabase || !userId) return false
  const { count, error } = await supabase.from('tour_members').select('user_id', { count: 'exact', head: true }).eq('user_id', userId)
  return !error && (count ?? 0) > 0
}

/** The full tour page — photos, programme, inclusions, policies, open departures. */
export async function tourDetail(tourId) {
  const data = await tourRpc('tour_detail', { p_tour: tourId })
  if (!data) throw Object.assign(new Error('tour-not-found'), { code: 'tour-not-found' })
  return data
}

/** Saves the tour page content an operator edits in the partner portal. */
export function updateTourDetails(tourId, details) {
  return tourRpc('tour_update_details', { p_tour: tourId, p_details: details })
}

/**
 * Creates one unpublished draft per chosen template, through the operator's own
 * account: the tour, then its page content. Each template stands alone, so one
 * failure does not stop the rest. A tour whose content failed is kept and
 * reported, since its page can still be filled in by hand.
 */
export async function createToursFromTemplates(operatorId, templates, meetingPoint, { rpc = tourRpc } = {}) {
  const created = [], failed = []
  for (const template of templates) {
    let tourId = null
    try {
      tourId = await rpc('tour_create', { p_operator: operatorId, p_title: template.title, p_destination: template.destination, p_description: template.description, p_meeting: meetingPoint })
      await rpc('tour_update_details', { p_tour: tourId, p_details: templateDetails(template) })
      created.push({ template, tourId })
    } catch (error) {
      failed.push({ template, tourId, error })
    }
  }
  return { created, failed }
}

/** Saves a tour's pricing rules: code, child share and ages, lodging and its standards. */
export function updateTourPricing(tourId, pricing) {
  return tourRpc('tour_update_pricing', { p_tour: tourId, p: pricing })
}

/** Opens a departure every day (or on chosen ISO weekdays) over a date range; returns how many. */
export function createDailyDepartures(tourId, f) {
  return tourRpc('tour_create_daily_departures', {
    p_tour: tourId, p_from: f.from, p_to: f.to, p_time: f.time, p_minutes: Math.round(Number(f.hours) * 60),
    p_capacity: Number(f.capacity), p_price: Number(f.price), p_guide: f.guide || null, p_weekdays: f.weekdays?.length ? f.weekdays : null,
  })
}

const PHOTO_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }

/** Uploads one photo to the operator's folder and returns its public address. */
export async function uploadTourPhoto(operatorId, file) {
  const ext = PHOTO_TYPES[file.type]
  if (!ext) throw Object.assign(new Error('invalid-photo-type'), { code: 'invalid-photo-type' })
  if (file.size > 3 * 1024 * 1024) throw Object.assign(new Error('photo-too-large'), { code: 'photo-too-large' })
  const path = `${operatorId}/${crypto.randomUUID()}.${ext}`
  const { error } = await supabase.storage.from('tour-photos').upload(path, file, { contentType: file.type })
  if (error) throw error
  return supabase.storage.from('tour-photos').getPublicUrl(path).data.publicUrl
}

/** A tour operator's sign-up: the operator, its contact and papers, and the tour terms accepted. */
export function applyAsOperator(details) {
  return tourRpc('tour_apply_details', { p: details })
}

/** The approved operator's profile, as travellers see it. */
export function updateOperatorProfile(operatorId, profile) {
  return tourRpc('tour_operator_update_profile', { p_operator: operatorId, p: profile })
}

export function acceptTourTerms(operatorId, version) {
  return tourRpc('tour_accept_terms', { p_operator: operatorId, p_version: version })
}

/** A tour's publish checklist: { operator, photos, summary, schedule, includes, cancel_policy, departure } → true/false. */
export async function tourReadiness(tourId) {
  return (await tourRpc('tour_readiness', { p_tour: tourId })) ?? {}
}

export const OPERATOR_TYPES = {
  food_tour: { vi: 'Food tour', en: 'Food tours' },
  experience: { vi: 'Tour trải nghiệm', en: 'Experiences' },
  travel_agency: { vi: 'Công ty lữ hành', en: 'Travel agency' },
  freelance_guide: { vi: 'Hướng dẫn viên tự do', en: 'Freelance guide' },
}

/** The operator's commission: unsettled (owed to FoodTrip), upcoming, past settlements. */
export function operatorStatement(operatorId) {
  return tourRpc('operator_statement', { p_operator: operatorId })
}
