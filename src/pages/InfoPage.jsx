import { useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowRight, ListBullets, CheckCircle, EnvelopeSimple, MapTrifold, Question, ShieldCheck } from '@phosphor-icons/react'
import { hasSupabase, supabase } from '../lib/supabaseClient.js'
import { useLanguage } from '../i18n/LanguageContext.jsx'
import { fadeUp, staggerContainer } from '../motion/variants.js'

const PAGES = {
  about: {
    vi: { eyebrow: 'Về FoodTrip', title: 'Đi ăn ngon, không phải đoán mò.', intro: 'FoodTrip giúp người Việt khám phá quán ăn, so sánh dữ liệu thật và dựng lịch trình phù hợp với thời gian, ngân sách và sở thích.', sections: [['Chúng mình giải quyết điều gì?', 'Thông tin quán thường nằm rải rác giữa bản đồ, video và bài viết. FoodTrip gom các tín hiệu đó về một nơi, đồng thời nói rõ đâu là dữ liệu cộng đồng và đâu là điểm gợi ý của hệ thống.'], ['Nguyên tắc sản phẩm', 'Không bịa điểm cho địa điểm chưa có dữ liệu; luôn ghi nguồn khi dùng đánh giá bên ngoài; và để người dùng tự điều chỉnh lịch trình thay vì coi gợi ý của hệ thống là đáp án duy nhất.'], ['Phạm vi hiện tại', 'FoodTrip tập trung vào các điểm đến và trải nghiệm ẩm thực tại Việt Nam, với dữ liệu địa điểm được mở rộng dần theo nhu cầu tìm kiếm thực tế.']] },
    en: { eyebrow: 'About FoodTrip', title: 'Eat well without the guesswork.', intro: 'FoodTrip helps people discover places, compare real signals, and build itineraries that fit their time, budget, and preferences.', sections: [['The problem we solve', 'Place information is scattered across maps, videos, and articles. FoodTrip brings those signals together and clearly separates community data from system-generated guidance.'], ['Product principles', 'Never invent scores for places without data; identify external review sources; and let travellers edit every itinerary suggestion instead of treating it as the only answer.'], ['Current scope', 'FoodTrip focuses on food and travel experiences in Vietnam, with live place coverage expanding through real searches.']] },
  },
  careers: {
    vi: { eyebrow: 'Tuyển dụng', title: 'Cùng xây cách khám phá Việt Nam mới.', intro: 'FoodTrip quan tâm đến những người thích sản phẩm tử tế, dữ liệu minh bạch và trải nghiệm địa phương.', sections: [['Vị trí đang mở', 'Hiện chưa có vị trí tuyển dụng chính thức. Khi có đợt tuyển mới, thông tin vai trò, phạm vi công việc và quy trình ứng tuyển sẽ được công bố tại trang này.'], ['Chúng mình coi trọng', 'Khả năng tự chủ, giao tiếp rõ ràng, tôn trọng dữ liệu người dùng và sự tò mò với ẩm thực, bản đồ và du lịch Việt Nam.']] },
    en: { eyebrow: 'Careers', title: 'Help build a better way to explore Vietnam.', intro: 'FoodTrip values thoughtful product work, transparent data, and genuine local experiences.', sections: [['Open roles', 'There are no formal openings right now. New roles, responsibilities, and application steps will be published on this page when available.'], ['What we value', 'Ownership, clear communication, respect for user data, and curiosity about Vietnamese food, maps, and travel.']] },
  },
  blog: {
    vi: { eyebrow: 'Blog ẩm thực', title: 'Gợi ý cho chuyến đi ngon hơn.', intro: 'Bắt đầu từ những địa điểm được cộng đồng FoodTrip quan tâm.', sections: [['Phở Hà Nội: chọn quán theo khẩu vị', 'Phở tái lăn, nước dùng trong hay vị đậm? So sánh mô tả và đánh giá trước khi chọn quán phù hợp.', '/explore?city=hanoi', 'Xem quán ở Hà Nội'], ['Một ngày ăn quanh Hội An', 'Kết hợp món địa phương, cà phê và phố cổ thành lịch trình vừa đủ, không chạy điểm.', '/explore?city=hoian', 'Xem quán ở Hội An'], ['Ăn ngon ở Đà Nẵng', 'Từ mì Quảng đến hải sản, hãy chọn theo khu vực và thời gian di chuyển thay vì chỉ nhìn điểm sao.', '/explore?city=danang', 'Xem quán ở Đà Nẵng'], ['Chuyện thật từ người đi trước', 'Những chuyến đi, quán ăn và lưu ý do chính người dùng FoodTrip kể lại — kèm vị trí trên bản đồ.', '/community', 'Đọc trong Cộng đồng']] },
    en: { eyebrow: 'Food blog', title: 'Ideas for a better-tasting trip.', intro: 'Start with destinations the FoodTrip community cares about.', sections: [['Choosing Hanoi pho for your taste', 'Stir-fried beef, clear broth, or a richer bowl? Compare descriptions and review signals before choosing.', '/explore?city=hanoi', 'See places in Hanoi'], ['A day of eating around Hoi An', 'Combine local dishes, coffee, and the old town into a relaxed itinerary without rushing checkpoints.', '/explore?city=hoian', 'See places in Hoi An'], ['Eating well in Da Nang', 'From mi Quang to seafood, choose by area and travel time—not only by star rating.', '/explore?city=danang', 'See places in Da Nang'], ['Real stories from travellers', 'Trips, places and tips told by FoodTrip users themselves — pinned on the map.', '/community', 'Read in Community']] },
  },
  help: {
    vi: { eyebrow: 'Trung tâm trợ giúp', title: 'Dùng FoodTrip dễ hơn.', intro: 'Câu trả lời nhanh cho những thao tác thường gặp.', sections: [['Điểm FoodTrip khác đánh giá Google thế nào?', 'Đánh giá Google là dữ liệu từ người dùng Google. Điểm phù hợp FoodTrip là gợi ý tổng hợp từ những tiêu chí đang có dữ liệu như đánh giá, khoảng cách, ngân sách và độ phổ biến.'], ['Vì sao bản đồ hoặc tìm kiếm không hiện?', 'Hãy kiểm tra kết nối mạng và cho phép vị trí nếu muốn tìm quanh bạn. Thử tải lại trang; nếu vẫn chưa được, hãy thử lại sau hoặc liên hệ hỗ trợ.'], ['Làm sao lưu dữ liệu?', 'Địa điểm có thể lưu ngay trên thiết bị. Đăng nhập để đồng bộ địa điểm, lịch trình và đặt phòng với tài khoản.'], ['Có thể sửa lịch trình không?', 'Có. Bạn có thể đổi thứ tự điểm dừng, thay địa điểm, chọn khách sạn và điều chỉnh phương tiện trước khi lưu hoặc chia sẻ.']] },
    en: { eyebrow: 'Help center', title: 'Get more from FoodTrip.', intro: 'Quick answers for the most common tasks.', sections: [['How is FoodTrip different from Google ratings?', 'Google ratings come from Google users. FoodTrip suitability is a guide combining available signals such as ratings, distance, budget, and popularity.'], ['Why is the map or search unavailable?', 'Check your connection and allow location if you want nearby results. Reload the page; if it is still unavailable, try again later or contact support.'], ['How is my data saved?', 'Places can be stored on the current device. Log in to sync places, itineraries, and bookings with your account.'], ['Can I edit an itinerary?', 'Yes. Reorder stops, replace places, select hotels, and change transport before saving or sharing.']] },
  },
  privacy: {
    vi: { eyebrow: 'Quyền riêng tư', title: 'Dữ liệu khi bạn dùng FoodTrip.', intro: 'Thông tin dưới đây mô tả các luồng xử lý dữ liệu hiện có trên website.', sections: [
      ['Tài khoản và phiên đăng nhập', 'Email và mật khẩu đăng nhập được gửi đến Supabase Auth để tạo hoặc xác thực tài khoản. Phiên đăng nhập được lưu trên trình duyệt. Lịch trình, địa điểm đã lưu và quyền đối tác được gắn với tài khoản.'],
      ['Vị trí và phòng hành trình', 'Khi bạn chủ động bật chia sẻ vị trí và cho phép trình duyệt, FoodTrip gửi tọa độ, độ chính xác, hướng và tốc độ nếu thiết bị cung cấp, cùng tên hiển thị, đến phòng hành trình. Thành viên có quyền vào phòng có thể xem vị trí hiện tại. Bạn có thể dừng chia sẻ hoặc rời phòng; hệ thống có cơ chế ẩn vị trí cũ và dọn dữ liệu. Tìm quanh đây cũng sử dụng vị trí khi bạn cho phép.'],
      ['Tin nhắn trợ lý', 'Backend có thể lưu câu hỏi tối đa 600 ký tự, ngôn ngữ, ý định, thông tin trích xuất, độ tin cậy và phản hồi hữu ích để kiểm tra và cải thiện trợ lý. Bảng này không lưu mã tài khoản; email và số điện thoại được lọc theo mẫu trước khi ghi. Cách lọc này không bảo đảm loại bỏ mọi thông tin cá nhân bạn tự nhập. Hội thoại gần đây cũng được giữ trong phiên trình duyệt.'],
      ['Liên hệ và bản tin', 'Biểu mẫu liên hệ lưu tên, email và nội dung để xử lý yêu cầu. Nếu bạn chọn gửi cho nhân viên từ trợ lý, nội dung hội thoại được gửi kèm theo luồng hỗ trợ và có thể gắn với tài khoản. Đăng ký bản tin lưu email đã nhập.'],
      ['Đặt chỗ và thanh toán', 'Đặt phòng lưu tài khoản, thông tin khách liên hệ, cơ sở, loại phòng, ngày lưu trú, số khách, giá và trạng thái thanh toán. Đặt tour lưu chuyến đi, số chỗ và thông tin liên hệ; thông tin hoàn tiền được lưu khi bạn cung cấp. Đơn vị được phân công và quản trị viên truy cập dữ liệu theo quyền để xử lý đặt chỗ. Luồng VNPay hoặc SePay xử lý tham chiếu và trạng thái giao dịch theo cấu hình.'],
      ['Nội dung và dịch vụ bên ngoài', 'Bài cộng đồng, bình luận, ảnh tải lên và đánh giá được lưu theo chức năng bạn sử dụng; nội dung công khai có thể được người khác xem. Website dùng Supabase để lưu trữ/xác thực và các dịch vụ bản đồ, tìm địa điểm, video, thời tiết hoặc thanh toán theo chức năng. Yêu cầu tìm kiếm hoặc tọa độ cần thiết có thể được gửi tới nhà cung cấp tương ứng. Khi cấu hình dịch vụ mô hình (mô hình tự huấn luyện của FoodTrip, hoặc dự phòng Google Gemini, DeepSeek), câu hỏi đã lọc email/số điện thoại và ngữ cảnh giới hạn có thể được chuyển tới dịch vụ đó.'],
      ['Dữ liệu trên thiết bị và yêu cầu hỗ trợ', 'Website lưu lựa chọn ngôn ngữ/giao diện, phiên đăng nhập, bộ nhớ đệm và một số lựa chọn/hội thoại trên trình duyệt. Bạn có thể dừng chia sẻ vị trí, đăng xuất hoặc xóa dữ liệu website trên thiết bị. Trong “Tài khoản & công việc”, bạn tự sửa thông tin cá nhân, ảnh đại diện và có thể xoá vĩnh viễn tài khoản; đơn đã thanh toán và vai trò đối tác cần xử lý qua hỗ trợ trước. Để hỏi về dữ liệu đã lưu trên máy chủ, hãy gửi yêu cầu qua trang Liên hệ.', '/contact', 'Liên hệ về dữ liệu'],
    ] },
    en: { eyebrow: 'Privacy', title: 'Data when you use FoodTrip.', intro: 'This page describes the data flows currently implemented on the website.', sections: [
      ['Account and sign-in session', 'Your email and password are sent to Supabase Auth to register or authenticate your account. The sign-in session is stored in your browser. Saved trips, places and partner permissions are associated with your account.'],
      ['Location and live trip rooms', 'When you turn on location sharing and grant browser permission, FoodTrip sends coordinates, accuracy, heading and speed where provided, along with your display name, to the live trip room. Authorized room members can see your current location. You can stop sharing or leave the room; the system includes stale-location hiding and cleanup mechanisms. Nearby search also uses location when you allow it.'],
      ['Assistant messages', 'The backend may store up to 600 characters of your question, language, intent, extracted fields, confidence and helpfulness feedback to evaluate and improve the assistant. This table does not store an account ID; email addresses and phone numbers are filtered by patterns before storage. This filtering does not guarantee removal of all personal information you enter. Recent conversation is also kept in the browser session.'],
      ['Contact and newsletter', 'The contact form stores your name, email and message to handle your request. If you send an assistant conversation to staff, its transcript is included in the support flow and may be linked to your account. Newsletter registration stores the email you enter.'],
      ['Reservations and payments', 'Hotel bookings store the account, guest contact details, property, room, stay dates, guest count, price and payment status. Tour reservations store the departure, seats and contact details; refund details are stored when you provide them. Assigned operators and administrators access records within their permissions to handle reservations. VNPay or SePay flows process transaction references and status according to configuration.'],
      ['Content and external services', 'Community posts, comments, uploaded images and reviews are stored when you use those features; other people can view public content. The site uses Supabase for storage/authentication and mapping, place search, video, weather or payment services for the relevant features. Necessary search queries or coordinates may be sent to those providers. When a model service is configured (a model trained by FoodTrip, or Google Gemini or DeepSeek as a backup), questions with emails and phone numbers filtered out and bounded context may be sent to it.'],
      ['Device storage and data enquiries', 'The site stores language/theme choices, the sign-in session, caches and some preferences/conversation in your browser. You can stop sharing location, sign out or clear website data on your device. Under “Account & work” you can edit your details and photo and permanently delete your account; paid bookings and partner roles are settled through support first. For enquiries about server-stored data, use the Contact page.', '/contact', 'Contact about your data'],
    ] },
  },
  terms: {
    vi: { eyebrow: 'Điều khoản sử dụng', title: 'Dùng FoodTrip một cách minh bạch.', intro: 'Các nguyên tắc cơ bản áp dụng khi sử dụng website.', sections: [['Thông tin và gợi ý', 'Điểm số, lịch trình và nội dung tổng hợp chỉ nhằm hỗ trợ tham khảo. Hãy xác nhận giờ mở cửa, giá và điều kiện dịch vụ trực tiếp với đơn vị cung cấp trước khi đi.'], ['Tài khoản và nội dung', 'Bạn chịu trách nhiệm với thông tin tài khoản và nội dung mình chia sẻ. Không đăng nội dung vi phạm pháp luật, xâm phạm quyền riêng tư hoặc gây hiểu nhầm về địa điểm.'], ['Dữ liệu bên thứ ba', 'Bản đồ, đánh giá, video và thông tin khách sạn có thể đến từ dịch vụ bên thứ ba và chịu điều khoản riêng của họ.'], ['Thanh toán', "Website có luồng thanh toán VNPay và chuyển khoản QR qua SePay theo cấu hình. Máy chủ kiểm tra chữ ký phản hồi VNPay hoặc thông tin webhook và số tiền/nội dung chuyển khoản SePay trước khi cập nhật đơn. VNPay sandbox và chế độ thanh toán mô phỏng/mock dùng để thử nghiệm; xác nhận thử không chứng minh đã có giao dịch tiền thật. Chỉ thanh toán khi giao diện nêu rõ phương thức, số tiền và chế độ áp dụng."]] },
    en: { eyebrow: 'Terms of use', title: 'Use FoodTrip with clarity.', intro: 'The basic rules that apply when using the website.', sections: [['Information and recommendations', 'Scores, itineraries, and aggregated content are guidance only. Confirm opening hours, prices, and service conditions directly with the provider before travelling.'], ['Accounts and content', 'You are responsible for your account information and submitted content. Do not share unlawful, privacy-invasive, or misleading material.'], ['Third-party data', 'Maps, ratings, videos, and hotel information may come from third-party services and remain subject to their terms.'], ['Payments', "The website supports VNPay and QR bank transfers through SePay according to configuration. The server checks the VNPay response signature or SePay webhook authentication, amount and transfer reference before updating a booking. VNPay sandbox and simulated/mock payments are for testing; a test confirmation is not proof of a real money transfer. Pay only after checking the displayed method, amount and applicable mode."]] },
  },
}

const CONTACT_COPY = {
  vi: { eyebrow: 'Liên hệ', title: 'Gửi lời nhắn cho FoodTrip.', intro: 'Báo lỗi dữ liệu, góp ý tính năng hoặc đề xuất hợp tác.', privacy: 'Thông tin bạn gửi chỉ được dùng để phản hồi yêu cầu này.', name: 'Tên của bạn', email: 'Email', message: 'Nội dung', send: 'Gửi lời nhắn', sending: 'Đang gửi…', success: 'FoodTrip đã nhận được lời nhắn của bạn.', error: 'Chưa gửi được lời nhắn. Hãy thử lại sau.' },
  en: { eyebrow: 'Contact', title: 'Send FoodTrip a message.', intro: 'Report a data issue, suggest a feature, or propose a partnership.', privacy: 'Your details are used only to respond to this request.', name: 'Your name', email: 'Email', message: 'Message', send: 'Send message', sending: 'Sending…', success: 'FoodTrip received your message.', error: 'Your message could not be sent. Please try again later.' },
}

export default function InfoPage({ page }) {
  const { lang } = useLanguage()
  const content = PAGES[page]?.[lang]
  if (page === 'contact') return <ContactPage />
  if (!content) return null

  const indexed = page === 'terms' || page === 'privacy' || page === 'help'
  const contents = lang === 'vi' ? 'Mục lục' : 'Contents'
  function jumpToSection(index) {
    const section = document.getElementById('info-' + index)
    section?.focus({ preventScroll: true })
    section?.scrollIntoView({ block: 'start' })
  }

  return (
    <div className="mx-auto max-w-[1100px] px-4 py-6 md:px-8 md:py-10">
      <motion.header initial="hidden" animate="show" variants={staggerContainer(0.08)} className="mb-6 max-w-[760px]">
        <motion.span variants={fadeUp} className="eyebrow eyebrow-tick">{content.eyebrow}</motion.span>
        <motion.h1 variants={fadeUp} className="mt-2 text-3xl font-bold md:text-4xl">{content.title}</motion.h1>
        <motion.p variants={fadeUp} className="mt-2 max-w-[65ch] text-base text-ink-muted">{content.intro}</motion.p>
      </motion.header>
      <div className={indexed ? 'grid grid-cols-1 items-start gap-4 md:grid-cols-[minmax(12rem,1fr)_minmax(0,2.5fr)] md:gap-6' : ''}>
        {indexed && <nav aria-label={contents} className="min-w-0 rounded-2xl border border-line bg-surface p-2 md:sticky md:top-24 md:max-h-[calc(100dvh-7rem)] md:overflow-auto">
          <div className="hidden items-center gap-2 px-3 py-2 font-bold text-herb md:flex"><ListBullets size={20} />{contents}</div>
          <select aria-label={contents} value="" onChange={e => jumpToSection(Number(e.target.value))}
            className="min-h-11 w-full min-w-0 rounded-xl bg-paper px-3 text-base font-medium md:hidden">
            <option value="" disabled>{lang === 'vi' ? 'Chuyển đến mục…' : 'Jump to section…'}</option>
            {content.sections.map(([title], i) => <option key={title} value={i}>{title}</option>)}
          </select>
          {content.sections.map(([title], i) => <button key={title} type="button" onClick={() => jumpToSection(i)}
            className="hidden min-h-11 w-full rounded-xl px-3 py-2 text-left text-sm font-medium hover:bg-paper hover:text-herb md:block">{title}</button>)}
        </nav>}
        <div className={indexed ? 'min-w-0 divide-y divide-line rounded-2xl border border-line bg-surface px-4 sm:px-6' : 'grid gap-4 sm:grid-cols-2'}>
          {content.sections.map(([title, body, to, cta], index) => (
            <motion.section key={title} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.05 }} id={'info-' + index} tabIndex={-1} className={indexed ? 'scroll-mt-28 py-5' : 'flex flex-col rounded-2xl border border-line bg-surface p-4 sm:p-5'}>
              <h2 className="text-lg font-bold">{title}</h2>
              <p className="mt-2 max-w-[68ch] flex-1 text-base leading-relaxed text-ink-muted">{body}</p>
              {to && (
                <Link to={to} className="mt-2 inline-flex min-h-11 items-center gap-1.5 self-start font-utility text-sm font-semibold text-chili hover:underline">
                  {cta} <ArrowRight size={13} />
                </Link>
              )}
            </motion.section>
          ))}
        </div>
      </div>
      <div className="mt-5 grid gap-2 sm:flex sm:flex-wrap">
        <Link to="/explore" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-chili px-5 py-3 font-utility text-sm font-semibold text-chili-ink">{lang === 'vi' ? 'Khám phá địa điểm' : 'Explore places'}<ArrowRight size={14} /></Link>
        <Link to="/plan" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-line-strong px-5 py-3 font-utility text-sm font-semibold hover:border-chili hover:text-chili"><MapTrifold size={14} />{lang === 'vi' ? 'Tạo lịch trình' : 'Plan a trip'}</Link>
      </div>
    </div>
  )
}

function ContactPage() {
  const { lang } = useLanguage()
  const c = CONTACT_COPY[lang]
  const [status, setStatus] = useState('idle')
  const [form, setForm] = useState({ name: '', email: '', message: '' })

  async function submit(event) {
    event.preventDefault()
    if (!hasSupabase) return setStatus('error')
    setStatus('sending')
    const { error } = await supabase.from('contact_messages').insert({
      name: form.name.trim(), email: form.email.trim(), message: form.message.trim(),
    })
    if (error) return setStatus('error')
    setForm({ name: '', email: '', message: '' })
    setStatus('success')
  }

  return (
    <div className="mx-auto max-w-[760px] px-4 py-6 md:px-8 md:py-10">
      <span className="eyebrow eyebrow-tick">{c.eyebrow}</span>
      <h1 className="mt-3 text-3xl font-bold md:text-4xl">{c.title}</h1>
      <p className="mt-3 text-base text-ink-muted">{c.intro}</p>
      <form onSubmit={submit} className="mt-5 grid gap-4 rounded-2xl border border-line bg-surface p-4 sm:grid-cols-2 sm:p-6 sm:[&>*:nth-child(n+3)]:col-span-full">
        <label className="grid min-w-0 gap-1.5 text-sm font-semibold">{c.name}<input required maxLength={120} value={form.name} onChange={(e) => setForm((v) => ({ ...v, name: e.target.value }))} className="min-h-11 w-full min-w-0 rounded-xl border border-line-strong bg-paper/50 px-3 py-2.5 text-base font-normal text-ink focus:border-herb" /></label>
        <label className="grid min-w-0 gap-1.5 text-sm font-semibold">{c.email}<input required autoComplete="email" type="email" maxLength={200} value={form.email} onChange={(e) => setForm((v) => ({ ...v, email: e.target.value }))} className="min-h-11 w-full min-w-0 rounded-xl border border-line-strong bg-paper/50 px-3 py-2.5 text-base font-normal text-ink focus:border-herb" /></label>
        <label className="grid min-w-0 gap-1.5 text-sm font-semibold">{c.message}<textarea required minLength={10} maxLength={3000} rows={6} value={form.message} onChange={(e) => setForm((v) => ({ ...v, message: e.target.value }))} className="resize-y min-h-11 w-full min-w-0 rounded-xl border border-line-strong bg-paper/50 px-3 py-2.5 text-base font-normal text-ink focus:border-herb" /></label>
        <button type="submit" disabled={status === 'sending'} className="inline-flex items-center justify-center gap-2 rounded-full bg-chili px-6 py-3 font-utility text-sm font-semibold text-chili-ink disabled:opacity-60 sm:justify-self-start"><EnvelopeSimple size={15} />{status === 'sending' ? c.sending : c.send}</button>
        {status === 'success' && <p role="status" className="flex items-center gap-2 text-sm text-herb"><CheckCircle size={16} />{c.success}</p>}
        {status === 'error' && <p role="alert" className="flex items-center gap-2 text-sm text-chili"><Question size={16} />{c.error}</p>}
        <p className="flex items-start gap-2 text-xs leading-relaxed text-ink-muted"><ShieldCheck size={14} className="mt-0.5 shrink-0" />{c.privacy}</p>
      </form>
    </div>
  )
}
