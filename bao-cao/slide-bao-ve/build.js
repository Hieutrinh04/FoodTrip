// Slide deck for the FoodTrip graduation defence.
//
// Laid out after the faculty's templates:
//   - "Slide báo cáo_chờ góp ý.pptx": two cover slides (council, then topic), an agenda of five
//     numbered parts, a divider slide before each part, content slides titled "0N. PHẦN — Chủ đề",
//     a navy footer bar with name, class and university, and a closing thank-you slide.
//   - "mau-ppt.pptx": 20 x 11.25 in canvas, Maven Pro bold headings, navy 002C67 / cyan 45D0FC /
//     red FF3131 palette, wave background on the covers, TDMU logo, navy header bar.
// The template embeds Maven Pro bold; it is copied into the deck after writing (embedFont) so the
// headings look the same on a machine without the font installed.
const fs = require('fs')
const path = require('path')
const pptxgen = require('pptxgenjs')
const { applyTheme } = require('./apply_theme.js')

const OUT = process.argv[2] || 'FoodTrip_BaoVe.pptx'
const IMG = path.join(__dirname, 'img')
const FONT_FILE = path.join(__dirname, 'fonts', 'MavenPro-Bold.fntdata')

const STUDENT = 'Trịnh Minh Hiếu'
const CLASS = 'D22CNTT02'
const ADVISOR = 'ThS. Trần Bá Minh Sơn'
const TOPIC = 'Xây dựng website hỗ trợ du lịch tự túc FoodTrip'
// Not in the report yet: the major code and the defence date. Left visibly blank to fill in.
const MAJOR_CODE = '[bổ sung]'
const DATE_LINE = 'ngày … tháng … năm 2026'

const THEME = {
  name: 'TDMU FoodTrip',
  headFontFace: 'Maven Pro',
  bodyFontFace: 'Calibri',
  colors: {
    dk1: '1F2D3D', lt1: 'FFFFFF', dk2: '002C67', lt2: 'C0F2F3',
    accent1: '085DA0', accent2: 'FF3131', accent3: '45D0FC', accent4: '6B7C93', accent5: '065F46', accent6: '0070C0',
    hlink: '085DA0', folHlink: '6B7C93',
  },
}
const HEAD = 'Maven Pro'
const BODY = 'Calibri'
// Light tints that have no theme slot.
const TINT = { card: 'F4F9FD', cardLine: 'BFD7EA', red: 'FFF1F0', green: 'F0FFF4' }

const pres = new pptxgen()
pres.defineLayout({ name: 'TDMU_16x9', width: 20, height: 11.25 })
pres.layout = 'TDMU_16x9'
pres.title = TOPIC
pres.author = STUDENT
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace }
const C = pres.SchemeColor
const LOGO = path.join(IMG, 'logo-tdmu.png')
const FOOTER = `${STUDENT}  —  ${CLASS}  —  Đại học Thủ Dầu Một`

// --- layouts -------------------------------------------------------------------
pres.defineSlideMaster({
  title: 'COVER',
  background: { path: path.join(IMG, 'mau-nen-bia.jpg') },
  objects: [
    { image: { path: LOGO, x: 8.27, y: 0.42, w: 3.45, h: 1.34, altText: 'Logo Trường Đại học Thủ Dầu Một' } },
  ],
})
pres.defineSlideMaster({
  title: 'SECTION',
  background: { color: 'FFFFFF' },
  objects: [
    { rect: { x: 0, y: 0, w: 0.24, h: 11.25, fill: { color: C.accent2 }, line: { color: C.accent2 } } },
    { rect: { x: 0, y: 5.0, w: 20, h: 0.02, fill: { color: C.accent3 }, line: { color: C.accent3 } } },
    { placeholder: { options: { name: 'number', type: 'body', x: 0.6, y: 2.6, w: 18.8, h: 2.4, fontFace: HEAD, fontSize: 144, bold: true, color: C.accent3, align: 'center', valign: 'bottom', margin: 0 }, text: '' } },
    { placeholder: { options: { name: 'title', type: 'title', x: 1.0, y: 5.6, w: 18.0, h: 2.4, fontFace: HEAD, fontSize: 54, bold: true, color: C.text2, align: 'center', valign: 'middle', margin: 0 }, text: '' } },
    { image: { path: LOGO, x: 7.6, y: 8.5, w: 4.8, h: 1.86, altText: 'Logo Trường Đại học Thủ Dầu Một' } },
  ],
})
pres.defineSlideMaster({
  title: 'CONTENT',
  background: { color: 'FFFFFF' },
  margin: [1.6, 0.6, 0.6, 0.6],
  objects: [
    { rect: { x: 0, y: 0, w: 20, h: 1.4, fill: { color: C.text2 }, line: { color: C.text2 } } },
    { image: { path: LOGO, x: 0.3, y: 0.13, w: 2.8, h: 1.09, altText: 'Logo Trường Đại học Thủ Dầu Một' } },
    { placeholder: { options: { name: 'title', type: 'title', x: 3.4, y: 0, w: 16.2, h: 1.4, fontFace: HEAD, fontSize: 30, bold: true, color: C.background1, align: 'left', valign: 'middle', margin: 0 }, text: '' } },
    { rect: { x: 0, y: 10.8, w: 20, h: 0.45, fill: { color: C.text2 }, line: { color: C.text2 } } },
    { text: { text: FOOTER, options: { x: 0.4, y: 10.8, w: 15, h: 0.45, fontFace: HEAD, fontSize: 16, bold: true, color: C.background2, valign: 'middle', margin: 0 } } },
  ],
  slideNumber: { x: 18.6, y: 10.84, w: 1.0, h: 0.37, fontFace: HEAD, fontSize: 16, bold: true, color: C.background2, align: 'right' },
})
pres.defineSlideMaster({ title: 'PLAIN', background: { color: 'FFFFFF' } })

// --- helpers ---------------------------------------------------------------------
function pngSize(file) {
  const b = fs.readFileSync(file)
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) }
}
const shadow = () => ({ type: 'outer', color: '000000', opacity: 0.16, blur: 10, offset: 3, angle: 90 })
const text = (s, value, opts) => s.addText(value, { margin: 0, isTextBox: true, fontFace: BODY, color: C.text1, ...opts })

/** An image fitted inside a box, centred, with a soft frame and an optional caption below. */
function picture(slide, file, box, opts = {}) {
  const p = path.join(IMG, file)
  const { w, h } = pngSize(p)
  let iw = box.w, ih = box.w * h / w
  const room = box.h - (opts.caption ? 0.5 : 0)
  if (ih > room) { ih = room; iw = room * w / h }
  const x = box.x + (box.w - iw) / 2, y = box.y + (opts.top ? 0 : (room - ih) / 2)
  slide.addImage({ path: p, x, y, w: iw, h: ih, altText: opts.alt || file, objectName: opts.name || file, ...(opts.frame === false ? {} : { shadow: shadow() }) })
  if (opts.caption) text(slide, opts.caption, { x: box.x, y: y + ih + 0.1, w: box.w, h: 0.4, fontSize: 17, italic: true, bold: true, color: C.text2, align: 'center' })
  return { x, y, w: iw, h: ih }
}

/** A navy square with a cyan number, as on the template's agenda. */
function badge(slide, n, x, y, d = 0.7, fill = C.text2, color = C.accent3) {
  slide.addShape(pres.shapes.RECTANGLE, { x, y, w: d, h: d, fill: { color: fill }, line: { color: fill }, objectName: `badge ${n}` })
  text(slide, String(n).padStart(2, '0'), { x, y, w: d, h: d, fontFace: HEAD, fontSize: d > 0.6 ? 22 : 16, bold: true, color, align: 'center', valign: 'middle' })
}

/** A white row with a red bar on its left: the template's "Lý do chọn đề tài" item. */
function reasonRow(slide, x, y, w, h, head, body, opts = {}) {
  slide.addShape(pres.shapes.RECTANGLE, { x, y, w, h, fill: { color: 'FFFFFF' }, line: { color: C.accent1, width: 0.75 }, shadow: shadow(), objectName: `mục ${head}` })
  slide.addShape(pres.shapes.RECTANGLE, { x, y, w: 0.16, h, fill: { color: opts.bar || C.accent2 }, line: { color: opts.bar || C.accent2 }, objectName: `vạch ${head}` })
  text(slide, head, { x: x + 0.4, y: y + 0.12, w: w - 0.6, h: 0.62, fontFace: HEAD, fontSize: opts.headSize || 26, bold: true, color: C.text2, valign: 'middle' })
  text(slide, body, { x: x + 0.4, y: y + 0.78, w: w - 0.6, h: h - 0.9, fontSize: opts.size || 24, valign: 'top' })
}

/** A panel with a coloured header strip: the template's MỤC TIÊU / PHẠM VI / KẾT QUẢ boxes. */
function panel(slide, x, y, w, h, head, opts = {}) {
  slide.addShape(pres.shapes.RECTANGLE, { x, y, w, h, fill: { color: opts.fill || 'FFFFFF' }, line: { color: opts.line || C.accent1, width: 1 }, objectName: `khung ${head}` })
  slide.addShape(pres.shapes.RECTANGLE, { x, y, w, h: 0.9, fill: { color: opts.headFill || C.text2 }, line: { color: opts.line || opts.headFill || C.text2, width: 1 }, objectName: `tiêu đề ${head}` })
  text(slide, head, { x: x + 0.3, y, w: w - 0.6, h: 0.9, fontFace: HEAD, fontSize: 24, bold: true, color: opts.headColor || C.background1, align: opts.align || 'left', valign: 'middle' })
}

/** A big number with a label below. */
function stat(slide, x, y, w, value, label, color = C.text2) {
  text(slide, value, { x, y, w, h: 1.0, fontFace: HEAD, fontSize: 48, bold: true, color })
  text(slide, label, { x, y: y + 1.0, w, h: 0.75, fontSize: 19, color: C.accent4, valign: 'top' })
}

function bullets(items, size = 24, color = C.text1) {
  return items.map((t, i) => ({ text: t, options: { bullet: { indent: 24 }, breakLine: i < items.length - 1, fontSize: size, color, paraSpaceAfter: 16 } }))
}

function content(section, title) {
  const s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: section })
  s.addText(title, { placeholder: 'title' })
  return s
}

function divider(section, n, title, notes) {
  pres.addSection({ title: section })
  const s = pres.addSlide({ masterName: 'SECTION', sectionTitle: section })
  s.addText(n, { placeholder: 'number' })
  s.addText(title, { placeholder: 'title' })
  if (notes) s.addNotes(notes)
  return s
}

/** The label / value rows on the two cover slides. */
function coverInfo(s) {
  const label = { fontFace: HEAD, fontSize: 34, bold: true, color: C.text2, valign: 'middle' }
  const value = { fontFace: HEAD, fontSize: 34, bold: true, color: C.accent2, valign: 'middle' }
  text(s, 'NGÀNH:', { x: 1.2, y: 6.05, w: 2.4, h: 0.8, ...label })
  text(s, 'CÔNG NGHỆ THÔNG TIN', { x: 3.6, y: 6.05, w: 7.6, h: 0.8, ...value })
  text(s, 'MÃ NGÀNH:', { x: 11.6, y: 6.05, w: 3.2, h: 0.8, ...label })
  text(s, MAJOR_CODE, { x: 14.8, y: 6.05, w: 3.6, h: 0.8, ...value })
  text(s, 'SINH VIÊN:', { x: 1.2, y: 7.05, w: 3.6, h: 0.8, ...label })
  text(s, STUDENT.toUpperCase(), { x: 4.9, y: 7.05, w: 9.0, h: 0.8, ...value })
  text(s, 'GIẢNG VIÊN HƯỚNG DẪN:', { x: 1.2, y: 8.0, w: 7.0, h: 0.8, ...label })
  text(s, 'ThS. ' + ADVISOR.replace('ThS. ', '').toUpperCase(), { x: 8.3, y: 8.0, w: 9.0, h: 0.8, ...value })
  text(s, `Thành phố Hồ Chí Minh, ${DATE_LINE}`, { x: 2, y: 9.2, w: 16, h: 0.7, fontFace: HEAD, fontSize: 26, bold: true, color: C.text2, align: 'center', valign: 'middle' })
}

// --- Bìa -------------------------------------------------------------------------
pres.addSection({ title: 'Mở đầu' })
let s = pres.addSlide({ masterName: 'COVER', sectionTitle: 'Mở đầu' })
text(s, 'VIỆN CÔNG NGHỆ SỐ', { x: 5, y: 1.95, w: 10, h: 0.75, fontFace: HEAD, fontSize: 36, bold: true, color: C.accent6, align: 'center', valign: 'middle' })
text(s, 'HỘI ĐỒNG', { x: 4, y: 2.65, w: 12, h: 1.55, fontFace: HEAD, fontSize: 80, bold: true, color: C.accent2, align: 'center', valign: 'middle' })
text(s, 'ĐỒ ÁN TỐT NGHIỆP', { x: 2, y: 4.15, w: 16, h: 1.5, fontFace: HEAD, fontSize: 66, bold: true, color: C.text2, align: 'center', valign: 'middle' })
coverInfo(s)
s.addNotes('Kính thưa hội đồng, kính thưa quý thầy cô.')

s = pres.addSlide({ masterName: 'COVER', sectionTitle: 'Mở đầu' })
text(s, 'VIỆN CÔNG NGHỆ SỐ', { x: 5, y: 1.95, w: 10, h: 0.75, fontFace: HEAD, fontSize: 36, bold: true, color: C.accent6, align: 'center', valign: 'middle' })
text(s, 'ĐỒ ÁN TỐT NGHIỆP', { x: 2, y: 2.7, w: 16, h: 1.3, fontFace: HEAD, fontSize: 60, bold: true, color: C.text2, align: 'center', valign: 'middle' })
text(s, TOPIC.toUpperCase(), { x: 1.5, y: 4.05, w: 17, h: 1.75, fontFace: HEAD, fontSize: 40, bold: true, color: C.accent2, align: 'center', valign: 'middle' })
coverInfo(s)
s.addNotes(`Em là ${STUDENT}, lớp ${CLASS}. Hôm nay em xin trình bày đề tài “${TOPIC}”, dưới sự hướng dẫn của thầy ${ADVISOR.replace('ThS. ', '')}.`)

s = content('Mở đầu', 'NỘI DUNG TRÌNH BÀY')
const agenda = [
  ['01', 'TỔNG QUAN ĐỀ TÀI', 'Lý do chọn đề tài, mục tiêu và phạm vi'],
  ['02', 'CÔNG NGHỆ SỬ DỤNG', 'Nền tảng, dịch vụ và kiến trúc tổng thể'],
  ['03', 'PHÂN TÍCH & THIẾT KẾ', 'Use case, thuật toán lập lịch, trợ lý AI, thanh toán, cơ sở dữ liệu'],
  ['04', 'GIAO DIỆN & KẾT QUẢ', 'Giao diện chương trình, chia sẻ quán từ video, kết quả kiểm thử'],
  ['05', 'KẾT LUẬN & HƯỚNG PHÁT TRIỂN', 'Kết quả đạt được, hạn chế và hướng phát triển'],
]
const agendaPos = [[0.5, 1.7], [7.0, 1.7], [13.5, 1.7], [3.7, 6.2], [10.2, 6.2]]
agenda.forEach(([n, h, d], i) => {
  const [x, y] = agendaPos[i]
  s.addShape(pres.shapes.RECTANGLE, { x, y, w: 6, h: 4, fill: { color: 'FFFFFF' }, line: { color: C.accent1, width: 1 }, shadow: shadow(), objectName: `phần ${n}` })
  s.addShape(pres.shapes.RECTANGLE, { x, y, w: 6, h: 1.1, fill: { color: C.text2 }, line: { color: C.text2 }, objectName: `tiêu đề phần ${n}` })
  text(s, n, { x, y, w: 1.3, h: 1.1, fontFace: HEAD, fontSize: 44, bold: true, color: C.accent3, align: 'center', valign: 'middle' })
  text(s, h, { x: x + 1.3, y, w: 4.55, h: 1.1, fontFace: HEAD, fontSize: 21, bold: true, color: C.background1, valign: 'middle' })
  text(s, d, { x: x + 0.3, y: y + 1.4, w: 5.4, h: 2.3, fontSize: 24, color: C.text1, valign: 'top' })
})
s.addNotes('Bài trình bày gồm năm phần: tổng quan đề tài, công nghệ sử dụng, phân tích và thiết kế, giao diện và kết quả, cuối cùng là kết luận và hướng phát triển.')

// --- 01. Tổng quan -------------------------------------------------------------------
divider('Tổng quan đề tài', '01', 'TỔNG QUAN ĐỀ TÀI')

s = content('Tổng quan đề tài', '01. TỔNG QUAN — Lý do chọn đề tài')
const reasons = [
  ['Thông tin rời rạc', 'Quán ngon nằm rải rác trong bài review, video TikTok, YouTube; tên quán ẩn trong lời nói và phụ đề.'],
  ['Lập lịch thủ công', 'Du khách tự ghép giờ mở cửa, khoảng cách và ngân sách thành lịch trình cho từng ngày, từng bữa.'],
  ['Đặt chỗ tách biệt', 'Đặt phòng, đặt tour, thanh toán ở nơi khác; khách sạn, đơn vị tour nhỏ khó tiếp cận du khách.'],
  ['Giải pháp đề xuất', 'FoodTrip gom cả hành trình vào một nơi: khám phá ẩm thực → lập lịch trình → đặt phòng, tour → chia sẻ trải nghiệm.'],
]
reasons.forEach(([h, d], i) => reasonRow(s, 0.6, 1.7 + i * 2.2, 18.8, 1.95, h, d, i === 3 ? { bar: C.accent1 } : {}))
s.addNotes('Du lịch tự túc gắn với ẩm thực ngày càng phổ biến, nhưng khâu chuẩn bị còn thủ công: thông tin quán rời rạc trong video, người dùng tự ghép lịch trình, rồi lại sang ứng dụng khác để đặt phòng, đặt tour. FoodTrip gom bốn bước này vào một website.')

s = content('Tổng quan đề tài', '01. TỔNG QUAN — Mục tiêu và phạm vi')
s.addShape(pres.shapes.RECTANGLE, { x: 0.5, y: 1.7, w: 9.2, h: 8.85, fill: { color: C.text2 }, line: { color: C.text2 }, objectName: 'khung mục tiêu' })
text(s, 'MỤC TIÊU', { x: 0.5, y: 1.75, w: 9.2, h: 0.95, fontFace: HEAD, fontSize: 32, bold: true, color: C.accent3, align: 'center', valign: 'middle' })
const goals = [['Cốt lõi', 'Khám phá quán trên bản đồ; lập lịch trình theo ngày, khung giờ từ biểu mẫu hoặc một câu mô tả; lưu, chia sẻ, xuất Excel, PDF.'],
  ['Hệ sinh thái', 'Đặt phòng khách sạn đối tác, thanh toán chuyển khoản QR; đặt và thanh toán tour; cổng đối tác, đơn vị tour, quản trị.'],
  ['Mở rộng và AI', 'Chia sẻ quán từ video; trợ lý FoodTrip với mô hình PhoBERT tự huấn luyện và Gemini; chuyến đi nhóm theo thời gian thực.']]
goals.forEach(([h, d], i) => {
  const y = 2.85 + i * 2.55
  badge(s, i + 1, 0.85, y + 0.05, 0.62, C.accent3, C.text2)
  text(s, h, { x: 1.75, y, w: 7.7, h: 0.7, fontFace: HEAD, fontSize: 24, bold: true, color: C.accent3, valign: 'middle' })
  text(s, d, { x: 1.75, y: y + 0.75, w: 7.7, h: 1.6, fontSize: 22, color: C.background1, valign: 'top' })
})
panel(s, 10.2, 1.7, 9.3, 8.85, 'PHẠM VI', { headFill: C.background2, headColor: C.text2, align: 'center' })
const scope = [['12', 'tỉnh, thành phố du lịch có danh mục quán'], ['5', 'nhóm người dùng: khách, thành viên, đối tác lưu trú, đơn vị tour, quản trị viên'],
  ['599', 'địa điểm thật thu thập qua Google Places, cùng 266 video review'], ['Web', 'chạy trên trình duyệt máy tính và điện thoại; song ngữ Việt – Anh']]
scope.forEach(([v, d], i) => {
  const y = 2.85 + i * 1.9
  text(s, v, { x: 10.5, y, w: 2.6, h: 1.4, fontFace: HEAD, fontSize: 44, bold: true, color: i % 2 ? C.accent1 : C.text2, valign: 'middle' })
  text(s, d, { x: 13.2, y, w: 6.0, h: 1.4, fontSize: 22, color: C.text1, valign: 'middle' })
})
s.addNotes('Mục tiêu chia ba nhóm: cốt lõi là khám phá và lập lịch trình; hệ sinh thái là đặt chỗ, thanh toán và các cổng quản lý; mở rộng là các chức năng AI. Phạm vi dữ liệu tập trung ở 12 tỉnh, thành phố du lịch, phục vụ năm nhóm người dùng.')

// --- 02. Công nghệ -------------------------------------------------------------------
divider('Công nghệ sử dụng', '02', 'CÔNG NGHỆ SỬ DỤNG')

s = content('Công nghệ sử dụng', '02. CÔNG NGHỆ SỬ DỤNG')
const tech = [['Giao diện', 'React 19, Vite, Tailwind CSS 4; Three.js, React Three Fiber cho khám phá 3D'],
  ['Máy chủ Supabase', 'PostgreSQL với Row Level Security, Auth, Realtime, Storage, pg_cron'],
  ['Edge Functions', '23 hàm TypeScript chạy Deno: thanh toán, trợ lý, nhận diện quán, địa điểm'],
  ['Bản đồ, địa điểm', 'MapLibre GL, Track-Asia, Google Places, YouTube Data API, Open-Meteo'],
  ['Trí tuệ nhân tạo', 'PhoBERT tự huấn luyện (ONNX int8 trên Render), Gemini API có kiểm soát'],
  ['Thanh toán, kiểm thử', 'SePay chuyển khoản QR, VNPay sandbox; node --test, PGlite, Playwright']]
tech.forEach(([h, d], i) => {
  const x = 0.6 + (i % 3) * 6.3, y = 1.75 + Math.floor(i / 3) * 4.5
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w: 5.9, h: 4.15, rectRadius: 0.2, fill: { color: 'FFFFFF' }, line: { color: TINT.cardLine, width: 1 }, shadow: shadow(), objectName: `công nghệ ${h}` })
  badge(s, i + 1, x + 0.35, y + 0.35, 0.7, C.accent1, C.background1)
  text(s, h, { x: x + 1.25, y: y + 0.35, w: 4.45, h: 0.7, fontFace: HEAD, fontSize: 24, bold: true, color: C.accent1, valign: 'middle' })
  text(s, d, { x: x + 0.35, y: y + 1.35, w: 5.2, h: 2.6, fontSize: 24, color: C.text1, valign: 'top' })
})
s.addNotes('Giao diện dùng React 19 và Vite; chế độ khám phá 3D dựng bằng Three.js qua React Three Fiber. Máy chủ là Supabase: PostgreSQL với bảo mật cấp dòng, xác thực, đồng bộ thời gian thực và 23 Edge Function. Bản đồ dùng MapLibre và Track-Asia. Phần AI gồm mô hình PhoBERT em tự huấn luyện và Gemini. Thanh toán qua SePay; kiểm thử bằng node test, PGlite và Playwright.')

s = content('Công nghệ sử dụng', '02. CÔNG NGHỆ — Kiến trúc tổng thể')
picture(s, '2.1-kien-truc.png', { x: 0.6, y: 1.7, w: 10.6, h: 8.85 }, { alt: 'Sơ đồ kiến trúc ba tầng' })
panel(s, 11.7, 1.7, 7.8, 8.85, 'ĐIỂM CHÍNH')
text(s, bullets(['Ba tầng: trình duyệt – Supabase – dịch vụ bên ngoài', 'Mọi truy vấn kèm JWT; PostgreSQL kiểm tra quyền bằng RLS trên từng bảng',
  'Khoá bí mật chỉ nằm ở Edge Functions; trình duyệt không giữ khoá trả phí', 'SePay gọi webhook khi tiền về; pg_cron chạy 9 tác vụ định kỳ'], 24), { x: 12.0, y: 2.9, w: 7.2, h: 7.4, valign: 'top' })
s.addNotes('Kiến trúc ba tầng. Trình duyệt chạy ứng dụng React, gọi Supabase kèm JWT; quyền truy cập do PostgreSQL kiểm tra bằng RLS. Những tích hợp cần khoá bí mật đi qua Edge Function. SePay gọi lại máy chủ qua webhook, còn pg_cron lo các tác vụ định kỳ như huỷ đơn quá hạn.')

// --- 03. Phân tích thiết kế ----------------------------------------------------------
divider('Phân tích và thiết kế', '03', 'PHÂN TÍCH VÀ THIẾT KẾ')

s = content('Phân tích và thiết kế', '03. PHÂN TÍCH & THIẾT KẾ — Use case tổng quát')
picture(s, '3.1-uc-tong-quat.png', { x: 0.6, y: 1.65, w: 11.2, h: 8.95 }, { alt: 'Sơ đồ use case tổng quát' })
text(s, 'NĂM TÁC NHÂN', { x: 12.3, y: 1.65, w: 7.1, h: 0.65, fontFace: HEAD, fontSize: 24, bold: true, color: C.text2, valign: 'middle' })
const actors = [['Khách vãng lai', 'Khám phá, vòng quay, trợ lý, đăng ký'], ['Thành viên', 'Lập lịch, đặt phòng, đặt tour, cộng đồng'], ['Đối tác lưu trú', 'Phòng, lịch giá, xử lý đơn, ưu đãi'],
  ['Đơn vị tour', 'Tour, lịch khởi hành, xác nhận giữ chỗ'], ['Quản trị viên', 'Duyệt đối tác, kiểm duyệt, đối soát']]
actors.forEach(([h, d], i) => reasonRow(s, 12.3, 2.45 + i * 1.62, 7.1, 1.45, h, d, { headSize: 22, size: 20 }))
s.addNotes('Hệ thống có năm tác nhân. Thành viên kế thừa toàn bộ quyền của khách vãng lai. Đối tác lưu trú, đơn vị tour và quản trị viên có cổng làm việc riêng, quyền được kiểm tra theo từng cơ sở, từng đơn vị.')

s = content('Phân tích và thiết kế', '03. PHÂN TÍCH & THIẾT KẾ — Thuật toán lập lịch trình')
s.addShape(pres.shapes.RECTANGLE, { x: 0.6, y: 1.7, w: 18.8, h: 1.75, fill: { color: C.text2 }, line: { color: C.text2 }, objectName: 'công thức' })
text(s, 'Chấm điểm bằng mô hình tổng có trọng số (WSM)', { x: 1.0, y: 1.8, w: 18, h: 0.55, fontSize: 20, bold: true, color: C.background2, valign: 'middle' })
text(s, 'Điểm = 0,30·Sở thích + 0,25·Đánh giá + 0,20·Khoảng cách + 0,15·Ngân sách + 0,10·Độ phổ biến', { x: 1.0, y: 2.4, w: 18, h: 0.85, fontFace: HEAD, fontSize: 27, bold: true, color: C.background1, valign: 'middle' })
const steps = [['Lấy địa điểm', 'từ danh mục quán và bản đồ'], ['Xếp vào khung giờ', 'đúng loại bữa, đang mở cửa'], ['Tối ưu thứ tự', '2-opt kết hợp hoán đổi (TSP có khung giờ)'], ['Hoàn thiện', 'thời tiết, tuyến đường, ước tính chi phí']]
steps.forEach(([h, d], i) => {
  const y = 3.95 + i * 1.65
  badge(s, i + 1, 0.6, y, 0.75)
  text(s, h, { x: 1.6, y: y - 0.1, w: 8.0, h: 0.6, fontFace: HEAD, fontSize: 23, bold: true, color: C.text2, valign: 'middle' })
  text(s, d, { x: 1.6, y: y + 0.5, w: 8.0, h: 0.6, fontSize: 21, color: C.accent4, valign: 'middle' })
})
picture(s, 'ui36.png', { x: 10.2, y: 3.8, w: 9.2, h: 6.8 }, { alt: 'Lịch trình được tạo', caption: 'Lịch trình 2 ngày ở Hà Nội' })
s.addNotes('Mỗi địa điểm được chấm điểm theo năm tiêu chí với trọng số như công thức. Sau đó hệ thống xếp vào từng khung giờ, chỉ chọn quán đúng loại bữa và đang mở cửa, rồi tối ưu thứ tự tham quan trong ngày bằng 2-opt kết hợp hoán đổi, tức một heuristic cho bài toán người du lịch có ràng buộc khung giờ. Khi nguồn không có giá, hệ thống không tự bịa điểm thành phần.')

s = content('Phân tích và thiết kế', '03. PHÂN TÍCH & THIẾT KẾ — Trợ lý FoodTrip')
const pipe = [['Bộ quy tắc', 'đọc ý định trước, chạy ngay'], ['PhoBERT tự huấn luyện', 'dùng khi luật < 0,7 và mô hình ≥ 0,8'], ['Tìm 71 mục hỏi – đáp', 'bộ tìm đã huấn luyện (RAG)'], ['Gemini diễn đạt', 'câu tính toán không gửi cho AI']]
pipe.forEach(([h, d], i) => {
  const x = 0.6 + i * 4.75
  const fill = i % 2 ? C.accent1 : C.text2
  s.addShape(pres.shapes.RECTANGLE, { x, y: 1.7, w: 4.3, h: 1.9, fill: { color: fill }, line: { color: fill }, objectName: `bước trợ lý ${h}` })
  text(s, h, { x: x + 0.25, y: 1.82, w: 3.8, h: 0.85, fontFace: HEAD, fontSize: 21, bold: true, color: C.background1, valign: 'middle' })
  text(s, d, { x: x + 0.25, y: 2.7, w: 3.8, h: 0.75, fontSize: 18, color: C.background2, valign: 'top' })
  if (i < pipe.length - 1) s.addShape(pres.shapes.CHEVRON, { x: x + 4.38, y: 2.45, w: 0.3, h: 0.42, fill: { color: C.accent3 }, line: { color: C.accent3 }, objectName: `mũi tên trợ lý ${i}` })
})
s.addChart(pres.charts.BAR, [
  { name: 'Chỉ dùng quy tắc', labels: ['Tập kiểm thử sinh tự động', 'Tập câu viết tay'], values: [911, 938] },
  { name: 'Quy tắc + PhoBERT', labels: ['Tập kiểm thử sinh tự động', 'Tập câu viết tay'], values: [971, 984] },
], {
  x: 0.6, y: 4.0, w: 11.0, h: 6.55, barDir: 'col', barGrouping: 'clustered', chartColors: [THEME.colors.accent3, THEME.colors.dk2],
  showTitle: true, title: 'Độ chính xác đọc ý định (%)', titleFontSize: 20, titleColor: THEME.colors.dk2, titleFontFace: '+mj-lt',
  showValue: true, dataLabelPosition: 'outEnd', dataLabelFontSize: 18, dataLabelColor: THEME.colors.dk1, dataLabelFormatCode: '0\\,0', dataLabelFontFace: '+mn-lt',
  valAxisMinVal: 800, valAxisMaxVal: 1000, valAxisHidden: true, valGridLine: { style: 'none' }, catGridLine: { style: 'none' },
  catAxisLabelColor: THEME.colors.accent4, catAxisLabelFontSize: 18, catAxisLabelFontFace: '+mn-lt',
  showLegend: true, legendPos: 'b', legendFontSize: 18, legendFontFace: '+mn-lt', legendColor: THEME.colors.accent4,
})
stat(s, 12.4, 4.3, 7.0, '73,8%', 'bộ tìm câu trả lời chọn đúng mục ở vị trí đầu (so khớp từ: 48,5%)', C.accent1)
stat(s, 12.4, 7.0, 7.0, '30', 'cuộc trò chuyện gần nhất được lưu cho mỗi thành viên, mở lại trên máy khác')
s.addNotes('Trợ lý chạy theo bốn bước. Bộ quy tắc đọc ý định trước; chỉ khi quy tắc kém chắc chắn mà mô hình PhoBERT em tự huấn luyện đủ chắc thì mới dùng mô hình. Cách kết hợp này nâng độ chính xác từ 91,1 lên 97,1% và từ 93,8 lên 98,4%. Câu trả lời lấy từ 71 mục hỏi đáp, Gemini chỉ diễn đạt lại; các câu tính toán như giá, lịch trình, đơn của tôi không gửi cho AI.')

s = content('Phân tích và thiết kế', '03. PHÂN TÍCH & THIẾT KẾ — Đặt phòng và thanh toán QR')
picture(s, 'thanh-toan-qr.png', { x: 0.6, y: 1.7, w: 11.0, h: 8.85 }, { alt: 'Trang thanh toán QR' })
const pay = [['Khoá tồn phòng', 'từng đêm trong một giao dịch: hai người tranh phòng cuối, chỉ một người thành công'], ['Giữ phòng 30 phút', 'đơn có mã thanh toán FT… duy nhất'],
  ['VietQR', 'đã điền sẵn số tiền và nội dung'], ['Webhook SePay', 'xác thực khoá API, đối chiếu tài khoản, mã đơn, số tiền'], ['Tự huỷ khi quá hạn', 'tác vụ định kỳ trả phòng; thiếu tiền được lưu để đối soát']]
pay.forEach(([h, d], i) => {
  const y = 1.75 + i * 1.77
  badge(s, i + 1, 12.1, y + 0.05, 0.65)
  text(s, h, { x: 13.0, y, w: 6.4, h: 0.6, fontFace: HEAD, fontSize: 22, bold: true, color: C.text2, valign: 'middle' })
  text(s, d, { x: 13.0, y: y + 0.6, w: 6.4, h: 1.0, fontSize: 19, color: C.accent4, valign: 'top' })
})
s.addNotes('Khi đặt phòng, hệ thống khoá tồn phòng của từng đêm trong cùng một giao dịch nên hai người tranh phòng cuối chỉ một người thành công. Đơn được giữ 30 phút với mã thanh toán riêng. Khách quét VietQR; khi tiền về, SePay gọi webhook, hệ thống xác thực khoá API, đối chiếu tài khoản, mã đơn, số tiền rồi chuyển đơn sang đã thanh toán. Hiện SePay đã bật chế độ nhận tiền thật.')

s = content('Phân tích và thiết kế', '03. PHÂN TÍCH & THIẾT KẾ — Sơ đồ tuần tự thanh toán SePay')
picture(s, '3.18-tt-thanh-toan-sepay.png', { x: 0.6, y: 1.6, w: 18.8, h: 9.05 }, { alt: 'Sơ đồ tuần tự SePay', frame: false })
s.addNotes('Sơ đồ tuần tự thể hiện luồng: trang thanh toán gọi Edge Function lấy thông tin QR; khách chuyển khoản; SePay gửi webhook; hàm apply_sepay_transfer trong PostgreSQL ghi nhận giao dịch một cách nguyên tử; trang thanh toán đọc trạng thái mỗi 4 giây và báo đã nhận tiền.')

s = content('Phân tích và thiết kế', '03. PHÂN TÍCH & THIẾT KẾ — Thiết kế cơ sở dữ liệu')
picture(s, '3.22-csdl-dat-cho-doi-tac.png', { x: 0.6, y: 1.6, w: 13.0, h: 9.05 }, { alt: 'Sơ đồ CSDL nhóm đặt chỗ, đối tác, tour', frame: false })
panel(s, 14.1, 1.7, 5.3, 8.85, 'CON SỐ')
stat(s, 14.4, 2.75, 4.8, '42', 'bảng trong schema public')
stat(s, 14.4, 4.7, 4.8, '61', 'tệp migration, tái lập được lược đồ', C.accent1)
stat(s, 14.4, 6.65, 4.8, '100%', 'bảng bật Row Level Security', C.accent2)
stat(s, 14.4, 8.6, 4.8, '9', 'tác vụ định kỳ pg_cron')
s.addNotes('Cơ sở dữ liệu gồm 42 bảng, tạo qua 61 tệp migration nên có thể dựng lại từ đầu. Mọi bảng bật bảo mật cấp dòng. Hình là nhóm bảng đặt chỗ, đối tác, tour và thanh toán: cơ sở lưu trú có loại phòng và lịch phòng theo ngày; đơn đặt phòng và yêu cầu giữ chỗ tour cùng ghi vào bảng giao dịch và kỳ đối soát.')

// --- 04. Giao diện và kết quả ----------------------------------------------------------
divider('Giao diện và kết quả', '04', 'GIAO DIỆN VÀ KẾT QUẢ')

s = content('Giao diện và kết quả', '04. GIAO DIỆN — Giao diện chương trình')
const shots = [['ui30.png', 'Khám phá quán trên bản đồ'], ['ui39.png', 'Cộng đồng'], ['ui42.png', 'Cổng đối tác lưu trú'], ['ui43.png', 'Trang quản trị']]
shots.forEach(([f, cap], i) => {
  const x = 0.6 + (i % 2) * 9.5, y = 1.65 + Math.floor(i / 2) * 4.5
  picture(s, f, { x, y, w: 9.3, h: 4.3 }, { alt: cap, caption: cap })
})
s.addNotes('Một số giao diện chính: khám phá quán trên bản đồ có gom điểm và lọc theo loại món; cộng đồng để đăng bài kèm ảnh và ghim địa điểm; cổng đối tác lưu trú phân quyền theo vai trò chủ và nhân viên; trang quản trị với 14 mục và nhật ký thao tác.')

s = content('Giao diện và kết quả', '04. GIAO DIỆN — Trợ lý và lịch sử trò chuyện')
picture(s, 'tro-ly-ghep.png', { x: 0.6, y: 1.7, w: 11.4, h: 8.85 }, { alt: 'Khung chat và lịch sử trò chuyện' })
panel(s, 12.4, 1.7, 7.0, 8.85, 'TRỢ LÝ FOODTRIP')
text(s, bullets(['Có mặt trên mọi trang; hiểu câu tiếp theo trong ngữ cảnh (“3 người thì sao”)', 'Đọc yêu cầu lên lịch và mở sẵn trình lập lịch', 'Trả lời về đơn của chính tài khoản, chi phí, thời tiết, sự kiện', 'Thành viên mở lại hoặc xoá cuộc trò chuyện cũ; chỉ chủ tài khoản đọc được', 'Không đúng ý: chuyển câu hỏi kèm hội thoại cho nhân viên'], 22), { x: 12.7, y: 2.85, w: 6.45, h: 7.5, valign: 'top' })
s.addNotes('Bên trái là một câu hỏi về chính sách giữ phòng, kèm tình trạng đơn của tài khoản. Bên phải là danh sách lịch sử trò chuyện; cuộc trò chuyện được lưu theo tài khoản, chỉ chủ tài khoản đọc được và tự xoá khi xoá tài khoản.')

s = content('Giao diện và kết quả', '04. KẾT QUẢ — Chia sẻ quán từ video TikTok, YouTube')
picture(s, 'ui38.png', { x: 0.6, y: 1.7, w: 11.4, h: 6.9 }, { alt: 'Trang chia sẻ quán' })
text(s, 'Đọc tiêu đề, mô tả, thẻ vị trí, phụ đề công khai → bộ quy tắc và danh mục quán → Gemini chỉ khi luật không tìm được và chỉ giữ tên có nguyên văn trong video', { x: 0.6, y: 8.9, w: 11.4, h: 1.6, fontSize: 20, color: C.accent4, valign: 'top' })
panel(s, 12.5, 1.7, 6.9, 8.85, 'TRÊN TẬP KIỂM THỬ GIỮ RIÊNG')
stat(s, 12.8, 2.9, 6.3, '81,6%', 'video có nêu quán được nhận ra', C.text2)
stat(s, 12.8, 5.3, 6.3, '78,2%', 'đọc đúng tên quán', C.accent1)
stat(s, 12.8, 7.7, 6.3, '93,3%', 'video không nêu quán được bỏ qua thay vì đoán bừa', C.accent2)
s.addNotes('Người dùng dán link video, hệ thống đọc các nguồn chữ công khai quanh video và dùng bộ quy tắc cùng danh mục quán để nhận ra quán. Trên tập kiểm thử giữ riêng, 81,6% video có nêu quán được nhận ra và 93,3% video không nêu quán được bỏ qua thay vì đoán bừa.')

s = content('Giao diện và kết quả', '04. KẾT QUẢ — Khám phá công trình 3D')
picture(s, 'kham-pha-3d.png', { x: 0.6, y: 1.6, w: 9.3, h: 6.3 }, { alt: 'Bản đồ Việt Nam 3D với 8 công trình', caption: 'Bản đồ Việt Nam 3D với 8 công trình tiêu biểu' })
picture(s, 'kham-pha-3d-chua-cau.png', { x: 10.1, y: 1.6, w: 9.3, h: 6.3 }, { alt: 'Tham quan Chùa Cầu Hội An', caption: 'Đi bộ tham quan Chùa Cầu Hội An' })
const feats3d = [['Tham quan cùng nhau', 'Thấy người đang tham quan, trò chuyện, thả biểu cảm'], ['Bản đồ nhỏ chỉ đường', 'Tìm lối đi cả bậc thang, khác tầng; hoạt động tại điểm'], ['Chạy được máy yếu', 'Gộp vật thể tĩnh, instancing; tự giảm chất lượng']]
feats3d.forEach(([h, d], i) => reasonRow(s, 0.6 + i * 6.3, 8.15, 5.9, 2.4, h, d, { headSize: 22, size: 19, bar: i === 1 ? C.accent3 : i === 2 ? C.accent5 : C.accent2 }))
s.addNotes('Chế độ khám phá 3D nằm trong trang Khám phá. Màn đầu là bản đồ Việt Nam thu nhỏ với tám công trình tiêu biểu và hai quần đảo Hoàng Sa, Trường Sa. Bấm một công trình để bay tới, rồi vào đi bộ tham quan bên trong cùng những người đang trực tuyến; bản đồ nhỏ chỉ đường đến các điểm như thắp hương, thả đèn hoa đăng, chụp ảnh lưu niệm. Khung cảnh dựng bằng Three.js, gộp vật thể tĩnh để giảm lệnh vẽ và tự giảm chất lượng khi máy yếu. Đây là mô hình minh hoạ, chỉ gần đúng tỉ lệ thật.')

s = content('Giao diện và kết quả', '04. KẾT QUẢ — Kết quả kiểm thử')
const tests = [['378/378', 'ca kiểm thử đơn vị và tích hợp đạt (node --test)', C.text2], ['92/92', 'ca kiểm thử giao diện đầu–cuối ở 375 px và 1280 px (Playwright)', C.accent1], ['8/8', 'ca với Supabase Auth và PostgreSQL thật chạy cục bộ', C.accent2]]
tests.forEach(([v, d, color], i) => {
  const x = 0.6 + i * 6.3
  s.addShape(pres.shapes.RECTANGLE, { x, y: 1.7, w: 5.9, h: 2.75, fill: { color: TINT.card }, line: { color: TINT.cardLine, width: 1 }, objectName: `kiểm thử ${v}` })
  stat(s, x + 0.35, 1.9, 5.2, v, d, color)
})
reasonRow(s, 0.6, 4.85, 9.2, 4.6, 'Kiểm thử phân quyền', 'Áp dụng cả 61 migration lên PostgreSQL dạng WebAssembly (PGlite) để thử từng vai trò: chủ cơ sở không thao tác được cơ sở khác, nhân viên không thấy doanh thu, lịch sử chat chỉ chủ tài khoản đọc được.', { size: 25, bar: C.accent1 })
reasonRow(s, 10.2, 4.85, 9.2, 4.6, 'Nghiệp vụ quan trọng', 'Hai phiên tranh phòng cuối chỉ một đơn được tạo; webhook giả mạo bị từ chối; nhận đúng mã thanh toán khi ngân hàng đổi định dạng nội dung; không bịa giá, giờ mở cửa.', { size: 25 })
s.addNotes('Toàn bộ 378 ca kiểm thử tự động và 92 ca kiểm thử giao diện đầu cuối đều đạt. Phân quyền được kiểm thử trên toàn bộ lược đồ bằng PGlite. Các nghiệp vụ tiền bạc như tranh phòng cuối, webhook giả mạo, đối chiếu mã thanh toán đều có kiểm thử riêng.')

// --- 05. Kết luận ---------------------------------------------------------------------
divider('Kết luận và hướng phát triển', '05', 'KẾT LUẬN VÀ HƯỚNG PHÁT TRIỂN')

s = content('Kết luận và hướng phát triển', '05. KẾT QUẢ ĐẠT ĐƯỢC')
panel(s, 0.5, 1.7, 9.2, 8.85, '✔  VỀ MẶT KỸ THUẬT')
text(s, bullets(['Lập lịch trình theo khung giờ với WSM và tối ưu 2-opt', 'Trợ lý kết hợp quy tắc, PhoBERT tự huấn luyện và Gemini; lưu lịch sử trò chuyện', '42 bảng với RLS, 61 migration, 23 Edge Functions', 'Toàn bộ kiểm thử tự động và đầu–cuối đạt', 'Khung cảnh 3D bằng Three.js, tự giảm chất lượng khi máy yếu'], 24), { x: 0.8, y: 2.9, w: 8.6, h: 7.4, valign: 'top' })
panel(s, 10.2, 1.7, 9.3, 8.85, '✔  VỀ NGHIỆP VỤ VẬN HÀNH', { headFill: C.accent1 })
text(s, bullets(['Website 46 trang, song ngữ, sáng tối, phục vụ 5 nhóm người dùng', 'Đặt phòng, đặt tour, thanh toán QR qua SePay; huỷ và hoàn tiền theo chính sách', 'Cổng đối tác, đơn vị tour, quản trị có kiểm duyệt và nhật ký', 'Chia sẻ quán từ video TikTok, YouTube; cộng đồng và đánh giá', 'Khám phá 3D 8 công trình, tham quan cùng người khác'], 24), { x: 10.5, y: 2.9, w: 8.7, h: 7.4, valign: 'top' })
s.addNotes('Đề tài đã hoàn thành các mục tiêu cốt lõi, hệ sinh thái đặt chỗ và các chức năng AI. Về kỹ thuật: thuật toán lập lịch, trợ lý kết hợp mô hình tự huấn luyện, cơ sở dữ liệu có bảo mật cấp dòng và kiểm thử tự động đạt. Về nghiệp vụ: website phục vụ năm nhóm người dùng với đặt chỗ, thanh toán, các cổng quản lý và chế độ khám phá công trình 3D.')

s = content('Kết luận và hướng phát triển', '05. HẠN CHẾ & HƯỚNG PHÁT TRIỂN')
panel(s, 0.5, 1.7, 9.2, 8.85, 'HẠN CHẾ CÒN TỒN TẠI', { fill: TINT.red, headFill: C.accent2, line: C.accent2 })
text(s, bullets(['Chưa triển khai công khai với tên miền riêng', 'VNPay còn ở sandbox; chưa có giao dịch SePay thật đầu tiên', 'Mô hình sinh câu trả lời tự huấn luyện chưa bật', 'Chưa kiểm thử tải, chưa thử GPS trên hai thiết bị thật', 'Bản đồ Track-Asia đang dùng là bản đồ cũ, chưa cập nhật bản đồ mới'], 24), { x: 0.8, y: 2.9, w: 8.6, h: 7.4, valign: 'top' })
panel(s, 10.2, 1.7, 9.3, 8.85, 'HƯỚNG PHÁT TRIỂN', { fill: TINT.green, headFill: C.accent5, line: C.accent5 })
text(s, bullets(['Triển khai Cloudflare Pages hoặc Vercel với tên miền riêng; gửi email qua Resend', 'Huấn luyện lại trợ lý bằng tin nhắn thật đã đánh giá; chặn tên quán không có thật trước khi bật mô hình sinh', 'Mở rộng danh mục quán ngoài 12 thành phố; đọc chữ trên ảnh, video', 'VNPay môi trường thật; ứng dụng di động để dẫn đường, chia sẻ vị trí ổn định hơn', 'Cập nhật bản đồ nền Track-Asia lên bản đồ mới'], 24), { x: 10.5, y: 2.9, w: 8.7, h: 7.4, valign: 'top' })
s.addNotes('Một số phần còn hạn chế: chưa triển khai công khai, VNPay còn sandbox, chưa có giao dịch SePay thật đầu tiên, chưa kiểm thử tải, và bản đồ Track-Asia đang dùng vẫn là bản đồ cũ, chưa cập nhật bản đồ mới. Hướng phát triển gồm triển khai công khai với tên miền riêng, tiếp tục huấn luyện trợ lý bằng dữ liệu thật, mở rộng danh mục quán, đưa VNPay sang môi trường thật, cập nhật bản đồ Track-Asia lên bản đồ mới và phát triển ứng dụng di động.')

s = pres.addSlide({ masterName: 'PLAIN', sectionTitle: 'Kết luận và hướng phát triển' })
s.addShape(pres.shapes.RECTANGLE, { x: 0, y: 0, w: 0.24, h: 11.25, fill: { color: C.accent2 }, line: { color: C.accent2 }, objectName: 'viền trái' })
s.addImage({ path: LOGO, x: 0.6, y: 0.25, w: 4.8, h: 1.86, altText: 'Logo Trường Đại học Thủ Dầu Một' })
s.addShape(pres.shapes.RECTANGLE, { x: 7.4, y: 0.05, w: 12.5, h: 2.2, fill: { color: C.accent1 }, line: { color: C.accent1 }, objectName: 'khung viện' })
text(s, 'VIỆN CÔNG NGHỆ SỐ', { x: 8.0, y: 0.35, w: 11.6, h: 0.8, fontFace: HEAD, fontSize: 26, bold: true, color: C.background2, valign: 'middle' })
text(s, 'ĐỒ ÁN TỐT NGHIỆP', { x: 8.0, y: 1.25, w: 11.6, h: 0.75, fontFace: HEAD, fontSize: 34, bold: true, color: C.background1, valign: 'middle' })
s.addShape(pres.shapes.RECTANGLE, { x: 4, y: 3.2, w: 12, h: 0.08, fill: { color: C.accent3 }, line: { color: C.accent3 }, objectName: 'đường trên' })
text(s, 'EM XIN TRÂN TRỌNG CẢM ƠN', { x: 1, y: 3.55, w: 18, h: 1.7, fontFace: HEAD, fontSize: 54, bold: true, color: C.text2, align: 'center', valign: 'middle' })
text(s, 'HỘI ĐỒNG VÀ QUÝ THẦY CÔ ĐÃ LẮNG NGHE', { x: 1, y: 5.25, w: 18, h: 1.2, fontSize: 34, color: C.text1, align: 'center', valign: 'middle' })
s.addShape(pres.shapes.RECTANGLE, { x: 4, y: 6.6, w: 12, h: 0.08, fill: { color: C.accent3 }, line: { color: C.accent3 }, objectName: 'đường dưới' })
text(s, `${STUDENT}  ·  ${CLASS}  ·  GVHD: ${ADVISOR}`, { x: 1, y: 7.05, w: 18, h: 0.9, fontSize: 28, italic: true, color: C.text1, align: 'center', valign: 'middle' })
text(s, `TP. Hồ Chí Minh, ${DATE_LINE}`, { x: 1, y: 7.95, w: 18, h: 0.7, fontSize: 22, italic: true, color: C.accent4, align: 'center', valign: 'middle' })
s.addImage({ path: LOGO, x: 15.0, y: 9.05, w: 4.8, h: 1.86, altText: 'Logo Trường Đại học Thủ Dầu Một' })
s.addNotes('Em xin cảm ơn hội đồng và quý thầy cô đã lắng nghe, em rất mong nhận được câu hỏi và góp ý của hội đồng.')

// --- write ------------------------------------------------------------------------------
/** Embed the template's Maven Pro bold, as mau-ppt.pptx does, so headings keep their face. */
async function embedFont(file) {
  const JSZip = require(require.resolve('jszip', { paths: [require.resolve('pptxgenjs')] }))
  const zip = await JSZip.loadAsync(fs.readFileSync(file))
  zip.file('ppt/fonts/font1.fntdata', fs.readFileSync(FONT_FILE), { createFolders: false })
  const relsPath = 'ppt/_rels/presentation.xml.rels'
  let rels = await zip.file(relsPath).async('string')
  rels = rels.replace('</Relationships>', '<Relationship Id="rIdFont1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/font" Target="fonts/font1.fntdata"/></Relationships>')
  zip.file(relsPath, rels, { createFolders: false })
  let types = await zip.file('[Content_Types].xml').async('string')
  if (!types.includes('Extension="fntdata"')) types = types.replace('<Default ', '<Default Extension="fntdata" ContentType="application/x-fontdata"/><Default ')
  zip.file('[Content_Types].xml', types, { createFolders: false })
  let p = await zip.file('ppt/presentation.xml').async('string')
  const list = '<p:embeddedFontLst><p:embeddedFont><p:font typeface="Maven Pro" panose="020B0604020202020204" charset="0"/><p:bold r:id="rIdFont1"/></p:embeddedFont></p:embeddedFontLst>'
  // embeddedFontLst follows notesSz in the schema.
  p = p.replace(/(<p:notesSz[^>]*\/>)/, `$1${list}`)
  if (!p.includes('embeddedFontLst')) throw new Error('could not place embeddedFontLst')
  p = p.replace('<p:presentation ', '<p:presentation embedTrueTypeFonts="1" ')
  zip.file('ppt/presentation.xml', p, { createFolders: false })
  fs.writeFileSync(file, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }))
}

pres.writeFile({ fileName: OUT }).then(async () => {
  await applyTheme(OUT, THEME)
  await embedFont(OUT)
  console.log('wrote', OUT)
})
