// Slide deck for the FoodTrip graduation defence.
const fs = require('fs')
const path = require('path')
const pptxgen = require('pptxgenjs')
const { applyTheme } = require('./apply_theme.js')

const OUT = process.argv[2] || 'FoodTrip_BaoVe.pptx'
const IMG = path.join(__dirname, 'img')

const THEME = {
  name: 'FoodTrip',
  headFontFace: 'Cambria',
  bodyFontFace: 'Calibri',
  colors: {
    dk1: '241A12', lt1: 'FFFFFF', dk2: '2F5D4E', lt2: 'F3EFE8',
    accent1: 'B83A14', accent2: '2F5D4E', accent3: 'B87B1F', accent4: '6E5C46', accent5: '9A8A72', accent6: 'E6DCCB',
    hlink: 'B83A14', folHlink: '6E5C46',
  },
}
const HEX = { ink: '241A12', chili: 'B83A14', herb: '2F5D4E', muted: '6E5C46', line: 'E6DCCB', soft: 'F3EFE8' }

const pres = new pptxgen()
pres.layout = 'LAYOUT_WIDE' // 13.333 x 7.5
pres.title = 'Xây dựng website hỗ trợ du lịch tự túc FoodTrip'
pres.author = 'Trịnh Minh Hiếu'
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace }
const C = pres.SchemeColor
const W = 13.333

// --- layouts -------------------------------------------------------------------
pres.defineSlideMaster({
  title: 'DARK',
  background: { color: HEX.ink },
  objects: [
    { placeholder: { options: { name: 'title', type: 'title', x: 0.7, y: 2.0, w: 7.2, h: 2.2, fontFace: 'Cambria', fontSize: 40, bold: true, color: C.background1, align: 'left', valign: 'top', margin: 0 }, text: '' } },
    { placeholder: { options: { name: 'body', type: 'body', x: 0.7, y: 4.4, w: 7.2, h: 2.2, fontFace: 'Calibri', fontSize: 16, color: C.accent6, align: 'left', valign: 'top', margin: 0 }, text: '' } },
  ],
})
pres.defineSlideMaster({
  title: 'CONTENT',
  background: { color: 'FFFFFF' },
  margin: [0.5, 0.6, 0.6, 0.6],
  objects: [
    { placeholder: { options: { name: 'title', type: 'title', x: 0.6, y: 0.35, w: 12.1, h: 0.85, fontFace: 'Cambria', fontSize: 30, bold: true, color: C.text1, valign: 'middle', margin: 0 }, text: '' } },
    { text: { text: 'FoodTrip · Báo cáo tốt nghiệp', options: { x: 0.6, y: 7.0, w: 6, h: 0.3, fontFace: 'Calibri', fontSize: 10, color: C.accent5, margin: 0 } } },
  ],
  slideNumber: { x: 12.2, y: 7.0, w: 0.5, h: 0.3, fontFace: 'Calibri', fontSize: 10, color: C.accent5, align: 'right' },
})

// --- helpers ---------------------------------------------------------------------
function pngSize(file) {
  const b = fs.readFileSync(file)
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) }
}
const shadow = () => ({ type: 'outer', color: '000000', opacity: 0.18, blur: 8, offset: 2, angle: 90 })

/** An image fitted inside a box, centred, with a soft frame. */
function picture(slide, file, box, opts = {}) {
  const p = path.join(IMG, file)
  const { w, h } = pngSize(p)
  let iw = box.w, ih = box.w * h / w
  if (ih > box.h) { ih = box.h; iw = box.h * w / h }
  const x = box.x + (box.w - iw) / 2, y = box.y + (opts.top ? 0 : (box.h - ih) / 2)
  slide.addImage({ path: p, x, y, w: iw, h: ih, altText: opts.alt || file, objectName: opts.name || file, ...(opts.frame === false ? {} : { shadow: shadow() }) })
  if (opts.caption) {
    slide.addText(opts.caption, { x: box.x, y: y + ih + 0.08, w: box.w, h: 0.32, fontSize: 11, color: C.accent4, italic: true, align: 'center', margin: 0, isTextBox: true })
  }
  return { x, y, w: iw, h: ih }
}

/** A numbered chili circle. */
function badge(slide, n, x, y, d = 0.5, fill = C.accent1) {
  slide.addShape(pres.shapes.OVAL, { x, y, w: d, h: d, fill: { color: fill }, line: { color: fill }, objectName: `badge ${n}` })
  slide.addText(String(n), { x, y, w: d, h: d, fontSize: d > 0.45 ? 16 : 12, bold: true, color: C.background1, align: 'center', valign: 'middle', margin: 0, isTextBox: true })
}

/** A light card with a heading and body text. */
function card(slide, x, y, w, h, head, body, opts = {}) {
  slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.12, fill: { color: opts.fill || C.background2 }, line: { color: opts.fill || C.background2 }, objectName: `card ${head}` })
  slide.addText(head, { x: x + 0.25, y: y + 0.2, w: w - 0.5, h: 0.45, fontFace: 'Cambria', fontSize: 18, bold: true, color: opts.headColor || C.accent1, margin: 0, isTextBox: true })
  slide.addText(body, { x: x + 0.25, y: y + 0.7, w: w - 0.5, h: h - 0.85, fontSize: opts.size || 14, color: C.text1, valign: 'top', margin: 0, isTextBox: true, paraSpaceAfter: 4 })
}

/** A big number with a label below. */
function stat(slide, x, y, w, value, label, color = C.accent1) {
  slide.addText(value, { x, y, w, h: 0.95, fontFace: 'Cambria', fontSize: 44, bold: true, color, margin: 0, isTextBox: true })
  slide.addText(label, { x, y: y + 0.95, w, h: 0.6, fontSize: 13, color: C.accent4, valign: 'top', margin: 0, isTextBox: true })
}

function bullets(items, size = 15) {
  return items.map((t, i) => ({ text: t, options: { bullet: { indent: 18 }, breakLine: i < items.length - 1, fontSize: size, color: C.text1, paraSpaceAfter: 8 } }))
}

function content(section, title) {
  const s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: section })
  s.addText(title, { placeholder: 'title' })
  return s
}

// --- 1. Mở đầu --------------------------------------------------------------------
pres.addSection({ title: 'Mở đầu' })
let s = pres.addSlide({ masterName: 'DARK', sectionTitle: 'Mở đầu' })
s.addText('BÁO CÁO TỐT NGHIỆP · NGÀNH CÔNG NGHỆ THÔNG TIN', { x: 0.7, y: 1.35, w: 7.2, h: 0.4, fontSize: 13, bold: true, color: C.accent3, charSpacing: 2, margin: 0, isTextBox: true })
s.addText('Xây dựng website hỗ trợ du lịch tự túc FoodTrip', { placeholder: 'title' })
s.addText([
  { text: 'Sinh viên: Trịnh Minh Hiếu · MSSV 2224802010709 · Lớp D22CNTT02', options: { breakLine: true } },
  { text: 'Giảng viên hướng dẫn: Trần Bá Minh Sơn', options: { breakLine: true } },
  { text: 'Trường Đại học Thủ Dầu Một · Viện Công nghệ số · Tháng 11/2026' },
], { placeholder: 'body' })
picture(s, 'ui26.png', { x: 8.3, y: 1.6, w: 4.5, h: 4.3 }, { alt: 'Trang chủ FoodTrip' })
s.addNotes('Kính chào quý thầy cô. Em là Trịnh Minh Hiếu, lớp D22CNTT02. Hôm nay em xin trình bày đề tài “Xây dựng website hỗ trợ du lịch tự túc FoodTrip”, dưới sự hướng dẫn của thầy Trần Bá Minh Sơn.')

s = content('Mở đầu', 'Nội dung trình bày')
const agenda = [['Tổng quan đề tài', 'Lý do, mục tiêu, phạm vi'], ['Công nghệ sử dụng', 'Nền tảng, dịch vụ, kiến trúc'], ['Phân tích và thiết kế', 'Use case, thuật toán, trợ lý AI, thanh toán, cơ sở dữ liệu'],
  ['Cài đặt và kiểm thử', 'Giao diện, kết quả kiểm thử'], ['Kết luận', 'Kết quả đạt được, hạn chế, hướng phát triển']]
agenda.forEach(([h, d], i) => {
  const y = 1.55 + i * 1.02
  badge(s, i + 1, 1.2, y, 0.62)
  s.addText(h, { x: 2.1, y: y - 0.05, w: 6, h: 0.42, fontFace: 'Cambria', fontSize: 22, bold: true, color: C.text1, margin: 0, isTextBox: true })
  s.addText(d, { x: 2.1, y: y + 0.37, w: 7, h: 0.35, fontSize: 14, color: C.accent4, margin: 0, isTextBox: true })
})
picture(s, 'ui36.png', { x: 7.3, y: 1.9, w: 5.4, h: 4.2 }, { alt: 'Lịch trình được tạo' })
s.addNotes('Bài trình bày gồm năm phần, đi theo năm chương của báo cáo: tổng quan, công nghệ, phân tích thiết kế, cài đặt kiểm thử và kết luận.')

// --- 2. Tổng quan -------------------------------------------------------------------
pres.addSection({ title: 'Tổng quan đề tài' })
s = content('Tổng quan đề tài', 'Lý do chọn đề tài')
card(s, 0.6, 1.5, 3.85, 2.45, 'Thông tin rời rạc', 'Quán ngon nằm rải rác trong bài review, video TikTok, YouTube; tên quán ẩn trong lời nói và phụ đề.', { size: 16 })
card(s, 4.74, 1.5, 3.85, 2.45, 'Lập lịch thủ công', 'Tự ghép giờ mở cửa, khoảng cách và ngân sách thành lịch trình cho từng ngày, từng bữa.', { size: 16 })
card(s, 8.88, 1.5, 3.85, 2.45, 'Đặt chỗ tách biệt', 'Đặt phòng, đặt tour, thanh toán ở nơi khác; khách sạn, đơn vị tour nhỏ khó tiếp cận du khách.', { size: 16 })
s.addText('FoodTrip gom cả hành trình vào một nơi', { x: 0.6, y: 4.5, w: 12.1, h: 0.5, fontFace: 'Cambria', fontSize: 20, bold: true, color: C.text2, margin: 0, isTextBox: true })
const chain = ['Khám phá ẩm thực', 'Lập lịch trình', 'Đặt phòng, tour', 'Chia sẻ trải nghiệm']
chain.forEach((t, i) => {
  const x = 0.6 + i * 3.1
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y: 5.2, w: 2.6, h: 0.8, rectRadius: 0.4, fill: { color: i % 2 ? C.accent2 : C.accent1 }, line: { color: i % 2 ? C.accent2 : C.accent1 }, objectName: `bước ${t}` })
  s.addText(t, { x, y: 5.2, w: 2.6, h: 0.8, fontSize: 15, bold: true, color: C.background1, align: 'center', valign: 'middle', margin: 0, isTextBox: true })
  if (i < chain.length - 1) s.addShape(pres.shapes.CHEVRON, { x: x + 2.73, y: 5.43, w: 0.26, h: 0.34, fill: { color: C.accent5 }, line: { color: C.accent5 }, objectName: `mũi tên ${i}` })
})
s.addNotes('Du lịch tự túc gắn với ẩm thực ngày càng phổ biến, nhưng khâu chuẩn bị còn thủ công: thông tin quán rời rạc trong video, người dùng tự ghép lịch trình, rồi lại sang ứng dụng khác để đặt phòng, đặt tour. FoodTrip gom bốn bước này vào một website.')

s = content('Tổng quan đề tài', 'Mục tiêu và phạm vi')
const goals = [['Cốt lõi', 'Khám phá quán trên bản đồ; lập lịch trình theo ngày, khung giờ từ biểu mẫu hoặc một câu mô tả; lưu, chia sẻ, xuất Excel, PDF.'],
  ['Hệ sinh thái', 'Đặt phòng khách sạn đối tác, thanh toán chuyển khoản QR; đặt và thanh toán tour; cổng đối tác, đơn vị tour, quản trị.'],
  ['Mở rộng và AI', 'Chia sẻ quán từ video; trợ lý FoodTrip với mô hình PhoBERT tự huấn luyện và Gemini; chuyến đi nhóm theo thời gian thực.']]
goals.forEach(([h, d], i) => {
  const y = 1.5 + i * 1.75
  badge(s, i + 1, 0.6, y + 0.05)
  s.addText(h, { x: 1.35, y, w: 6.4, h: 0.45, fontFace: 'Cambria', fontSize: 19, bold: true, color: C.accent1, margin: 0, isTextBox: true })
  s.addText(d, { x: 1.35, y: y + 0.48, w: 6.4, h: 1.1, fontSize: 15, color: C.text1, valign: 'top', margin: 0, isTextBox: true })
})
s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 8.3, y: 1.45, w: 4.4, h: 5.15, rectRadius: 0.15, fill: { color: C.background2 }, line: { color: C.background2 }, objectName: 'khung phạm vi' })
stat(s, 8.65, 1.7, 3.8, '12', 'tỉnh, thành phố du lịch có danh mục quán')
stat(s, 8.65, 3.3, 3.8, '5', 'nhóm người dùng: khách, thành viên, đối tác lưu trú, đơn vị tour, quản trị viên', C.accent2)
stat(s, 8.65, 4.9, 3.8, '599', 'địa điểm thật thu thập qua Google Places, cùng 266 video review', C.accent3)
s.addNotes('Mục tiêu chia ba nhóm: cốt lõi là khám phá và lập lịch trình; hệ sinh thái là đặt chỗ, thanh toán và các cổng quản lý; mở rộng là các chức năng AI. Phạm vi dữ liệu tập trung ở 12 tỉnh, thành phố du lịch, phục vụ năm nhóm người dùng.')

// --- 3. Công nghệ -------------------------------------------------------------------
pres.addSection({ title: 'Công nghệ sử dụng' })
s = content('Công nghệ sử dụng', 'Công nghệ sử dụng')
const tech = [['Giao diện', 'React 19, Vite, Tailwind CSS 4, React Router 7; song ngữ Việt – Anh, sáng tối'],
  ['Máy chủ Supabase', 'PostgreSQL với Row Level Security, Auth, Realtime, Storage, pg_cron'],
  ['Edge Functions', '23 hàm TypeScript chạy Deno: thanh toán, trợ lý, nhận diện quán, địa điểm'],
  ['Bản đồ, địa điểm', 'MapLibre GL, Track-Asia, Google Places, YouTube Data API, Open-Meteo'],
  ['Trí tuệ nhân tạo', 'PhoBERT tự huấn luyện (ONNX int8 trên Render), Gemini API có kiểm soát'],
  ['Thanh toán, kiểm thử', 'SePay chuyển khoản QR, VNPay sandbox; node --test, PGlite, Playwright']]
tech.forEach(([h, d], i) => {
  const x = 0.6 + (i % 3) * 4.14, y = 1.5 + Math.floor(i / 3) * 2.65
  card(s, x, y, 3.85, 2.35, h, d, { headColor: i % 2 ? C.accent2 : C.accent1, size: 17 })
})
s.addNotes('Giao diện dùng React 19 và Vite. Máy chủ là Supabase: PostgreSQL với bảo mật cấp dòng, xác thực, đồng bộ thời gian thực và 23 Edge Function. Bản đồ dùng MapLibre và Track-Asia. Phần AI gồm mô hình PhoBERT em tự huấn luyện và Gemini. Thanh toán qua SePay; kiểm thử bằng node test, PGlite và Playwright.')

s = content('Công nghệ sử dụng', 'Kiến trúc tổng thể')
picture(s, '2.1-kien-truc.png', { x: 0.6, y: 1.35, w: 6.6, h: 5.45 }, { alt: 'Sơ đồ kiến trúc ba tầng' })
const archPts = ['Ba tầng: trình duyệt – Supabase – dịch vụ bên ngoài', 'Mọi truy vấn kèm JWT; PostgreSQL kiểm tra quyền bằng RLS trên từng bảng',
  'Khoá bí mật chỉ nằm ở Edge Functions; trình duyệt không giữ khoá trả phí', 'SePay gọi webhook khi tiền về; pg_cron chạy 9 tác vụ định kỳ']
s.addText(bullets(archPts, 16), { x: 7.6, y: 1.6, w: 5.1, h: 4.8, valign: 'top', margin: 0, isTextBox: true })
s.addNotes('Kiến trúc ba tầng. Trình duyệt chạy ứng dụng React, gọi Supabase kèm JWT; quyền truy cập do PostgreSQL kiểm tra bằng RLS. Những tích hợp cần khoá bí mật đi qua Edge Function. SePay gọi lại máy chủ qua webhook, còn pg_cron lo các tác vụ định kỳ như huỷ đơn quá hạn.')

// --- 4. Phân tích thiết kế ----------------------------------------------------------
pres.addSection({ title: 'Phân tích và thiết kế' })
s = content('Phân tích và thiết kế', 'Use case tổng quát')
picture(s, '3.1-uc-tong-quat.png', { x: 0.6, y: 1.3, w: 7.0, h: 5.55 }, { alt: 'Sơ đồ use case tổng quát' })
const actors = [['Khách vãng lai', 'Khám phá, vòng quay, trợ lý, đăng ký'], ['Thành viên', 'Lập lịch, đặt phòng, đặt tour, cộng đồng'], ['Đối tác lưu trú', 'Phòng, lịch giá, xử lý đơn, ưu đãi'],
  ['Đơn vị tour', 'Tour, lịch khởi hành, xác nhận giữ chỗ'], ['Quản trị viên', 'Duyệt đối tác, kiểm duyệt, đối soát']]
actors.forEach(([h, d], i) => {
  const y = 1.45 + i * 1.08
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 8.0, y, w: 4.7, h: 0.92, rectRadius: 0.1, fill: { color: C.background2 }, line: { color: C.background2 }, objectName: `tác nhân ${h}` })
  s.addText(h, { x: 8.25, y: y + 0.08, w: 4.3, h: 0.4, fontFace: 'Cambria', fontSize: 16, bold: true, color: C.accent1, margin: 0, isTextBox: true })
  s.addText(d, { x: 8.25, y: y + 0.47, w: 4.3, h: 0.38, fontSize: 13, color: C.text1, margin: 0, isTextBox: true })
})
s.addNotes('Hệ thống có năm tác nhân. Thành viên kế thừa toàn bộ quyền của khách vãng lai. Đối tác lưu trú, đơn vị tour và quản trị viên có cổng làm việc riêng, quyền được kiểm tra theo từng cơ sở, từng đơn vị.')

s = content('Phân tích và thiết kế', 'Thuật toán lập lịch trình')
s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 0.6, y: 1.45, w: 12.1, h: 1.25, rectRadius: 0.12, fill: { color: C.background2 }, line: { color: C.background2 }, objectName: 'công thức' })
s.addText('Chấm điểm bằng mô hình tổng có trọng số (WSM)', { x: 0.85, y: 1.55, w: 11.6, h: 0.4, fontSize: 14, bold: true, color: C.accent4, margin: 0, isTextBox: true })
s.addText('Điểm = 0,30·Sở thích + 0,25·Đánh giá + 0,20·Khoảng cách + 0,15·Ngân sách + 0,10·Độ phổ biến', { x: 0.85, y: 1.98, w: 11.6, h: 0.55, fontFace: 'Cambria', fontSize: 18, bold: true, color: C.accent1, margin: 0, isTextBox: true })
const steps = [['Lấy địa điểm', 'từ danh mục quán và bản đồ'], ['Xếp vào khung giờ', 'đúng loại bữa, đang mở cửa'], ['Tối ưu thứ tự', '2-opt kết hợp hoán đổi (TSP có khung giờ)'], ['Hoàn thiện', 'thời tiết, tuyến đường, ước tính chi phí']]
steps.forEach(([h, d], i) => {
  const y = 3.15 + i * 0.95
  badge(s, i + 1, 0.6, y, 0.5)
  s.addText([{ text: h + ': ', options: { bold: true, color: C.text1 } }, { text: d, options: { color: C.accent4 } }], { x: 1.3, y: y - 0.125, w: 5.6, h: 0.75, fontSize: 16, valign: 'middle', margin: 0, isTextBox: true })
})
picture(s, 'ui36.png', { x: 7.1, y: 3.0, w: 5.6, h: 3.4 }, { alt: 'Lịch trình được tạo', caption: 'Lịch trình 2 ngày ở Hà Nội' })
s.addNotes('Mỗi địa điểm được chấm điểm theo năm tiêu chí với trọng số như công thức. Sau đó hệ thống xếp vào từng khung giờ, chỉ chọn quán đúng loại bữa và đang mở cửa, rồi tối ưu thứ tự tham quan trong ngày bằng 2-opt kết hợp hoán đổi, tức một heuristic cho bài toán người du lịch có ràng buộc khung giờ. Khi nguồn không có giá, hệ thống không tự bịa điểm thành phần.')

s = content('Phân tích và thiết kế', 'Trợ lý FoodTrip: quy tắc, mô hình tự huấn luyện và Gemini')
const pipe = [['Bộ quy tắc', 'đọc ý định trước, chạy ngay'], ['PhoBERT tự huấn luyện', 'dùng khi luật < 0,7 và mô hình ≥ 0,8'], ['Tìm 71 mục hỏi – đáp', 'bộ tìm đã huấn luyện (RAG)'], ['Gemini diễn đạt', 'câu tính toán không gửi cho AI']]
pipe.forEach(([h, d], i) => {
  const x = 0.6 + i * 3.1
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y: 1.45, w: 2.75, h: 1.3, rectRadius: 0.12, fill: { color: i === 1 ? C.accent2 : C.accent1 }, line: { color: i === 1 ? C.accent2 : C.accent1 }, objectName: `bước trợ lý ${h}` })
  s.addText(h, { x: x + 0.15, y: 1.55, w: 2.45, h: 0.55, fontSize: 16, bold: true, color: C.background1, margin: 0, isTextBox: true })
  s.addText(d, { x: x + 0.15, y: 2.1, w: 2.45, h: 0.55, fontSize: 12, color: C.background1, margin: 0, isTextBox: true })
})
s.addChart(pres.charts.BAR, [
  { name: 'Chỉ dùng quy tắc', labels: ['Tập kiểm thử sinh tự động', 'Tập câu viết tay'], values: [911, 938] },
  { name: 'Quy tắc + PhoBERT', labels: ['Tập kiểm thử sinh tự động', 'Tập câu viết tay'], values: [971, 984] },
], {
  x: 0.6, y: 3.05, w: 7.2, h: 3.75, barDir: 'col', barGrouping: 'clustered', chartColors: [THEME.colors.accent5, THEME.colors.accent1],
  showTitle: true, title: 'Độ chính xác đọc ý định (%)', titleFontSize: 14, titleColor: THEME.colors.dk1, titleFontFace: '+mj-lt',
  showValue: true, dataLabelPosition: 'outEnd', dataLabelFontSize: 12, dataLabelColor: THEME.colors.dk1, dataLabelFormatCode: '0\\,0', dataLabelFontFace: '+mn-lt',
  valAxisMinVal: 800, valAxisMaxVal: 1000, valAxisHidden: true, valGridLine: { style: 'none' }, catGridLine: { style: 'none' },
  catAxisLabelColor: THEME.colors.accent4, catAxisLabelFontSize: 12, catAxisLabelFontFace: '+mn-lt',
  showLegend: true, legendPos: 'b', legendFontSize: 12, legendFontFace: '+mn-lt', legendColor: THEME.colors.accent4,
})
stat(s, 8.4, 3.2, 4.3, '73,8%', 'bộ tìm câu trả lời chọn đúng mục ở vị trí đầu (so khớp từ: 48,5%)', C.accent2)
stat(s, 8.4, 4.9, 4.3, '30', 'cuộc trò chuyện gần nhất được lưu cho mỗi thành viên, mở lại trên máy khác')
s.addNotes('Trợ lý chạy theo bốn bước. Bộ quy tắc đọc ý định trước; chỉ khi quy tắc kém chắc chắn mà mô hình PhoBERT em tự huấn luyện đủ chắc thì mới dùng mô hình. Cách kết hợp này nâng độ chính xác từ 91,1 lên 97,1% và từ 93,8 lên 98,4%. Câu trả lời lấy từ 71 mục hỏi đáp, Gemini chỉ diễn đạt lại; các câu tính toán như giá, lịch trình, đơn của tôi không gửi cho AI.')

s = content('Phân tích và thiết kế', 'Trợ lý trên giao diện và lịch sử trò chuyện')
picture(s, 'tro-ly-ghep.png', { x: 0.6, y: 1.35, w: 7.3, h: 5.45 }, { alt: 'Khung chat và lịch sử trò chuyện' })
s.addText(bullets(['Có mặt trên mọi trang; hiểu câu tiếp theo trong ngữ cảnh (“3 người thì sao”)', 'Đọc yêu cầu lên lịch và mở sẵn trình lập lịch', 'Trả lời về đơn của chính tài khoản, chi phí, thời tiết, sự kiện', 'Thành viên mở lại hoặc xoá cuộc trò chuyện cũ; chỉ chủ tài khoản đọc được', 'Không đúng ý: chuyển câu hỏi kèm hội thoại cho nhân viên'], 15), { x: 8.3, y: 1.55, w: 4.4, h: 5.2, valign: 'top', margin: 0, isTextBox: true })
s.addNotes('Bên trái là một câu hỏi về chính sách giữ phòng, kèm tình trạng đơn của tài khoản. Bên phải là danh sách lịch sử trò chuyện; cuộc trò chuyện được lưu theo tài khoản, chỉ chủ tài khoản đọc được và tự xoá khi xoá tài khoản.')

s = content('Phân tích và thiết kế', 'Chia sẻ quán từ video TikTok, YouTube')
picture(s, 'ui38.png', { x: 0.6, y: 1.4, w: 6.8, h: 4.2 }, { alt: 'Trang chia sẻ quán' })
s.addText('Đọc tiêu đề, mô tả, thẻ vị trí, phụ đề công khai → bộ quy tắc và danh mục quán → Gemini chỉ khi luật không tìm được và chỉ giữ tên có nguyên văn trong video', { x: 0.6, y: 5.85, w: 6.8, h: 0.9, fontSize: 14, color: C.accent4, margin: 0, isTextBox: true })
stat(s, 8.0, 1.5, 4.7, '81,6%', 'video có nêu quán được nhận ra trên tập kiểm thử giữ riêng')
stat(s, 8.0, 3.2, 4.7, '78,2%', 'đọc đúng tên quán', C.accent2)
stat(s, 8.0, 4.9, 4.7, '93,3%', 'video không nêu quán được bỏ qua thay vì đoán bừa', C.accent3)
s.addNotes('Người dùng dán link video, hệ thống đọc các nguồn chữ công khai quanh video và dùng bộ quy tắc cùng danh mục quán để nhận ra quán. Trên tập kiểm thử giữ riêng, 81,6% video có nêu quán được nhận ra và 93,3% video không nêu quán được bỏ qua thay vì đoán bừa.')

s = content('Phân tích và thiết kế', 'Đặt phòng và thanh toán chuyển khoản QR')
picture(s, 'thanh-toan-qr.png', { x: 0.6, y: 1.4, w: 7.2, h: 5.35 }, { alt: 'Trang thanh toán QR' })
const pay = [['Khoá tồn phòng', 'từng đêm trong một giao dịch: hai người tranh phòng cuối, chỉ một người thành công'], ['Giữ phòng 30 phút', 'đơn có mã thanh toán FT… duy nhất'],
  ['VietQR', 'đã điền sẵn số tiền và nội dung'], ['Webhook SePay', 'xác thực khoá API, đối chiếu tài khoản, mã đơn, số tiền'], ['Tự huỷ khi quá hạn', 'tác vụ định kỳ trả phòng; thiếu tiền được lưu để đối soát']]
pay.forEach(([h, d], i) => {
  const y = 1.45 + i * 1.07
  badge(s, i + 1, 8.15, y + 0.02, 0.45)
  s.addText(h, { x: 8.75, y, w: 3.95, h: 0.38, fontSize: 15, bold: true, color: C.text1, margin: 0, isTextBox: true })
  s.addText(d, { x: 8.75, y: y + 0.38, w: 3.95, h: 0.62, fontSize: 12, color: C.accent4, valign: 'top', margin: 0, isTextBox: true })
})
s.addNotes('Khi đặt phòng, hệ thống khoá tồn phòng của từng đêm trong cùng một giao dịch nên hai người tranh phòng cuối chỉ một người thành công. Đơn được giữ 30 phút với mã thanh toán riêng. Khách quét VietQR; khi tiền về, SePay gọi webhook, hệ thống xác thực khoá API, đối chiếu tài khoản, mã đơn, số tiền rồi chuyển đơn sang đã thanh toán. Hiện SePay đã bật chế độ nhận tiền thật.')

s = content('Phân tích và thiết kế', 'Sơ đồ tuần tự thanh toán chuyển khoản SePay')
picture(s, '3.18-tt-thanh-toan-sepay.png', { x: 0.6, y: 1.3, w: 12.1, h: 5.55 }, { alt: 'Sơ đồ tuần tự SePay', frame: false })
s.addNotes('Sơ đồ tuần tự thể hiện luồng: trang thanh toán gọi Edge Function lấy thông tin QR; khách chuyển khoản; SePay gửi webhook; hàm apply_sepay_transfer trong PostgreSQL ghi nhận giao dịch một cách nguyên tử; trang thanh toán đọc trạng thái mỗi 4 giây và báo đã nhận tiền.')

s = content('Phân tích và thiết kế', 'Thiết kế cơ sở dữ liệu')
picture(s, '3.22-csdl-dat-cho-doi-tac.png', { x: 0.6, y: 1.3, w: 8.2, h: 5.5 }, { alt: 'Sơ đồ CSDL nhóm đặt chỗ, đối tác, tour', frame: false })
stat(s, 9.2, 1.4, 3.5, '42', 'bảng trong schema public')
stat(s, 9.2, 2.75, 3.5, '61', 'tệp migration, tái lập được toàn bộ lược đồ', C.accent2)
stat(s, 9.2, 4.1, 3.5, '100%', 'bảng bật Row Level Security', C.accent3)
stat(s, 9.2, 5.45, 3.5, '9', 'tác vụ định kỳ pg_cron')
s.addNotes('Cơ sở dữ liệu gồm 42 bảng, tạo qua 61 tệp migration nên có thể dựng lại từ đầu. Mọi bảng bật bảo mật cấp dòng. Hình là nhóm bảng đặt chỗ, đối tác, tour và thanh toán: cơ sở lưu trú có loại phòng và lịch phòng theo ngày; đơn đặt phòng và yêu cầu giữ chỗ tour cùng ghi vào bảng giao dịch và kỳ đối soát.')

// --- 5. Cài đặt, kiểm thử ----------------------------------------------------------
pres.addSection({ title: 'Cài đặt và kiểm thử' })
s = content('Cài đặt và kiểm thử', 'Giao diện chương trình')
const shots = [['ui30.png', 'Khám phá quán trên bản đồ'], ['ui39.png', 'Cộng đồng'], ['ui42.png', 'Cổng đối tác lưu trú'], ['ui43.png', 'Trang quản trị']]
shots.forEach(([f, cap], i) => {
  const x = 0.6 + (i % 2) * 6.15, y = 1.3 + Math.floor(i / 2) * 2.85
  picture(s, f, { x, y, w: 5.95, h: 2.35 }, { alt: cap, caption: cap })
})
s.addNotes('Một số giao diện chính: khám phá quán trên bản đồ có gom điểm và lọc theo loại món; cộng đồng để đăng bài kèm ảnh và ghim địa điểm; cổng đối tác lưu trú phân quyền theo vai trò chủ và nhân viên; trang quản trị với 14 mục và nhật ký thao tác.')

s = content('Cài đặt và kiểm thử', 'Kết quả kiểm thử')
stat(s, 0.6, 1.45, 3.9, '378/378', 'ca kiểm thử đơn vị và tích hợp đạt (node --test)')
stat(s, 4.75, 1.45, 3.9, '92/92', 'ca kiểm thử giao diện đầu–cuối ở 375 px và 1280 px (Playwright)', C.accent2)
stat(s, 8.9, 1.45, 3.8, '8/8', 'ca với Supabase Auth và PostgreSQL thật chạy cục bộ', C.accent3)
card(s, 0.6, 3.55, 6.0, 2.9, 'Kiểm thử phân quyền', 'Áp dụng cả 61 migration lên PostgreSQL dạng WebAssembly (PGlite) để thử từng vai trò: chủ cơ sở không thao tác được cơ sở khác, nhân viên không thấy doanh thu, lịch sử chat chỉ chủ tài khoản đọc được.', { size: 16 })
card(s, 6.85, 3.55, 5.85, 2.9, 'Nghiệp vụ quan trọng', 'Hai phiên tranh phòng cuối chỉ một đơn được tạo; webhook giả mạo bị từ chối; nhận đúng mã thanh toán khi ngân hàng đổi định dạng nội dung; không bịa giá, giờ mở cửa.', { headColor: C.accent2, size: 16 })
s.addNotes('Toàn bộ 378 ca kiểm thử tự động và 92 ca kiểm thử giao diện đầu cuối đều đạt. Phân quyền được kiểm thử trên toàn bộ lược đồ bằng PGlite. Các nghiệp vụ tiền bạc như tranh phòng cuối, webhook giả mạo, đối chiếu mã thanh toán đều có kiểm thử riêng.')

// --- 6. Kết luận ---------------------------------------------------------------------
pres.addSection({ title: 'Kết luận' })
s = content('Kết luận', 'Kết quả đạt được và hạn chế')
card(s, 0.6, 1.45, 7.3, 5.3, 'Đã làm được', '', { headColor: C.accent2 })
s.addText(bullets(['Website 46 trang, song ngữ, sáng tối, phục vụ 5 nhóm người dùng', 'Lập lịch trình theo khung giờ với WSM và tối ưu 2-opt', 'Trợ lý kết hợp quy tắc, PhoBERT tự huấn luyện và Gemini; lưu lịch sử trò chuyện', 'Đặt phòng, đặt tour, thanh toán QR qua SePay; huỷ và hoàn tiền theo chính sách', 'Cổng đối tác, đơn vị tour, quản trị có kiểm duyệt và nhật ký', '42 bảng với RLS; toàn bộ kiểm thử tự động đạt'], 17), { x: 0.85, y: 2.15, w: 6.85, h: 4.5, valign: 'top', margin: 0, isTextBox: true })
card(s, 8.2, 1.45, 4.5, 5.3, 'Còn hạn chế', '')
s.addText(bullets(['Chưa triển khai công khai với tên miền riêng', 'VNPay còn ở sandbox; chưa có giao dịch SePay thật đầu tiên', 'Mô hình sinh câu trả lời tự huấn luyện chưa bật', 'Chưa kiểm thử tải, chưa thử GPS trên hai thiết bị thật'], 17), { x: 8.45, y: 2.15, w: 4.05, h: 4.5, valign: 'top', margin: 0, isTextBox: true })
s.addNotes('Đề tài đã hoàn thành các mục tiêu cốt lõi, hệ sinh thái đặt chỗ và các chức năng AI. Một số phần còn hạn chế: chưa triển khai công khai, VNPay còn sandbox, chưa có giao dịch SePay thật đầu tiên và chưa kiểm thử tải.')

s = content('Kết luận', 'Hướng phát triển')
const next = [['Triển khai công khai', 'Cloudflare Pages hoặc Vercel với tên miền riêng; gửi email qua Resend'], ['Cải thiện trợ lý', 'Huấn luyện lại bằng tin nhắn thật đã được đánh giá; chặn tên quán không có thật trước khi bật mô hình sinh câu trả lời'],
  ['Mở rộng dữ liệu', 'Danh mục quán ngoài 12 thành phố; đọc chữ trên ảnh, video để nhận diện quán tốt hơn'], ['Thanh toán và di động', 'VNPay môi trường thật; ứng dụng di động để dẫn đường, chia sẻ vị trí ổn định hơn']]
next.forEach(([h, d], i) => {
  const x = 0.6 + (i % 2) * 6.15, y = 1.45 + Math.floor(i / 2) * 2.65
  badge(s, i + 1, x, y + 0.1, 0.55, i % 2 ? C.accent2 : C.accent1)
  s.addText(h, { x: x + 0.75, y: y + 0.08, w: 5.2, h: 0.5, fontFace: 'Cambria', fontSize: 19, bold: true, color: C.text1, margin: 0, isTextBox: true })
  s.addText(d, { x: x + 0.75, y: y + 0.65, w: 5.2, h: 1.5, fontSize: 15, color: C.accent4, valign: 'top', margin: 0, isTextBox: true })
})
s.addNotes('Hướng phát triển gồm triển khai công khai với tên miền riêng, tiếp tục huấn luyện trợ lý bằng dữ liệu thật, mở rộng danh mục quán và đưa VNPay sang môi trường thật, phát triển ứng dụng di động.')

s = pres.addSlide({ masterName: 'DARK', sectionTitle: 'Kết luận' })
s.addText('Cảm ơn quý thầy cô đã lắng nghe', { placeholder: 'title' })
s.addText([{ text: 'Em xin sẵn sàng nhận câu hỏi và góp ý của hội đồng.', options: { breakLine: true } }, { text: 'Trịnh Minh Hiếu · D22CNTT02' }], { placeholder: 'body' })
picture(s, 'tro-ly-ghep.png', { x: 8.3, y: 1.6, w: 4.5, h: 4.3 }, { alt: 'Trợ lý FoodTrip' })
s.addNotes('Em xin cảm ơn quý thầy cô đã lắng nghe và rất mong nhận được câu hỏi, góp ý của hội đồng.')

pres.writeFile({ fileName: OUT }).then(async () => {
  await applyTheme(OUT, THEME)
  console.log('wrote', OUT)
})
