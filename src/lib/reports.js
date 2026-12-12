import { supabase, hasSupabase } from './supabaseClient.js'

// Reports of content that breaks the community rules. The database decides
// everything (supabase/migrations/20261118090000_content_reports.sql): these
// helpers only shape the request and translate the answer.

export const REPORT_KINDS = ['community_post', 'community_comment', 'video_review', 'place_review']

export const REPORT_REASONS = [
  { id: 'spam', vi: 'Spam, quảng cáo', en: 'Spam or advertising' },
  { id: 'offensive', vi: 'Xúc phạm, thô tục', en: 'Offensive or abusive' },
  { id: 'false_info', vi: 'Thông tin sai sự thật', en: 'False information' },
  { id: 'privacy', vi: 'Lộ thông tin cá nhân', en: 'Shares personal information' },
  { id: 'other', vi: 'Lý do khác', en: 'Something else' },
]

export const REPORT_KIND_LABEL = {
  community_post: { vi: 'Bài cộng đồng', en: 'Community post' },
  community_comment: { vi: 'Bình luận', en: 'Comment' },
  video_review: { vi: 'Video review', en: 'Video review' },
  place_review: { vi: 'Đánh giá quán', en: 'Place review' },
}

export const NOTE_LIMIT = 500
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Checks a report before it is sent; returns the payload or throws a coded error. */
export function reportPayload(kind, id, reason, note = '') {
  if (!REPORT_KINDS.includes(kind) || !UUID.test(String(id ?? ''))) throw Object.assign(new Error('invalid'), { code: 'invalid' })
  if (!REPORT_REASONS.some((r) => r.id === reason)) throw Object.assign(new Error('reason'), { code: 'reason' })
  const text = String(note ?? '').trim()
  if (text.length > NOTE_LIMIT) throw Object.assign(new Error('note'), { code: 'note' })
  if (reason === 'other' && !text) throw Object.assign(new Error('note-required'), { code: 'note-required' })
  return { p_kind: kind, p_id: String(id).toLowerCase(), p_reason: reason, p_note: text || null }
}

/** 'ok' | 'duplicate' | 'own' | 'not_found' | 'limit' | 'invalid' */
export async function reportContent(kind, id, reason, note) {
  if (!hasSupabase) throw Object.assign(new Error('offline'), { code: 'offline' })
  const { data, error } = await supabase.rpc('report_content', reportPayload(kind, id, reason, note))
  if (error) throw Object.assign(new Error(error.message), { code: error.code === 'PGRST202' ? 'not-installed' : 'failed' })
  return data
}

/** The message the reporter sees for each answer. */
export function reportResultText(result, t) {
  switch (result) {
    case 'ok': return t('Cảm ơn bạn. Quản trị viên sẽ xem xét báo cáo này.', 'Thank you. An administrator will review this report.')
    case 'duplicate': return t('Bạn đã báo cáo nội dung này rồi.', 'You have already reported this.')
    case 'own': return t('Bạn không thể báo cáo nội dung của chính mình.', 'You cannot report your own content.')
    case 'not_found': return t('Nội dung này không còn tồn tại.', 'This content no longer exists.')
    case 'limit': return t('Bạn đã gửi 20 báo cáo hôm nay. Vui lòng thử lại ngày mai.', 'You have sent 20 reports today. Please try again tomorrow.')
    case 'note-required': return t('Hãy ghi rõ lý do khi chọn “Lý do khác”.', 'Please describe the problem when choosing “Something else”.')
    case 'note': return t(`Ghi chú tối đa ${NOTE_LIMIT} ký tự.`, `Notes are limited to ${NOTE_LIMIT} characters.`)
    case 'not-installed': return t('Chức năng báo cáo chưa được cài đặt trên máy chủ.', 'Reporting is not set up on the server yet.')
    default: return t('Chưa gửi được báo cáo. Vui lòng thử lại.', 'The report could not be sent. Please try again.')
  }
}

export async function listOpenReports() {
  const { data, error } = await supabase.rpc('admin_open_reports')
  if (error) throw error
  return data ?? []
}

/** action: 'dismiss' | 'remove'. Deletes a removed post's photos from Storage. */
export async function resolveReport(kind, id, action, note = '') {
  const { data, error } = await supabase.rpc('admin_resolve_report', { p_kind: kind, p_id: id, p_action: action, p_note: note || null })
  if (error) throw error
  const photos = data?.photo_paths ?? []
  if (photos.length) await supabase.storage.from('community-photos').remove(photos)
  return data
}
