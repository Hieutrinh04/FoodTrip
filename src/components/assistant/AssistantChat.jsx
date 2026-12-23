import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowUpRight, Sparkle, ChatCircleDots, X, PaperPlaneRight, ThumbsUp, ThumbsDown, MapTrifold, SpinnerGap, Info, ArrowCounterClockwise, Headset, Star, ClockCounterClockwise, Trash, ArrowLeft } from '@phosphor-icons/react'
import { useLanguage } from '../../i18n/LanguageContext.jsx'
import { useAuth } from '../../auth/AuthContext.jsx'
import { useGuestBarVisible } from '../auth/GuestLoginBar.jsx'
import AuthModal from '../auth/AuthModal.jsx'
import { askAssistant, faqAnswer, handOff, rateAnswer } from '../../lib/assistant.js'
import { getSepayMode } from '../../lib/sepay.js'
import { getPaymentMode } from '../../lib/vnpay.js'
import { askedPlace, estimateCost, findFoodAnswer, paymentAvailabilityNote, placeInfoAnswer, requestFromTrip, tripInContext, weatherAnswer } from '../../lib/assistantAnswers.js'
import { ACCOUNT_INTENTS, accountAnswer } from '../../lib/assistantAccount.js'
import { asksEvents, eventsAnswer } from '../../lib/assistantEvents.js'
import { suggestionsFor } from '../../lib/assistantSuggestions.js'
import { planTurn, resolveChatTurn, startsNewTrip } from '../../lib/assistantConversation.js'
import { repairReply } from '../../../supabase/functions/_shared/assistant/conversation.js'
import { normalise as toMapPlace } from '../../lib/mapAreaSearch.js'
import { getCity, TAGS, TRANSPORT } from '../../data/destinations.js'
import { comparePlaces, placeFollowUp, nextQuestions } from '../../lib/assistantPlaceContext.js'
import { assessPlace } from '../../lib/placeAssessment.js'
import { foodPreferencePatch } from '../../lib/assistantFoodPreferences.js'
import { deleteConversation, listConversations, loadConversation, saveConversation, worthSaving } from '../../lib/assistantHistory.js'
import { contactEmail } from '../../lib/profile.js'

const PlaceDetailsDrawer = lazy(() => import('../map/PlaceDetailsDrawer.jsx'))

const C = {
  vi: {
    open: 'Trợ lý FoodTrip', title: 'Trợ lý FoodTrip', close: 'Đóng trợ lý', restart: 'Cuộc trò chuyện mới',
    subtitle: 'Trợ lý có thể nhầm. Hãy kiểm tra thông tin trước khi đặt.',
    hello: 'Bạn đang tính đi đâu, hay cần tìm một quán ăn ngon? Kể mình nghe ý định của bạn nhé.',
    placeholder: 'Nhập câu hỏi hoặc yêu cầu lên lịch…', send: 'Gửi', thinking: 'Đang đọc câu của bạn…',
    privacy: 'Tin nhắn được lưu ẩn danh (bỏ số điện thoại, email) để cải thiện trợ lý.',
    helpful: 'Câu trả lời hữu ích', notHelpful: 'Câu trả lời chưa đúng', thanks: 'Cảm ơn góp ý của bạn!',
    planTitle: 'Thông tin mình đọc được', openPlanner: 'Mở trang Lịch trình', nothingRead: 'Mình chưa đọc được điểm đến hay số ngày — trang Lịch trình sẽ hỏi thêm.',
    dest: 'Điểm đến', days: 'Số ngày', people: 'Số người', budget: 'Ngân sách/người', transport: 'Phương tiện', prefs: 'Sở thích', dates: 'Thời gian', foods: 'Món muốn ăn',
    daysN: (n) => `${n} ngày`, peopleN: (n) => `${n} người`, model: 'mô hình FoodTrip', rules: 'quy tắc',
    updated: 'Cập nhật chuyến đi', placeDetails: 'Xem chi tiết quán', details: 'Chi tiết', related: 'Có thể bạn muốn hỏi:', faqSource: 'hỏi–đáp',
    yours: 'Đơn của bạn', signIn: 'Đăng nhập để mình xem trực tiếp đơn của bạn.', signInCta: 'Đăng nhập',
    human: 'Gặp nhân viên hỗ trợ', humanOffer: 'Chưa đúng ý bạn? Gửi câu hỏi cho nhân viên FoodTrip.',
    handTitle: 'Gửi cho nhân viên FoodTrip', handHint: 'Cuộc trò chuyện này được gửi kèm để nhân viên hiểu bạn cần gì. FoodTrip trả lời qua email.',
    name: 'Tên của bạn', email: 'Email nhận trả lời', note: 'Bạn cần giúp gì?', cancel: 'Thôi', submit: 'Gửi cho nhân viên', sending: 'Đang gửi…',
    tooShort: 'Viết rõ hơn một chút (ít nhất 10 ký tự).', badEmail: 'Email chưa đúng.', sendError: 'Chưa gửi được. Thử lại, hoặc dùng trang Liên hệ.',
    sent: (email) => `Đã gửi cho đội FoodTrip. Nhân viên sẽ trả lời qua ${email}.`, sentLabel: 'Đã chuyển nhân viên', contactPage: 'Trang Liên hệ',
    chatError: 'Mình chưa trả lời được tin nhắn này. Bạn thử gửi lại nhé.', retry: 'Thử lại',
    history: 'Lịch sử trò chuyện', back: 'Quay lại cuộc trò chuyện', historyEmpty: 'Chưa có cuộc trò chuyện nào được lưu.',
    historyHint: 'Các cuộc trò chuyện được lưu trong tài khoản của bạn (30 cuộc gần nhất) và mở lại được trên máy khác.',
    historyError: 'Chưa tải được lịch sử. Thử lại sau.', remove: 'Xoá cuộc trò chuyện', confirmRemove: 'Xoá cuộc trò chuyện này?', current: 'Đang mở',
    guestHistory: 'Đăng nhập để lưu lịch sử trò chuyện và mở lại trên máy khác. Khi chưa đăng nhập, cuộc trò chuyện chỉ giữ trong tab này.',
  },
  en: {
    open: 'FoodTrip assistant', title: 'FoodTrip assistant', close: 'Close the assistant', restart: 'New conversation',
    subtitle: 'The assistant can make mistakes. Check details before booking.',
    hello: 'Where are you thinking of going, or what would you like to eat? Tell me what you have in mind.',
    placeholder: 'Ask a question or describe a trip…', send: 'Send', thinking: 'Reading your message…',
    privacy: 'Messages are kept anonymously (phone numbers and emails removed) to improve the assistant.',
    helpful: 'Helpful answer', notHelpful: 'Wrong answer', thanks: 'Thanks for the feedback!',
    planTitle: 'What I read', openPlanner: 'Open the planner', nothingRead: 'I could not read a destination or length — the planner will ask.',
    dest: 'Destination', days: 'Days', people: 'People', budget: 'Budget/person', transport: 'Transport', prefs: 'Interests', dates: 'When', foods: 'Dishes',
    daysN: (n) => `${n} day${n > 1 ? 's' : ''}`, peopleN: (n) => `${n} ${n > 1 ? 'people' : 'person'}`, model: 'FoodTrip model', rules: 'rules',
    updated: 'Trip updated', placeDetails: 'Place details', details: 'Details', related: 'You may want to ask:', faqSource: 'FAQ',
    yours: 'Your bookings', signIn: 'Sign in and I can look at your own bookings.', signInCta: 'Sign in',
    human: 'Talk to a person', humanOffer: 'Not what you needed? Send your question to FoodTrip’s team.',
    handTitle: 'Send to FoodTrip’s team', handHint: 'This conversation is attached so the team knows what you need. FoodTrip replies by email.',
    name: 'Your name', email: 'Email for the reply', note: 'What do you need help with?', cancel: 'Cancel', submit: 'Send to the team', sending: 'Sending…',
    tooShort: 'Say a little more (at least 10 characters).', badEmail: 'That email does not look right.', sendError: 'Could not send. Try again, or use the Contact page.',
    sent: (email) => `Sent to FoodTrip’s team. They will reply to ${email}.`, sentLabel: 'Sent to the team', contactPage: 'Contact page',
    chatError: 'I could not answer this message. Please try again.', retry: 'Try again',
    history: 'Chat history', back: 'Back to the conversation', historyEmpty: 'No saved conversations yet.',
    historyHint: 'Conversations are kept in your account (the latest 30) and open on any device.',
    historyError: 'Could not load your history. Try again later.', remove: 'Delete conversation', confirmRemove: 'Delete this conversation?', current: 'Open',
    guestHistory: 'Sign in to keep your chat history and open it on other devices. Signed out, a conversation stays only in this tab.',
  },
}

const STORE = 'foodtrip:assistant:v1'
const KEEP = 40
const vnd = (n) => `${Math.round(n).toLocaleString('vi-VN')}đ`

/** The conversation kept for this tab, so a reload or another page does not lose it. */
const headerButton = 'grid size-11 place-items-center rounded-full transition-colors hover:bg-current/15 disabled:opacity-40'

function restore() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORE) ?? 'null')
    if (!saved || !Array.isArray(saved.messages)) return null
    return { ...saved, messages: saved.messages.filter((m) => m && ['user', 'bot'].includes(m.from) && !m.account && !m.handedOff).slice(-KEEP) }
  } catch { return null }
}

/** The planner fields read from a trip request, and the button that plans it. */
function PlanCard({ trip, lang, c, onPlan }) {
  const f = trip
  const rows = [
    [c.dest, f.cityId ? getCity(f.cityId)?.name[lang] : f.destinationQuery],
    [c.days, f.duration && c.daysN(f.duration)],
    [c.dates, f.mentioned.dates.join(', ')],
    [c.people, f.people && c.peopleN(f.people)],
    [c.budget, f.budgetPerPerson && vnd(f.budgetPerPerson)],
    [c.transport, f.transport && TRANSPORT[f.transport]?.[lang]],
    [c.prefs, f.prefs.map((t) => TAGS[t]?.[lang] ?? t).join(', ')],
    [c.foods, f.mentioned.foods.join(', ')],
  ].filter(([, v]) => v)
  return <div className="mt-2 rounded-xl border border-line bg-paper p-3 text-sm">
    <div className="eyebrow text-ink-faint">{c.planTitle}</div>
    {rows.length ? <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">{rows.map(([k, v]) => <div key={k} className="contents"><dt className="text-ink-faint">{k}</dt><dd className="font-semibold text-ink">{v}</dd></div>)}</dl>
      : <p className="mt-1 text-ink-muted">{c.nothingRead}</p>}
    <button type="button" onClick={() => onPlan(f)} className="mt-3 inline-flex items-center gap-2 rounded-full bg-chili px-4 py-2 text-sm font-semibold text-chili-ink"><MapTrifold size={14} />{c.openPlanner}</button>
  </div>
}

/** The person's own bookings, as the assistant read them. */
function AccountCard({ account, c, onLeave }) {
  return <div className="mt-2 rounded-xl border border-line bg-paper p-3 text-sm">
    <div className="eyebrow text-ink-faint">{c.yours}</div>
    <ul className="mt-2 space-y-1.5">{account.lines.map((l) => <li key={l} className="leading-snug">{l}</li>)}</ul>
    {account.more && <p className="mt-1 text-xs text-ink-faint">{account.more}</p>}
    <div className="mt-2 flex flex-wrap gap-2">{account.links.map((l) => <Link key={l.to} to={l.to} onClick={onLeave} className="inline-flex min-h-11 items-center rounded-full border border-line-strong px-3 py-1 text-xs font-semibold text-chili hover:border-chili">{l.label} →</Link>)}</div>
  </div>
}

/** Places found for a dish, each opening its details. */
function PlaceList({ places, c, onOpen }) {
  return <ul className="mt-2 space-y-1.5">{places.map((p) => <li key={p.id} className="flex items-center justify-between gap-2 rounded-lg border border-line bg-paper px-2.5 py-1.5">
    <div className="min-w-0"><div className="truncate text-xs font-semibold">{p.name.vi}</div>
      <div className="flex items-center gap-1 text-xs text-ink-muted"><Star size={11} weight="fill" className="text-lantern" />{p.googleRating} · {(p.googleRatingCount ?? 0).toLocaleString('vi-VN')}{p.address.vi ? ` · ${p.address.vi}` : ''}</div></div>
    <button type="button" onClick={() => onOpen(p)} className="shrink-0 rounded-full border border-line-strong px-2.5 py-1 text-2xs font-semibold hover:border-chili"><Info size={12} className="mr-1 inline" />{c.details}</button>
  </li>)}</ul>
}

/** The signed-in person's saved conversations, newest first. */
function HistoryList({ history, current, lang, c, onOpen, onRemove, onNew }) {
  const when = (iso) => new Date(iso).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-GB', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
  return <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-paper/55 p-4">
    <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-bold">{c.history}</h3>
      <button type="button" onClick={onNew} className="inline-flex min-h-11 items-center rounded-full border border-line-strong px-3 py-1 text-xs font-semibold text-chili hover:border-chili">+ {c.restart}</button></div>
    <p className="mt-1 text-xs text-ink-muted">{history.status === 'guest' ? c.guestHistory : c.historyHint}</p>
    {history.status === 'loading' && <p role="status" className="mt-3 flex items-center gap-2 text-sm text-ink-muted"><SpinnerGap size={14} className="animate-spin" />…</p>}
    {history.status === 'error' && <p role="alert" className="mt-3 text-sm text-chili">{c.historyError}</p>}
    {history.status === 'ready' && !history.items.length && <p className="mt-3 text-sm text-ink-muted">{c.historyEmpty}</p>}
    {history.items.length > 0 && <ul className="mt-3 space-y-1.5">{history.items.map((h) => <li key={h.id} className={`flex items-center gap-2 rounded-xl border bg-surface px-3 py-2 ${h.id === current ? 'border-chili' : 'border-line'}`}>
      <button type="button" onClick={() => onOpen(h.id)} className="min-w-0 flex-1 text-left">
        <div className="truncate text-sm font-semibold hover:text-chili">{h.title}</div>
        <div className="text-xs text-ink-muted">{when(h.updated_at)}{h.id === current ? ` · ${c.current}` : ''}</div>
      </button>
      <button type="button" onClick={() => onRemove(h.id)} aria-label={`${c.remove}: ${h.title}`} title={c.remove} className="grid size-11 shrink-0 place-items-center rounded-full text-ink-muted hover:bg-chili/10 hover:text-chili"><Trash size={18} /></button>
    </li>)}</ul>}
  </div>
}

/** The question, with the conversation, sent to a person at FoodTrip. */
function HandOffForm({ c, user, messages, page, onSent, onCancel }) {
  const lastAsked = [...messages].reverse().find((m) => m.from === 'user')?.text ?? ''
  const [form, setForm] = useState({ name: user?.user_metadata?.full_name ?? '', email: contactEmail(user), note: lastAsked })
  const [state, setState] = useState({ busy: false, error: null })
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))
  async function submit(e) {
    e.preventDefault()
    if (form.note.trim().length < 10) return setState({ busy: false, error: c.tooShort })
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) return setState({ busy: false, error: c.badEmail })
    setState({ busy: true, error: null })
    try {
      await handOff({ name: form.name.trim() || form.email.split('@')[0], email: form.email, note: form.note, messages, page, userId: user?.id ?? null })
      onSent(form.email.trim())
    } catch {
      setState({ busy: false, error: c.sendError })
    }
  }
  const field = 'min-h-11 w-full rounded-xl border border-line-strong bg-paper/50 px-3 py-2 text-base focus:border-chili sm:text-sm'
  return <form onSubmit={submit} className="rounded-xl border border-chili/40 bg-surface p-3 text-sm">
    <div className="flex items-center gap-2 font-semibold"><Headset size={16} className="text-chili" />{c.handTitle}</div>
    <p className="mt-1 text-xs text-ink-muted">{c.handHint}</p>
    <div className="mt-2 grid gap-2">
      <input value={form.name} onChange={set('name')} maxLength={120} placeholder={c.name} aria-label={c.name} className={field} />
      <input value={form.email} onChange={set('email')} maxLength={200} type="email" required placeholder={c.email} aria-label={c.email} className={field} />
      <textarea value={form.note} onChange={set('note')} maxLength={3000} rows={3} required placeholder={c.note} aria-label={c.note} className={field} />
    </div>
    {state.error && <p role="alert" className="mt-2 text-xs text-chili">{state.error} {state.error === c.sendError && <Link to="/contact" className="underline">{c.contactPage}</Link>}</p>}
    <div className="mt-2 flex justify-end gap-2">
      <button type="button" onClick={onCancel} className="min-h-11 rounded-full border border-line px-4 text-sm font-semibold">{c.cancel}</button>
      <button type="submit" disabled={state.busy} className="min-h-11 rounded-full bg-chili px-4 text-sm font-semibold text-chili-ink disabled:opacity-60">{state.busy ? c.sending : c.submit}</button>
    </div>
  </form>
}

/** The floating assistant: a button on every page, and the conversation panel it opens. */
export default function AssistantChat({ initiallyOpen = false }) {
  const { lang } = useLanguage()
  const c = C[lang]
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { user, loading: authLoading } = useAuth()
  const guestBar = useGuestBarVisible()
  const [saved] = useState(restore)
  const [open, setOpen] = useState(initiallyOpen)
  const [messages, setMessages] = useState(saved?.messages ?? [])
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  // The trip being talked about (planner fields): follow-ups like "chi phí bao nhiêu"
  // or "3 người thì sao" are about it.
  const [trip, setTrip] = useState(saved?.trip ?? null)
  // The question the assistant asked back ("Bạn đi đâu?"): the next message may answer it.
  const [pending, setPending] = useState(saved?.pending ?? null)
  const [handing, setHanding] = useState(false)
  const [authOpen, setAuthOpen] = useState(false)
  const [detail, setDetail] = useState(null)
  // Which saved conversation this is; a new one gets a new id.
  const [conversationId, setConversationId] = useState(() => saved?.conversationId ?? crypto.randomUUID())
  const [history, setHistory] = useState(null) // null = closed; else { status, items }
  const closeDetail = useCallback(() => setDetail(null), [])
  const panelRef = useRef(null)
  const listRef = useRef(null)
  const inputRef = useRef(null)
  const launcherRef = useRef(null)
  const sendingRef = useRef(false)
  const requestRef = useRef(0)
  const ownerRef = useRef(saved?.owner ?? null)
  useEffect(() => {
    if (authLoading) return
    const owner = user?.id ?? null
    if (ownerRef.current !== owner) {
      requestRef.current++
      sendingRef.current = false
      setBusy(false); setMessages([]); setTrip(null); setPending(null); setHanding(false)
      setConversationId(crypto.randomUUID()); setHistory(null)
      ownerRef.current = owner
    }
  }, [user?.id, authLoading])

  useEffect(() => {
    if (!open) {
      launcherRef.current?.focus({ preventScroll: true })
      return
    }
    const target = window.matchMedia('(pointer: coarse)').matches ? panelRef : inputRef
    target.current?.focus({ preventScroll: true })
    // The on-screen keyboard can resize only the visual viewport.
    const viewport = window.visualViewport
    if (!viewport) return
    const resize = () => {
      const panel = panelRef.current
      if (!panel) return
      panel.style.setProperty('--chat-height', viewport.height + 'px')
      panel.style.setProperty('--chat-offset', Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) + 'px')
    }
    resize()
    viewport.addEventListener('resize', resize)
    viewport.addEventListener('scroll', resize)
    return () => {
      viewport.removeEventListener('resize', resize)
      viewport.removeEventListener('scroll', resize)
    }
  }, [open])
  useEffect(() => {
    const list = listRef.current
    if (!list || history) return
    list.scrollTop = messages.length || handing ? list.scrollHeight : 0
  }, [open, history, messages, busy, handing])
  useEffect(() => {
    if (!open || authOpen || detail) return undefined
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, authOpen, detail])
  useEffect(() => {
    if (authLoading) return
    try { sessionStorage.setItem(STORE, JSON.stringify({ owner: ownerRef.current, conversationId, messages: messages.filter((m) => !m.account && !m.handedOff).slice(-KEEP), trip, pending })) } catch { /* private mode: the chat still works */ }
  }, [messages, trip, pending, authLoading, conversationId])
  // A signed-in person's conversation is saved to their account after each turn.
  useEffect(() => {
    if (authLoading || !user || busy || !worthSaving(messages) || ownerRef.current !== user.id) return undefined
    const timer = setTimeout(() => { saveConversation(conversationId, { messages, trip, pending }).catch(() => { /* still kept in this tab */ }) }, 600)
    return () => clearTimeout(timer)
  }, [messages, trip, pending, busy, user, authLoading, conversationId])

  async function send(text, retry = false) {
    const message = text.replace(/\s+/g, ' ').trim().slice(0, 600)
    if (!message || sendingRef.current) return
    sendingRef.current = true
    const request = ++requestRef.current
    setDraft('')
    setHanding(false)
    if (retry) setMessages((prev) => prev.filter((m) => !m.error))
    else setMessages((prev) => [...prev, { from: 'user', text: message }])
    setBusy(true)
    try {
      const repair = repairReply(message, lang)
      const history = retry ? messages.slice(0, -2) : messages
      const followUp = placeFollowUp(message, history)
      const answer = repair || followUp ? null : await askAssistant(message, lang, history)
      if (request !== requestRef.current) return
      const reply = repair ? { intent: 'clarify', reply: repair } : followUp ? await respondToPlace(followUp, request) : await respond(message, answer, request)
      if (request !== requestRef.current) return
      setMessages((prev) => {
        // Twice in a row out of scope: offer a person instead of a third guess.
        const lastBot = [...prev].reverse().find((m) => m.from === 'bot')
        const stuck = reply.intent === 'out_of_scope' && lastBot?.intent === 'out_of_scope'
        return [...prev, { from: 'bot', ...reply, offerHuman: reply.offerHuman || stuck }]
      })
    } catch {
      if (request !== requestRef.current) return
      setMessages((prev) => [...prev, { from: 'bot', error: true, retryText: message, reply: { text: c.chatError, links: [] } }])
    } finally {
      if (request === requestRef.current) { sendingRef.current = false; setBusy(false) }
    }
  }

  async function respondToPlace(followUp, request) {
    setPending(null)
    if (followUp.type === 'compare') return { intent: 'place_info', reply: comparePlaces(followUp.places, lang) }
    if (followUp.type === 'clarify') return { intent: 'clarify', reply: { text: lang === 'vi' ? followUp.text : 'Which place do you mean? Please give its number in the list.', links: [] } }
    if (['more', 'refine'].includes(followUp.type)) {
      const { search, excludeIds } = followUp
      const reply = await findFoodAnswer(search.message, search.slots, search.trip, lang, { excludeIds, preferences: search.preferences })
      if (request === requestRef.current) {
        setTrip(search.trip)
        if (reply.need) setPending({ intent: 'find_food', need: reply.need, message: search.message, slots: search.slots, trip: search.trip, preferences: reply.preferences })
      }
      return { intent: 'find_food', reply, places: reply.places, foodSearch: { ...search, preferences: reply.preferences } }
    }
    const place = followUp.place
    if (followUp.type === 'assessment') {
      const result = await assessPlace(place, null, lang)
      return { intent: 'place_info', focusPlace: place, reply: { text: result.text, links: [] } }
    }
    const details = await placeInfoAnswer(place.name.vi, trip ?? { destinationQuery: place.address?.vi }, lang, { selected: place })
    return { intent: 'place_info', focusPlace: place, reply: details, place: details.place }
  }

  /** FoodTrip's reply to one reading: the written answer, or one computed for the trip being talked about. */
  async function respond(message, reading, request) {
    const vi = lang === 'vi'
    const { answer, follow, updatePlan: shouldPlan } = resolveChatTurn(message, reading, { trip, pending, lang })
    setPending(null)
    const { intent, slots } = answer
    const current = tripInContext(message, slots, follow ? pending.trip ?? trip : trip)
    // A meal limit is not the whole-trip budget used by the planner.
    if (intent === 'find_food' && foodPreferencePatch(message).mealBudget) current.budgetPerPerson = trip?.budgetPerPerson ?? null
    const updatePlan = () => {
      const turn = planTurn(message, slots, startsNewTrip(message) ? null : trip, follow ? pending : null, lang)
      setTrip(turn.trip)
      if (turn.need) setPending({ intent: 'plan_trip', need: turn.need, trip: turn.trip })
      return { ...answer, intent: 'plan_trip', faq: null, related: [], reply: turn.reply, plan: turn.trip }
    }
    // Festivals, night markets, food streets: answered from published events,
    // before planning — "cuối tuần này có lễ hội gì" is a question, not a trip.
    if (asksEvents(message) || (follow && pending?.intent === 'find_event')) {
      const reply = await eventsAnswer(current, lang)
      if (request === requestRef.current) {
        if (reply.need) setPending({ intent: 'find_event', need: reply.need, message, slots, trip: current })
        else if (current.cityId) setTrip(current)
      }
      return { ...answer, intent: 'find_event', label: vi ? 'Sự kiện ẩm thực' : 'Food events', faq: null, related: [], reply }
    }
    if (shouldPlan) return updatePlan()
    const ask = (reply, extra = {}) => {
      if (request !== requestRef.current) return { ...answer, reply }
      if (reply.need) setPending({ intent, need: reply.need, message: extra.message ?? message, slots: extra.slots ?? slots, trip: current, preferences: reply.preferences })
      else if (current.cityId || current.destinationQuery) setTrip(current)
      return { ...answer, reply, ...extra.out }
    }
    try {
      if (intent === 'estimate_cost') return ask(await estimateCost(current, lang))
      if (intent === 'ask_weather' && !answer.faq) return ask(await weatherAnswer(current, lang))
      if (intent === 'place_info') {
        const name = follow ? message.replace(/[?!.]+$/g, '').trim() : askedPlace(message, slots)
        const found = await placeInfoAnswer(name, current, lang)
        return ask(found, { out: { place: found.place ?? null } })
      }
      if (intent === 'find_food' && !answer.faq) {
        const source = follow ? pending : { message, slots }
        const found = await findFoodAnswer(source.message, source.slots, current, lang, { preferences: source.preferences })
        return ask(found, { message: source.message, slots: source.slots, out: { places: found.places ?? null, foodSearch: { message: source.message, slots: source.slots, trip: current, preferences: found.preferences } } })
      }
    } catch {
      return { ...answer, reply: { text: vi ? 'Mình chưa lấy được dữ liệu lúc này, thử lại sau nhé.' : 'I could not get the data right now — try again later.', links: [] } }
    }
    if (intent === 'booking_payment') {
      const [sepay, vnpay] = await Promise.all([getSepayMode(), getPaymentMode()])
      const note = paymentAvailabilityNote({ sepay, vnpay }, lang)
      if (note) answer.reply = { ...answer.reply, text: `${answer.reply.text}\n\n${note}` }
    }
    if (ACCOUNT_INTENTS.has(intent)) {
      if (!user) return intent === 'tour_info' ? answer : { ...answer, signIn: true }
      let account
      try { account = await accountAnswer(intent, user.id, lang) }
      catch { return { ...answer, reply: { text: vi ? 'Mình chưa đọc được đơn của bạn lúc này. Bạn thử lại hoặc mở “Đặt phòng của tôi” để kiểm tra nhé.' : 'I could not read your bookings. Please retry or open My bookings.', links: [{ to: '/bookings', label: vi ? 'Đặt phòng của tôi' : 'My bookings' }] } } }
      return account ? { ...answer, account } : answer
    }
    if (intent === 'contact_support') return { ...answer, offerHuman: true }
    return answer
  }

  /** A related question tapped: its own answer, straight from the FAQ. */
  function openFaq({ id, question }) {
    if (sendingRef.current) return
    const answer = faqAnswer(id, lang)
    if (!answer) return
    setPending(null)
    setMessages((prev) => [...prev, { from: 'user', text: question }, { from: 'bot', ...answer, source: 'faq' }])
  }

  function rate(index, helpful) {
    const m = messages[index]
    if (!m?.id || m.rated != null) return
    rateAnswer(m.id, helpful)
    setMessages((prev) => prev.map((x, i) => (i === index ? { ...x, rated: helpful, offerHuman: x.offerHuman || !helpful } : x)))
  }

  function handedOff(email) {
    setHanding(false)
    setMessages((prev) => [...prev, { from: 'bot', label: c.sentLabel, source: 'faq', handedOff: true, reply: { text: c.sent(email), links: [] } }])
  }

  function restart() {
    if (sendingRef.current) return
    setMessages([]); setTrip(null); setPending(null); setHanding(false); setHistory(null)
    setConversationId(crypto.randomUUID())
  }

  async function openHistory() {
    if (!user) { setHistory({ status: 'guest', items: [] }); return }
    setHistory({ status: 'loading', items: [] })
    try { setHistory({ status: 'ready', items: await listConversations() }) } catch { setHistory({ status: 'error', items: [] }) }
  }

  async function resume(id) {
    if (sendingRef.current) return
    if (id === conversationId) { setHistory(null); return }
    setHistory((h) => ({ ...h, status: 'loading' }))
    try {
      const found = await loadConversation(id)
      if (!found) { setHistory({ status: 'ready', items: await listConversations() }); return }
      requestRef.current++
      setMessages(found.messages); setTrip(found.trip); setPending(found.pending); setHanding(false)
      setConversationId(found.id); setHistory(null)
    } catch { setHistory((h) => ({ ...h, status: 'error' })) }
  }

  async function remove(id) {
    if (!window.confirm(c.confirmRemove)) return
    try {
      await deleteConversation(id)
      setHistory((h) => ({ ...h, status: 'ready', items: h.items.filter((x) => x.id !== id) }))
      if (id === conversationId) { setMessages([]); setTrip(null); setPending(null); setConversationId(crypto.randomUUID()) }
    } catch { setHistory((h) => ({ ...h, status: 'error' })) }
  }

  function plan(fields) {
    setOpen(false)
    navigate('/plan', { state: { assistantRequest: { text: requestFromTrip(fields, lang), at: Date.now() } } })
  }

  const handedOffAlready = messages.some((m) => m.handedOff)
  const followQuestions = messages.at(-1)?.from === 'bot' ? nextQuestions(messages.at(-1), lang) : []
  const bottom = guestBar ? 'bottom-40 md:bottom-28' : 'bottom-5'
  return <div className="no-print">
    {!open && <button ref={launcherRef} type="button" onClick={() => setOpen(true)} aria-label={c.open}
      className={`fixed right-4 ${bottom} z-[60] inline-flex items-center gap-2 rounded-full bg-chili min-h-12 px-4 py-3 font-display text-sm font-bold text-chili-ink shadow-lifted transition-transform hover:-translate-y-0.5`}>
      <ChatCircleDots size={20} weight="fill" /><span className="hidden sm:inline">{c.open}</span>
    </button>}
    {open && <section ref={panelRef} tabIndex={-1} role="dialog" aria-label={c.title}
      className="fixed right-2 bottom-[calc(var(--chat-offset,0px)+0.5rem)] z-[60] flex h-[min(660px,calc(var(--chat-height,100dvh)-1rem))] w-[min(420px,calc(100vw-1rem))] flex-col overflow-hidden rounded-3xl border border-line bg-surface font-display text-ink shadow-lifted outline-none! sm:right-5 sm:bottom-[calc(var(--chat-offset,0px)+1.25rem)] sm:h-[min(660px,calc(var(--chat-height,100dvh)-2.5rem))]">
      <header className="flex shrink-0 items-center justify-between gap-1 bg-herb py-3 pl-4 pr-2 text-herb-ink">
        <div className="flex items-center gap-2">
          <span className="hidden size-10 shrink-0 place-items-center rounded-2xl bg-current/15 min-[370px]:grid"><ChatCircleDots size={24} weight="fill" aria-hidden /></span>
          <h2 className="text-base font-bold leading-tight sm:text-lg">{c.title}</h2>
        </div>
        <div className="flex shrink-0">
          <button type="button" onClick={() => history ? setHistory(null) : openHistory()} disabled={busy} aria-label={history ? c.back : c.history} title={history ? c.back : c.history} className={headerButton}>{history ? <ArrowLeft size={21} /> : <ClockCounterClockwise size={21} />}</button>
          {messages.length > 0 && !history && <button type="button" onClick={restart} disabled={busy} aria-label={c.restart} title={c.restart} className={headerButton}><ArrowCounterClockwise size={20} /></button>}
          <button type="button" onClick={() => setOpen(false)} aria-label={c.close} title={c.close} className={headerButton}><X size={20} /></button>
        </div>
      </header>
      {history && <HistoryList history={history} current={conversationId} lang={lang} c={c} onOpen={resume} onRemove={remove} onNew={restart} />}
      <div ref={listRef} hidden={Boolean(history)} className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain bg-paper/55 p-4 [overflow-wrap:anywhere]" aria-live="polite">
        {!messages.length && !handing && <>
          <div>
            <h3 className="mb-1 text-xl font-bold">{lang === 'vi' ? 'Chào bạn!' : 'Hi there!'}</h3>
            <p className="text-sm leading-relaxed text-ink-muted">{c.hello}</p>
          </div>
          <div className="grid gap-2">
            <h4 className="flex items-center gap-1.5 text-sm font-bold text-herb"><Sparkle size={17} weight="fill" aria-hidden />{lang === 'vi' ? 'Gợi ý cho bạn' : 'Try asking'}</h4>
            {suggestionsFor(pathname, lang).map(s => (
              <button key={s} type="button" onClick={() => send(s)} className="flex min-h-12 items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-2.5 text-left text-sm font-semibold transition-colors hover:border-chili hover:text-chili">
                {s}<ArrowUpRight size={18} className="shrink-0 text-chili" aria-hidden />
              </button>
            ))}
          </div>
          <p className="flex items-start gap-2 text-xs leading-relaxed text-ink-muted"><Info size={16} aria-hidden className="mt-0.5 shrink-0" />{c.subtitle}</p>
        </>}
        {messages.map((m, i) => m.from === 'user'
          ? <div key={i} className="ml-auto w-fit max-w-[88%] whitespace-pre-wrap rounded-2xl rounded-tr-sm bg-herb px-4 py-3 text-sm leading-relaxed text-herb-ink">{m.text}</div>
          : <div key={i} className="max-w-[95%]">
            <div className="rounded-2xl rounded-tl-sm border border-line bg-surface px-4 py-3 text-sm leading-relaxed">
              <p className="whitespace-pre-line">{m.reply?.text}</p>
              {m.error && i === messages.length - 1 && <button type="button" disabled={busy} onClick={() => send(m.retryText, true)} className="mt-2 inline-flex min-h-11 items-center rounded-full border border-line-strong px-3 py-1 text-xs font-semibold text-chili disabled:opacity-40">{c.retry}</button>}
              {m.reply?.links?.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{m.reply.links.map((l) => l.href
                ? <a key={l.href} href={l.href} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center rounded-full border border-line-strong px-3 py-1 text-xs font-semibold text-chili hover:border-chili">{l.label} ↗</a>
                : <Link key={l.to} to={l.to} onClick={() => setOpen(false)} className="inline-flex min-h-11 items-center rounded-full border border-line-strong px-3 py-1 text-xs font-semibold text-chili hover:border-chili">{l.label} →</Link>)}</div>}
              {m.account && <AccountCard account={m.account} c={c} onLeave={() => setOpen(false)} />}
              {m.signIn && !user && <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-paper p-2.5 text-xs">
                <span className="text-ink-muted">{c.signIn}</span>
                <button type="button" onClick={() => setAuthOpen(true)} className="rounded-full bg-chili px-3 py-1 font-semibold text-chili-ink">{c.signInCta}</button>
              </div>}
              {m.plan && <PlanCard trip={m.plan} lang={lang} c={c} onPlan={plan} />}
              {m.places?.length > 0 && <PlaceList places={m.places} c={c} onOpen={setDetail} />}
              {m.related?.length > 0 && <div className="mt-2 border-t border-line pt-2">
                <div className="text-xs text-ink-muted">{c.related}</div>
                <div className="mt-1 flex flex-col items-start gap-1">{m.related.map((r) => <button key={r.id} type="button" disabled={busy} onClick={() => openFaq(r)} className="text-left text-xs font-semibold text-chili hover:underline disabled:opacity-40">{r.question} →</button>)}</div>
              </div>}
              {m.place?.location && <button type="button" onClick={() => setDetail(toMapPlace(m.place))} className="mt-2 inline-flex items-center gap-1.5 inline-flex min-h-11 items-center rounded-full border border-line-strong px-3 py-1 text-xs font-semibold hover:border-chili"><Info size={13} />{c.placeDetails}</button>}
              {m.offerHuman && !handedOffAlready && !handing && i === messages.length - 1 && <div className="mt-2 border-t border-line pt-2 text-xs">
                <span className="text-ink-muted">{c.humanOffer}</span>{' '}
                <button type="button" onClick={() => setHanding(true)} className="font-semibold text-chili hover:underline">{c.human} →</button>
              </div>}
            </div>
            <div className="mt-1 flex items-center gap-2 pl-1 text-xs text-ink-muted">
              <span>{m.answeredBy === 'offline' ? (lang === 'vi' ? 'FoodTrip · Chế độ dự phòng' : 'FoodTrip · Fallback mode') : 'FoodTrip'}</span>
              {m.id && (m.rated == null
                ? <><button type="button" onClick={() => rate(i, true)} aria-label={c.helpful} className="grid size-9 place-items-center rounded-full hover:bg-herb/10 hover:text-herb"><ThumbsUp size={17} /></button><button type="button" onClick={() => rate(i, false)} aria-label={c.notHelpful} className="grid size-9 place-items-center rounded-full hover:bg-chili/10 hover:text-chili"><ThumbsDown size={17} /></button></>
                : <span>{c.thanks}</span>)}
            </div>
          </div>)}
        {busy && <div className="flex items-center gap-2 text-sm text-ink-muted"><SpinnerGap size={14} className="animate-spin" />{c.thinking}</div>}
        {!busy && followQuestions.length > 0 && <div className="flex flex-wrap gap-1.5">{followQuestions.map((q) => <button key={q} type="button" onClick={() => send(q)} className="min-h-11 rounded-xl border border-line bg-surface px-3 py-2 text-left text-sm font-semibold text-chili hover:border-chili">{q}</button>)}</div>}
        {handing && <HandOffForm c={c} user={user} messages={messages} page={pathname} onSent={handedOff} onCancel={() => setHanding(false)} />}
      </div>
      {!history && !handing && <form onSubmit={e => { e.preventDefault(); send(draft) }} className="shrink-0 border-t border-line bg-surface px-3 pt-3 pb-2">
        <div className="flex items-end gap-1 rounded-2xl border border-line-strong bg-paper/40 p-1 focus-within:border-chili focus-within:ring-2 focus-within:ring-chili/15">
          <textarea ref={inputRef} value={draft} onChange={e => setDraft(e.target.value)} rows={1} maxLength={600}
            aria-label={c.placeholder} placeholder={lang === 'vi' ? 'Hỏi Trợ lý FoodTrip…' : 'Ask FoodTrip…'}
            onKeyDown={e => {
              if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return
              e.preventDefault()
              if (!busy && draft.trim()) send(draft)
            }}
            className="max-h-28 min-h-11 min-w-0 flex-1 resize-none bg-transparent px-2 py-2.5 text-base leading-6 [field-sizing:content] placeholder:text-ink-muted focus-visible:outline-none! sm:text-sm" />
          <button type="submit" disabled={busy || !draft.trim()} aria-label={c.send} className="grid size-11 shrink-0 place-items-center rounded-xl bg-chili text-chili-ink transition-colors disabled:bg-paper-2 disabled:text-ink-muted"><PaperPlaneRight size={20} weight="fill" /></button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-1 text-xs text-ink-muted">
          <details className="max-w-full open:w-full">
            <summary className="cursor-pointer py-3 font-semibold hover:text-herb">{lang === 'vi' ? 'Lưu ý & riêng tư' : 'Notes & privacy'}</summary>
            <p className="max-h-16 overflow-y-auto leading-relaxed">{messages.length > 0 && c.subtitle} {c.privacy}</p>
          </details>
          <button type="button" onClick={() => setHanding(true)} className="ml-auto inline-flex min-h-11 items-center gap-1.5 font-semibold text-chili hover:underline"><Headset size={17} />{c.human}</button>
        </div>
      </form>}
    </section>}
    {detail && <Suspense fallback={<p role="status" className="fixed bottom-5 right-4 z-[70] rounded-xl bg-surface p-4">{lang === 'vi' ? 'Đang tải chi tiết…' : 'Loading details…'}</p>}><PlaceDetailsDrawer place={detail} onClose={closeDetail} /></Suspense>}
    {authOpen && <AuthModal onClose={() => setAuthOpen(false)} />}
  </div>
}
