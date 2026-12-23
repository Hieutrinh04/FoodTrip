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
// Word for word as in the topic-assignment decision.
const TOPIC = 'Xây dựng Website hỗ trợ du lịch tự túc Foodtrip'
const MAJOR_CODE = '7480201'
const DATE_LINE = 'ngày 30 tháng 12 năm 2026'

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
const TINT = { card: 'F4F9FD', cardLine: 'BFD7EA', red: 'FFF1F0', green: 'F0FFF4', shared: 'FFF2CC', sharedLine: 'D6B656' }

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
s.addNotes('(5 giây) Kính thưa hội đồng, kính thưa quý thầy cô.')

s = pres.addSlide({ masterName: 'COVER', sectionTitle: 'Mở đầu' })
text(s, 'VIỆN CÔNG NGHỆ SỐ', { x: 5, y: 1.95, w: 10, h: 0.75, fontFace: HEAD, fontSize: 36, bold: true, color: C.accent6, align: 'center', valign: 'middle' })
text(s, 'ĐỒ ÁN TỐT NGHIỆP', { x: 2, y: 2.7, w: 16, h: 1.3, fontFace: HEAD, fontSize: 60, bold: true, color: C.text2, align: 'center', valign: 'middle' })
text(s, TOPIC.toUpperCase(), { x: 1.5, y: 4.05, w: 17, h: 1.75, fontFace: HEAD, fontSize: 40, bold: true, color: C.accent2, align: 'center', valign: 'middle' })
coverInfo(s)
s.addNotes(`(khoảng 15 giây) Em là ${STUDENT}, lớp ${CLASS}. Hôm nay em xin trình bày đề tài “${TOPIC}”, dưới sự hướng dẫn của thầy ${ADVISOR.replace('ThS. ', '')}.`)

s = content('Mở đầu', 'NỘI DUNG TRÌNH BÀY')
const agenda = [
  ['01', 'TỔNG QUAN', 'Lý do, mục tiêu, phạm vi, đối tượng sử dụng'],
  ['02', 'USE CASE TỔNG QUÁT', 'Sản phẩm làm gì, cho ba tác nhân'],
  ['03', 'CÔNG NGHỆ & CSDL', 'Mỗi công nghệ dùng để làm gì; cơ sở dữ liệu'],
  ['04', 'CHỨC NĂNG THEO TÁC NHÂN', 'Du khách, đối tác, quản trị viên'],
  ['05', 'DEMO & KẾT LUẬN', 'Video demo, kết quả, hạn chế, hướng phát triển'],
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
s.addNotes('(khoảng 10 giây) Bài trình bày gồm năm phần: tổng quan, use case tổng quát, công nghệ và cơ sở dữ liệu, chức năng theo từng tác nhân, cuối cùng là demo và kết luận.')

/** A small label box: yellow for a function several actors share, white for one actor's own. */
function chip(slide, x, y, w, h, label, shared = true, size = 20) {
  slide.addShape(pres.shapes.RECTANGLE, { x, y, w, h, fill: { color: shared ? TINT.shared : 'FFFFFF' }, line: { color: shared ? TINT.sharedLine : C.accent4, width: 1 }, objectName: `nhãn ${label}` })
  text(slide, label, { x: x + 0.2, y, w: w - 0.4, h, fontSize: size, color: C.text1, valign: 'middle' })
}

/** One function, one screenshot: a grid cell with the function's name under its picture. */
function tiles(slide, items, top, rows, cols, bottom = 10.55) {
  const gap = 0.35, w = (18.8 - gap * (cols - 1)) / cols, h = (bottom - top - gap * (rows - 1)) / rows
  items.forEach(([file, label], i) => {
    const x = 0.6 + (i % cols) * (w + gap), y = top + Math.floor(i / cols) * (h + gap)
    picture(slide, file, { x, y, w, h }, { alt: label, caption: label })
  })
}

// --- 01. Tổng quan -----------------------------------------------------------------------
divider('Tổng quan', '01', 'TỔNG QUAN')

s = content('Tổng quan', '01. TỔNG QUAN — Lý do, mục tiêu, phạm vi, đối tượng')
const overview = [
  ['LÝ DO CHỌN ĐỀ TÀI', C.accent2, ['Quán ngon nằm rải rác trong video, review', 'Du khách tự ghép lịch trình bằng tay', 'Phòng, tour, vé xe đặt ở nhiều nơi']],
  ['MỤC TIÊU', C.text2, ['Một website cho cả chuyến đi: khám phá quán → lập lịch trình → đặt chỗ, thanh toán']],
  ['PHẠM VI', C.accent1, ['Website, chạy trên máy tính và điện thoại', '12 tỉnh, thành du lịch', 'Đặt chỗ, thanh toán dùng dữ liệu mô phỏng']],
  ['ĐỐI TƯỢNG SỬ DỤNG', C.accent5, ['Du khách (chưa hoặc đã đăng nhập)', 'Đối tác: lưu trú, đơn vị tour, nhà xe', 'Quản trị viên']],
]
overview.forEach(([h, col, items], i) => {
  const x = 0.6 + (i % 2) * 9.6, y = 1.7 + Math.floor(i / 2) * 4.5
  panel(s, x, y, 9.2, 4.15, h, { headFill: col, line: col })
  text(s, bullets(items, 24), { x: x + 0.3, y: y + 1.15, w: 8.6, h: 2.85, valign: 'top' })
})
s.addNotes('(khoảng 60 giây) Em chọn đề tài vì khâu chuẩn bị một chuyến du lịch tự túc hiện vẫn thủ công: quán ngon nằm rải rác trong video, du khách tự ghép lịch trình, rồi sang nhiều nơi khác để đặt phòng, tour, vé xe. Mục tiêu của đề tài là một website lo cả chuyến đi: khám phá quán, lập lịch trình, đặt chỗ và thanh toán. Phạm vi là website chạy trên máy tính và điện thoại, dữ liệu địa điểm ở 12 tỉnh, thành du lịch; phần đặt chỗ và thanh toán em dùng dữ liệu mô phỏng. Người dùng gồm ba nhóm: du khách, đối tác và quản trị viên.')

// --- 02. Use case tổng quát ---------------------------------------------------------------
divider('Use case tổng quát', '02', 'USE CASE TỔNG QUÁT')

s = content('Use case tổng quát', '02. USE CASE — Sản phẩm làm gì, cho ai')
picture(s, '3.1-uc-tong-quat.png', { x: 0.6, y: 1.6, w: 9.4, h: 9.05 }, { alt: 'Sơ đồ use case tổng quát' })
const actors = [['Du khách', 'Không cần đăng nhập: khám phá quán, 3D, trợ lý, tra cứu tour và vé; đăng nhập: lập lịch, đặt chỗ, thanh toán QR'],
  ['Đối tác', 'Lưu trú, đơn vị tour, nhà xe: cùng quy trình quản lý dịch vụ, xử lý đơn, đối soát'],
  ['Quản trị viên', 'Duyệt đối tác, kiểm duyệt nội dung, đối soát, hoàn tiền']]
actors.forEach(([h, a], i) => {
  const y = 1.75 + i * 2.45
  badge(s, i + 1, 10.6, y + 0.1, 0.7)
  text(s, h, { x: 11.55, y, w: 7.85, h: 0.85, fontFace: HEAD, fontSize: 24, bold: true, color: C.text2, valign: 'middle' })
  text(s, a, { x: 11.55, y: y + 0.85, w: 7.85, h: 1.45, fontSize: 20, color: C.accent4, valign: 'top' })
})
chip(s, 10.6, 9.35, 8.8, 0.75, 'Dùng chung cả ba: đăng ký, đăng nhập, quản lý tài khoản', true, 19)
s.addNotes('(khoảng 45 giây) Sơ đồ use case tổng quát có ba tác nhân. Du khách là người dùng cuối: chưa đăng nhập vẫn khám phá quán, xem 3D, hỏi trợ lý, tra cứu tour và vé; đăng nhập rồi thì lập lịch, đặt chỗ và thanh toán. Đối tác gồm cơ sở lưu trú, đơn vị tour và nhà xe, cùng một quy trình quản lý dịch vụ và xử lý đơn. Quản trị viên duyệt đối tác, kiểm duyệt nội dung và đối soát. Ô vàng là chức năng dùng chung: đăng ký, đăng nhập, quản lý tài khoản.')

// --- 03. Công nghệ và CSDL ----------------------------------------------------------------
divider('Công nghệ và CSDL', '03', 'CÔNG NGHỆ VÀ CƠ SỞ DỮ LIỆU')

s = content('Công nghệ và CSDL', '03. CÔNG NGHỆ — Mỗi công nghệ dùng để làm gì')
picture(s, '2.1-kien-truc.png', { x: 0.6, y: 1.7, w: 9.6, h: 8.85 }, { alt: 'Sơ đồ kiến trúc ba tầng' })
const tech = [['React, Vite, Tailwind CSS', 'dựng giao diện web cho máy tính và điện thoại'], ['Three.js', 'dựng khung cảnh 3D để tham quan công trình'],
  ['Supabase (PostgreSQL, Auth)', 'lưu dữ liệu, đăng nhập; phân quyền tới từng dòng dữ liệu'], ['Edge Functions', 'giữ khoá bí mật khi gọi thanh toán, AI, dịch vụ ngoài'],
  ['MapLibre, Track-Asia, Google Places', 'vẽ bản đồ, tìm địa điểm và quán ăn'], ['PhoBERT, Gemini', 'hiểu câu hỏi tiếng Việt, đọc câu mô tả chuyến đi'], ['SePay', 'tạo QR chuyển khoản, tự xác nhận khi tiền về']]
tech.forEach(([h, d], i) => {
  const y = 1.7 + i * 1.27
  badge(s, i + 1, 10.7, y + 0.1, 0.6)
  text(s, h, { x: 11.55, y, w: 7.85, h: 0.55, fontFace: HEAD, fontSize: 21, bold: true, color: C.text2, valign: 'middle' })
  text(s, d, { x: 11.55, y: y + 0.55, w: 7.85, h: 0.6, fontSize: 19, color: C.accent4, valign: 'top' })
})
s.addNotes('(khoảng 50 giây) Kiến trúc ba tầng: trình duyệt, máy chủ Supabase và các dịch vụ ngoài. Em chỉ nói mỗi công nghệ dùng để làm gì. React dựng giao diện; Three.js dựng khung cảnh 3D. Supabase lưu dữ liệu, lo đăng nhập, và PostgreSQL phân quyền tới từng dòng nên người này không đọc được dữ liệu của người khác. Edge Functions giữ các khoá bí mật khi gọi thanh toán và AI. Bản đồ dùng MapLibre với Track-Asia, địa điểm lấy từ Google Places. PhoBERT và Gemini để hiểu câu hỏi tiếng Việt. SePay tạo mã QR và tự xác nhận khi tiền về.')

s = content('Công nghệ và CSDL', '03. CƠ SỞ DỮ LIỆU — Sơ đồ thực thể liên kết')
picture(s, '3.21-csdl-du-khach-cong-dong.png', { x: 0.6, y: 1.65, w: 9.5, h: 8.0 }, { alt: 'Sơ đồ CSDL nhóm du khách', caption: 'Du khách, địa điểm, cộng đồng' })
picture(s, '3.22-csdl-dat-cho-doi-tac.png', { x: 10.3, y: 1.65, w: 9.1, h: 8.0 }, { alt: 'Sơ đồ CSDL nhóm đặt chỗ', caption: 'Đặt chỗ, đối tác, tour, thanh toán' })
text(s, 'Danh sách đầy đủ các bảng: slide Phụ lục P1 và Bảng 3.23 trong báo cáo.', { x: 0.6, y: 9.9, w: 18.8, h: 0.55, fontSize: 19, italic: true, color: C.accent4, valign: 'middle' })
s.addNotes('(khoảng 25 giây) Cơ sở dữ liệu chia hai nhóm: bên trái là du khách, địa điểm, cộng đồng; bên phải là đặt chỗ, đối tác, tour và thanh toán. Danh sách đầy đủ các bảng em để ở phụ lục cuối slide và Bảng 3.23 trong báo cáo.')

// --- 04. Chức năng theo tác nhân -----------------------------------------------------------
divider('Chức năng theo tác nhân', '04', 'CHỨC NĂNG THEO TÁC NHÂN')

s = content('Chức năng theo tác nhân', '04.1 DU KHÁCH — Dùng ngay, không cần đăng nhập')
chip(s, 0.6, 1.65, 18.8, 0.7, 'Chưa đăng nhập vẫn dùng được; các trang sau là chức năng cần đăng nhập', true, 19)
tiles(s, [['ui-home.png', 'Trang chủ, tra cứu tour và ưu đãi'], ['ui-explore.png', 'Khám phá quán trên bản đồ'], ['kham-pha-3d-chua-cau.png', 'Tham quan công trình 3D'],
  ['ui-m-assistant.png', 'Hỏi trợ lý FoodTrip'], ['ui-flights.png', 'Tra cứu chuyến bay, vé xe'], ['ui36.png', 'Xem lịch trình được chia sẻ']], 2.6, 2, 3)
s.addNotes('(khoảng 40 giây) Du khách dùng được ngay, không cần đăng nhập: trang chủ tra cứu tour và ưu đãi; khám phá quán trên bản đồ, lọc theo món và giờ mở cửa; tham quan công trình 3D như Chùa Cầu; hỏi trợ lý; tra cứu chuyến bay, vé xe; xem lịch trình người khác chia sẻ. Khung cảnh 3D là mô hình minh hoạ, chỉ gần đúng tỉ lệ thật.')

s = content('Chức năng theo tác nhân', '04.1 DU KHÁCH — Lập lịch trình từ một câu mô tả')
const nlp = [['Câu mô tả', '“3 ngày ở Hội An dưới 2 triệu, thích hải sản”'], ['Gemini đọc thành JSON', 'điểm đến, số ngày, ngân sách, sở thích'], ['Kiểm tra giá trị', 'chỉ nhận giá trị hợp lệ, sai thì bỏ'], ['Điền sẵn 6 bước', 'người dùng xem lại, sửa rồi tạo']]
nlp.forEach(([h, d], i) => {
  const x = 0.6 + i * 4.75
  const fill = i % 2 ? C.accent1 : C.text2
  s.addShape(pres.shapes.RECTANGLE, { x, y: 1.7, w: 4.3, h: 1.9, fill: { color: fill }, line: { color: fill }, objectName: `bước câu mô tả ${h}` })
  text(s, h, { x: x + 0.25, y: 1.82, w: 3.8, h: 0.7, fontFace: HEAD, fontSize: 21, bold: true, color: C.background1, valign: 'middle' })
  text(s, d, { x: x + 0.25, y: 2.55, w: 3.8, h: 0.95, fontSize: 18, color: C.background2, valign: 'top' })
  if (i < nlp.length - 1) s.addShape(pres.shapes.CHEVRON, { x: x + 4.38, y: 2.45, w: 0.3, h: 0.42, fill: { color: C.accent3 }, line: { color: C.accent3 }, objectName: `mũi tên câu mô tả ${i}` })
})
s.addShape(pres.shapes.RECTANGLE, { x: 0.6, y: 4.0, w: 9.0, h: 2.3, fill: { color: TINT.card }, line: { color: TINT.cardLine, width: 1 }, objectName: 'công thức' })
text(s, 'Chấm điểm địa điểm (WSM)', { x: 0.9, y: 4.1, w: 8.4, h: 0.6, fontFace: HEAD, fontSize: 21, bold: true, color: C.text2, valign: 'middle' })
text(s, '0,30·Sở thích + 0,25·Đánh giá + 0,20·Khoảng cách + 0,15·Ngân sách + 0,10·Độ phổ biến', { x: 0.9, y: 4.7, w: 8.4, h: 1.5, fontSize: 21, color: C.text1, valign: 'middle' })
const steps = [['Xếp vào khung giờ', 'đúng loại bữa, đang mở cửa'], ['Tối ưu thứ tự', '2-opt + hoán đổi, có ràng buộc khung giờ'], ['Hoàn thiện', 'thời tiết, tuyến đường, chi phí']]
steps.forEach(([h, d], i) => {
  const y = 6.65 + i * 1.3
  badge(s, i + 1, 0.6, y, 0.7)
  text(s, h, { x: 1.55, y: y - 0.1, w: 8.0, h: 0.5, fontFace: HEAD, fontSize: 21, bold: true, color: C.text2, valign: 'middle' })
  text(s, d, { x: 1.55, y: y + 0.42, w: 8.0, h: 0.5, fontSize: 19, color: C.accent4, valign: 'middle' })
})
picture(s, 'ui-m-itinerary.png', { x: 10.0, y: 4.0, w: 9.4, h: 6.6 }, { alt: 'Lịch trình được tạo', caption: 'Lịch trình được tạo theo ngày, khung giờ' })
s.addNotes('(khoảng 60 giây) Khi đăng nhập, chức năng chính của du khách là lập lịch trình. Người dùng gõ một câu như “3 ngày ở Hội An dưới 2 triệu, thích hải sản”. Gemini chỉ đọc câu đó thành các trường: điểm đến, số ngày, ngân sách, sở thích; hệ thống kiểm tra lại, giá trị sai thì bỏ, rồi điền sẵn vào sáu bước để người dùng xem lại. Phần xếp lịch không dùng AI: mỗi địa điểm được chấm điểm theo năm tiêu chí có trọng số, xếp vào khung giờ đúng bữa và đang mở cửa, rồi sắp thứ tự đi trong ngày bằng thuật toán 2-opt để quãng đường ngắn hơn.')

s = content('Chức năng theo tác nhân', '04.1 DU KHÁCH — Đặt phòng, tour, vé xe và thanh toán QR')
picture(s, 'ui-bustrip.png', { x: 0.6, y: 1.6, w: 9.3, h: 5.75 }, { alt: 'Chọn ghế xe khách', caption: 'Chọn ghế trên sơ đồ xe' })
picture(s, 'ui-m-pay.png', { x: 10.1, y: 1.6, w: 9.3, h: 5.75 }, { alt: 'Thanh toán chuyển khoản QR', caption: 'Thanh toán chuyển khoản QR' })
const book = [['Một giỏ dịch vụ', 'Phòng, tour, vé xe, vé máy bay; thanh toán một lần'], ['Giữ chỗ an toàn', 'Khoá phòng, ghế trong một giao dịch; quá hạn tự trả'], ['QR SePay tự đối soát', 'Webhook đối chiếu mã đơn, số tiền rồi xác nhận']]
book.forEach(([h, d], i) => reasonRow(s, 0.6 + i * 6.3, 7.6, 5.9, 2.4, h, d, { headSize: 22, size: 19, bar: i === 1 ? C.accent3 : i === 2 ? C.accent5 : C.accent2 }))
text(s, 'Chuyến xe của nhà xe Demo và vé máy bay là dữ liệu mô phỏng.', { x: 0.6, y: 10.1, w: 18.8, h: 0.5, fontSize: 18, italic: true, color: C.accent2, valign: 'middle' })
s.addNotes('(khoảng 45 giây) Du khách đặt phòng khách sạn đối tác, đặt tour, đặt vé xe có chọn ghế trên sơ đồ, và vé máy bay mô phỏng; tất cả vào một giỏ để thanh toán một lần. Khi đặt, phòng và ghế được khoá trong cùng một giao dịch nên hai người tranh chỗ cuối thì chỉ một người được; quá hạn thì tự trả chỗ. Khách quét mã QR, tiền về thì SePay báo cho hệ thống, hệ thống đối chiếu mã đơn và số tiền rồi xác nhận. Chuyến xe và chuyến bay ở đây là dữ liệu mô phỏng.')

s = content('Chức năng theo tác nhân', '04.1 DU KHÁCH — Chia sẻ quán, cộng đồng, lịch sử trợ lý')
tiles(s, [['ui-share.png', 'Chia sẻ quán từ video TikTok, YouTube'], ['ui39.png', 'Đăng bài, bình luận trong cộng đồng'], ['tro-ly-ghep.png', 'Lưu và mở lại lịch sử trò chuyện']], 1.7, 1, 3, 6.7)
s.addShape(pres.shapes.RECTANGLE, { x: 0.6, y: 7.0, w: 18.8, h: 3.55, fill: { color: TINT.card }, line: { color: TINT.cardLine, width: 1 }, objectName: 'đo nhận diện quán' })
text(s, 'Đo chức năng nhận diện quán từ video', { x: 0.9, y: 7.15, w: 18.2, h: 0.65, fontFace: HEAD, fontSize: 22, bold: true, color: C.text2, valign: 'middle' })
text(s, 'Bộ dữ liệu: 102 chú thích video TikTok, YouTube công khai, để riêng, không dùng khi viết quy tắc; 87 video có nêu tên quán.', { x: 0.9, y: 7.8, w: 18.2, h: 0.75, fontSize: 19, color: C.accent4, valign: 'top' })
stat(s, 0.9, 8.6, 6.0, '71/87 (81,6%)', 'video có nêu quán được nhận ra', C.text2)
stat(s, 7.3, 8.6, 6.0, '68/87 (78,2%)', 'đọc đúng tên quán', C.accent1)
text(s, 'Quán chỉ được giữ khi tên có nguyên văn trong video; Gemini chỉ dùng khi quy tắc không tìm được.', { x: 13.7, y: 8.7, w: 5.5, h: 1.7, fontSize: 18, italic: true, color: C.accent4, valign: 'top' })
s.addNotes('(khoảng 35 giây) Du khách đã đăng nhập còn chia sẻ quán từ link video TikTok, YouTube, đăng bài trong cộng đồng, và mở lại lịch sử trò chuyện với trợ lý. Chức năng nhận diện quán được đo trên 102 chú thích video công khai em để riêng, không dùng khi viết quy tắc. Trong 87 video có nêu tên quán, hệ thống nhận ra 71 video và đọc đúng tên 68 video. Tên quán chỉ được giữ khi xuất hiện nguyên văn trong video, để tránh AI bịa tên.')

s = content('Chức năng theo tác nhân', '04.2 ĐỐI TÁC — Một tác nhân, ba loại hình')
picture(s, 'ui-m-partner.png', { x: 0.6, y: 1.6, w: 9.3, h: 5.3 }, { alt: 'Cổng đối tác lưu trú', caption: 'Cổng đối tác lưu trú' })
picture(s, 'ui-m-buspartner.png', { x: 10.1, y: 1.6, w: 9.3, h: 5.3 }, { alt: 'Cổng nhà xe', caption: 'Cổng nhà xe' })
chip(s, 0.6, 7.1, 18.8, 0.7, 'Chung quy trình: đăng ký 4 bước, được duyệt  ·  quản lý dịch vụ, xử lý đơn  ·  doanh thu, đối soát', false, 19)
const partners = [['Đối tác lưu trú', 'Phòng, tồn phòng, giá theo ngày, xác nhận đơn; nhân viên không thấy doanh thu'], ['Đơn vị tour', 'Tour, lịch khởi hành, phân công hướng dẫn viên, xác nhận giữ chỗ trong 48 giờ'], ['Nhà xe', 'Xe và sơ đồ ghế, tuyến, lịch chạy; nhân viên xem danh sách khách']]
partners.forEach(([h, d], i) => reasonRow(s, 0.6 + i * 6.3, 8.0, 5.9, 2.55, h, d, { headSize: 22, size: 18, bar: C.accent1 }))
s.addNotes('(khoảng 40 giây) Đối tác gồm ba loại hình: cơ sở lưu trú, đơn vị tour và nhà xe, cùng một quy trình: đăng ký bốn bước, được quản trị viên duyệt, quản lý dịch vụ, xử lý đơn, xem doanh thu và đối soát. Khác nhau ở dịch vụ: lưu trú quản lý phòng và giá theo ngày; đơn vị tour quản lý lịch khởi hành và hướng dẫn viên; nhà xe khai báo xe, sơ đồ ghế, tuyến và lịch chạy. Ảnh chụp bằng tài khoản thử nghiệm.')

s = content('Chức năng theo tác nhân', '04.3 QUẢN TRỊ VIÊN — Duyệt, kiểm duyệt và đối soát')
picture(s, 'ui-m-admin.png', { x: 0.6, y: 1.7, w: 11.0, h: 8.85 }, { alt: 'Trang quản trị' })
const adm = [['Duyệt hồ sơ', 'đối tác lưu trú, đơn vị tour, nhà xe, sự kiện'], ['Kiểm duyệt nội dung', 'bài viết, bình luận, video bị báo cáo'], ['Đối soát, hoàn tiền', 'giao dịch, hoa hồng, đơn huỷ'],
  ['Người dùng', 'tra cứu tài khoản và vai trò'], ['Nhật ký thao tác', 'mọi thao tác quản trị được ghi lại']]
adm.forEach(([h, d], i) => {
  const y = 1.75 + i * 1.77
  badge(s, i + 1, 12.1, y + 0.05, 0.65)
  text(s, h, { x: 13.0, y, w: 6.4, h: 0.6, fontFace: HEAD, fontSize: 22, bold: true, color: C.text2, valign: 'middle' })
  text(s, d, { x: 13.0, y: y + 0.6, w: 6.4, h: 1.0, fontSize: 19, color: C.accent4, valign: 'top' })
})
s.addNotes('(khoảng 30 giây) Quản trị viên duyệt hồ sơ đối tác và sự kiện, xử lý nội dung bị báo cáo, đối soát giao dịch và hoàn tiền, quản lý người dùng. Mọi thao tác quản trị đều được ghi vào nhật ký.')

// --- 05. Demo và kết luận -------------------------------------------------------------------
divider('Demo và kết luận', '05', 'DEMO VÀ KẾT LUẬN')

s = content('Demo và kết luận', '05. DEMO — Video chạy thử sản phẩm (3 phút)')
s.addShape(pres.shapes.RECTANGLE, { x: 0.6, y: 1.7, w: 7.6, h: 8.85, fill: { color: C.text2 }, line: { color: C.text2 }, objectName: 'kịch bản demo' })
text(s, 'KỊCH BẢN DEMO', { x: 0.95, y: 1.9, w: 7.0, h: 0.8, fontFace: HEAD, fontSize: 24, bold: true, color: C.accent3, valign: 'middle' })
const demo = ['Gõ câu mô tả → lịch trình', 'Khám phá quán, công trình 3D', 'Đặt vé xe chọn ghế, đặt phòng', 'Thanh toán QR một lần', 'Nhà xe xem danh sách khách', 'Quản trị viên duyệt đối tác']
demo.forEach((d, i) => {
  const y = 2.95 + i * 1.12
  badge(s, i + 1, 0.95, y, 0.65, C.accent3, C.text2)
  text(s, d, { x: 1.85, y, w: 6.2, h: 0.65, fontSize: 22, color: C.background1, valign: 'middle' })
})
text(s, 'Dữ liệu đặt chỗ trong video là dữ liệu mô phỏng.', { x: 0.95, y: 9.7, w: 7.0, h: 0.6, fontSize: 18, italic: true, color: C.background2, valign: 'middle' })
picture(s, 'ui-home.png', { x: 8.6, y: 1.7, w: 10.8, h: 8.85 }, { alt: 'Trang chủ FoodTrip' })
s.addNotes('(3 phút, video) Em xin mời hội đồng xem video demo: gõ một câu để tạo lịch trình, khám phá quán và công trình 3D, đặt vé xe chọn ghế và đặt phòng, thanh toán QR, sau đó là cổng nhà xe và trang quản trị. Trong lúc video chạy em không nói thêm. Nếu hội đồng muốn kiểm tra chức năng nào, em chạy trực tiếp trên foodtrip.shop ở phần hỏi đáp.')

s = content('Demo và kết luận', '05. KẾT LUẬN — Kết quả, hạn chế và hướng phát triển')
const concl = [
  ['ĐẠT ĐƯỢC', C.text2, 'FFFFFF', ['Website cho 3 tác nhân, chạy tại foodtrip.shop', 'Lập lịch từ một câu mô tả; WSM + 2-opt', 'Đặt phòng, tour, vé xe; thanh toán QR một giỏ', 'Trợ lý PhoBERT + Gemini; khám phá 3D']],
  ['HẠN CHẾ', C.accent2, TINT.red, ['VNPay còn sandbox; chuyến xe, máy bay là dữ liệu mô phỏng', 'Mô hình sinh câu trả lời chưa bật; chưa kiểm thử tải', 'Bản đồ Track-Asia là bản cũ, địa danh theo đơn vị hành chính cũ']],
  ['HƯỚNG PHÁT TRIỂN', C.accent5, TINT.green, ['Triển khai trên ứng dụng di động', 'Kết nối nhà xe, hãng bay thật', 'Huấn luyện lại trợ lý bằng dữ liệu thật', 'Cập nhật bản đồ, địa danh theo đơn vị hành chính mới']],
]
concl.forEach(([h, col, fill, items], i) => {
  const x = 0.5 + i * 6.35
  panel(s, x, 1.7, 6.05, 8.85, h, { fill, headFill: col, line: col })
  text(s, bullets(items, 24), { x: x + 0.2, y: 2.85, w: 5.65, h: 7.5, valign: 'top' })
})
s.addNotes('(khoảng 45 giây) Đề tài đã xây dựng website cho ba tác nhân là du khách, đối tác và quản trị viên, đang chạy tại foodtrip.shop: lập lịch trình từ một câu mô tả, đặt phòng, tour, vé xe và thanh toán QR, trợ lý và khám phá 3D. Hạn chế: VNPay còn ở chế độ thử nghiệm, chuyến xe và chuyến bay là dữ liệu mô phỏng, mô hình sinh câu trả lời chưa bật, chưa kiểm thử tải, bản đồ còn địa danh theo đơn vị hành chính cũ. Hướng phát triển là ứng dụng di động, kết nối nhà xe và hãng bay thật, huấn luyện lại trợ lý và cập nhật bản đồ.')

s = pres.addSlide({ masterName: 'PLAIN', sectionTitle: 'Demo và kết luận' })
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
s.addNotes('(5 giây) Em xin cảm ơn hội đồng và quý thầy cô đã lắng nghe, em rất mong nhận được câu hỏi và góp ý của hội đồng.')

// --- Phụ lục: not presented; opened during questions -----------------------------------------
pres.addSection({ title: 'Phụ lục' })
const TABLES = ['itineraries', 'known_places', 'place_aliases', 'saved_places', 'place_reviews', 'video_reviews', 'community_posts', 'community_comments', 'live_trip_rooms', 'live_trip_members', 'live_trip_locations', 'bookings', 'properties', 'property_managers', 'room_inventory', 'room_calendar', 'property_payouts', 'payment_transactions', 'partner_applications', 'partner_terms', 'tour_operators', 'tour_members', 'tours', 'tour_departures', 'tour_reservations', 'settlements', 'reviews', 'notifications', 'food_events', 'partner_offers', 'assistant_messages', 'admin_users', 'admin_audit', 'contact_messages', 'search_cache', 'custom_places', 'user_wheel_items', 'newsletter_subscribers', 'content_reports', 'assistant_conversations', 'tour_operator_payouts', 'mock_sepay_requests']
s = content('Phụ lục', `P1. CƠ SỞ DỮ LIỆU — ${TABLES.length} bảng (Bảng 3.23 trong báo cáo)`)
const perCol = Math.ceil(TABLES.length / 4)
for (let c = 0; c < 4; c++) {
  const col = TABLES.slice(c * perCol, (c + 1) * perCol)
  text(s, col.map((t, i) => ({ text: `${String(c * perCol + i + 1).padStart(2, '0')}  ${t}`, options: { breakLine: i < col.length - 1 } })), { x: 0.6 + c * 4.75, y: 1.75, w: 4.6, h: 7.6, fontSize: 18, fontFace: 'Courier New', color: C.text1, valign: 'top', paraSpaceAfter: 4 })
}
text(s, 'Lược đồ được tạo bằng các tệp migration trong thư mục supabase/migrations của mã nguồn, áp dụng lại từ đầu trên PGlite để kiểm thử phân quyền. Mọi bảng bật Row Level Security.', { x: 0.6, y: 9.5, w: 18.8, h: 1.0, fontSize: 18, italic: true, color: C.accent4, valign: 'top' })
s.addNotes('Phụ lục, chỉ mở khi hội đồng hỏi về số bảng hoặc migration.')

s = content('Phụ lục', 'P2. ĐO LƯỜNG — Đo theo cách nào, trên bộ dữ liệu nào')
const evals = [
  ['Trợ lý: đọc đúng ý định câu hỏi', 'Độ chính xác = số câu đúng / tổng số câu. Tập 1: 585 câu sinh tự động từ mẫu, để riêng khi huấn luyện. Tập 2: 128 câu em tự viết tay.', 'Chỉ quy tắc: 533/585 (91,1%), 120/128 (93,8%)\nQuy tắc + PhoBERT: 568/585 (97,1%), 126/128 (98,4%)'],
  ['Nhận diện quán từ video', 'Tỉ lệ nhận ra và đọc đúng tên. 102 chú thích video công khai, để riêng, không dùng khi viết quy tắc; 87 video có nêu quán, 15 không nêu.', 'Nhận ra 71/87 (81,6%), đúng tên 68/87 (78,2%); bỏ qua đúng 14/15 video không nêu quán'],
  ['Kiểm thử chức năng', 'node --test cho thuật toán, nghiệp vụ, phân quyền; PGlite chạy lại toàn bộ migration để thử từng vai trò; Playwright chạy giao diện ở 375 px và 1280 px.', 'Danh sách testcase, đầu vào, kết quả mong đợi: Bảng 4.1 trong báo cáo'],
]
evals.forEach(([h, how, res], i) => {
  const y = 1.7 + i * 2.95
  s.addShape(pres.shapes.RECTANGLE, { x: 0.6, y, w: 18.8, h: 2.7, fill: { color: i % 2 ? 'FFFFFF' : TINT.card }, line: { color: TINT.cardLine, width: 1 }, objectName: `đo ${h}` })
  text(s, h, { x: 0.9, y: y + 0.15, w: 18.2, h: 0.6, fontFace: HEAD, fontSize: 22, bold: true, color: C.text2, valign: 'middle' })
  text(s, how, { x: 0.9, y: y + 0.8, w: 9.6, h: 1.8, fontSize: 18, color: C.accent4, valign: 'top' })
  text(s, res, { x: 10.8, y: y + 0.8, w: 8.4, h: 1.8, fontSize: 19, bold: true, color: C.text1, valign: 'top' })
})
s.addNotes('Phụ lục, chỉ mở khi hội đồng hỏi con số đo trên bộ dữ liệu nào.')

s = content('Phụ lục', 'P3. NGUỒN DỮ LIỆU — Dữ liệu thật và dữ liệu mô phỏng')
panel(s, 0.6, 1.7, 9.2, 8.85, 'LẤY TỪ NGUỒN CÔNG KHAI', { headFill: C.accent1, line: C.accent1 })
text(s, bullets(['Địa điểm, quán ăn: Google Places (tên, toạ độ, đánh giá)', 'Bản đồ: Track-Asia; video review: YouTube API, TikTok oEmbed', 'Ảnh tour, công trình: Wikimedia Commons, ghi công theo giấy phép', 'Chú thích video để đo nhận diện quán: video công khai'], 22), { x: 0.9, y: 2.85, w: 8.6, h: 7.4, valign: 'top' })
panel(s, 10.2, 1.7, 9.2, 8.85, 'DỮ LIỆU MÔ PHỎNG (EM TỰ TẠO)', { headFill: C.accent2, line: C.accent2 })
text(s, bullets(['Khách sạn, đơn vị tour, nhà xe Demo và lịch chạy, chuyến bay', 'Đơn đặt chỗ, thanh toán thử; VNPay ở chế độ sandbox', 'Câu hỏi để huấn luyện và đo trợ lý: sinh từ mẫu và tự viết tay', 'Khung cảnh 3D: mô hình minh hoạ, gần đúng tỉ lệ thật'], 22), { x: 10.5, y: 2.85, w: 8.6, h: 7.4, valign: 'top' })
s.addNotes('Phụ lục, chỉ mở khi hội đồng hỏi dữ liệu lấy từ đâu.')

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
