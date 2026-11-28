"""Sequence diagrams (Hình 3.14 – 3.20). Participants, message order and the
height of every message are written out below; the helper only turns them into
draw.io lifelines, activation bars, messages and combined fragments."""
import sys
from dio import Diagram, LIFELINE, LIFE_ACTOR, ACTIVATION, MSG, REPLY, SELF, FRAME, GUARD

OUT = sys.argv[1] if len(sys.argv) > 1 else '..'
GAP = 230      # distance between lifelines
TOP = 20
HEAD = 46      # lifeline header height
BAR = 14       # activation bar width
SHIFT = 24     # every message sits this much lower, clear of the actor names


class Seq:
    def __init__(self, name, parts, height):
        height += SHIFT
        self.d = Diagram(name, 60 + GAP * len(parts), height + 40)
        self.x = []
        for i, (label, actor) in enumerate(parts):
            cx = 40 + GAP / 2 + i * GAP
            self.x.append(cx)
            w = 36 if actor else 180
            self.d.vertex(label, cx - w / 2, TOP, w, height, LIFE_ACTOR if actor else LIFELINE)
        self.n = 0

    def bar(self, i, y1, y2):
        y1, y2 = y1 + SHIFT, y2 + SHIFT
        self.d.vertex('', self.x[i] - BAR / 2, y1, BAR, y2 - y1, ACTIVATION)

    def _label(self, text):
        self.n += 1
        return f'{self.n}: {text}'

    def msg(self, a, b, text, y, reply=False):
        y += SHIFT
        xa, xb = self.x[a], self.x[b]
        off = BAR / 2 if xb > xa else -BAR / 2
        self.d.line(xa + off, y, xb - off, y, self._label(text), REPLY if reply else MSG)

    def self_(self, a, text, y, h=30):
        y += SHIFT
        x = self.x[a] + BAR / 2
        self.d.line(x, y, x, y + h, self._label(text), SELF, points=[(x + 40, y), (x + 40, y + h)])

    def frame(self, kind, a, b, y1, y2, guards):
        y1, y2, guards = y1 + SHIFT, y2 + SHIFT, [(gy + SHIFT, t) for gy, t in guards]
        """A combined fragment over lifelines a..b; guards = [(y, text)] — a
        dashed separator is drawn above every guard after the first."""
        x1, x2 = self.x[a] - 105, self.x[b] + 105
        self.d.vertex(kind, x1, y1, x2 - x1, y2 - y1, FRAME)
        for k, (gy, text) in enumerate(guards):
            if k:
                self.d.line(x1, gy - 8, x2, gy - 8, '', 'endArrow=none;dashed=1;html=1;rounded=0;')
            self.d.vertex(f'[{text}]', x1 + (62 if k == 0 else 8), gy, 10, 22, GUARD + 'autosize=1;')


def login():
    s = Seq('3.14-tt-dang-nhap', [('Người dùng', True), ('Giao diện React', False), ('Supabase Auth', False), ('PostgreSQL (RLS)', False)], 620)
    s.bar(1, 110, 560); s.bar(2, 160, 250); s.bar(3, 320, 380)
    s.msg(0, 1, 'Nhập email, mật khẩu', 110)
    s.msg(1, 2, 'signInWithPassword(email, mật khẩu)', 160)
    s.frame('alt', 1, 3, 200, 540, [(206, 'thông tin hợp lệ'), (440, 'sai email hoặc mật khẩu')])
    s.msg(2, 1, 'Phiên đăng nhập, JWT', 250, reply=True)
    s.msg(1, 3, 'Đọc vai trò, cơ sở được giao', 320)
    s.msg(3, 1, 'Vai trò và quyền truy cập', 380, reply=True)
    s.msg(1, 0, 'Quay lại trang đang xem', 415, reply=True)
    s.msg(2, 1, 'Lỗi invalid_credentials', 480, reply=True)
    s.msg(1, 0, 'Báo lỗi, giữ nguyên biểu mẫu', 520, reply=True)
    return s.d


def plan():
    s = Seq('3.15-tt-lap-luu-lich-trinh', [('Thành viên', True), ('Trang Lịch trình', False), ('parse-trip-request', False), ('Gemini API', False), ('PostgreSQL', False)], 940)
    s.bar(1, 110, 880); s.bar(2, 150, 300); s.bar(3, 190, 240)
    s.msg(0, 1, 'Gõ câu mô tả, bấm “Điền tự động”', 110)
    s.msg(1, 2, 'POST câu mô tả', 150)
    s.msg(2, 3, 'Đọc yêu cầu, trả về JSON', 190)
    s.msg(3, 2, 'Điểm đến, số ngày, số người, ngân sách', 240, reply=True)
    s.msg(2, 1, 'Các trường đã đọc', 300, reply=True)
    s.self_(1, 'Bổ sung trường thiếu bằng bộ luật', 330)
    s.msg(0, 1, 'Bấm “Tạo lịch trình”', 420)
    s.msg(1, 4, 'Lấy địa điểm của thành phố', 460)
    s.bar(4, 460, 510)
    s.msg(4, 1, 'Danh sách địa điểm', 510, reply=True)
    s.self_(1, 'Chấm điểm, xếp khung giờ, tối ưu 2-opt', 540)
    s.msg(1, 0, 'Hiển thị lịch trình theo ngày', 625, reply=True)
    s.msg(0, 1, 'Bấm “Lưu lịch trình”', 690)
    s.msg(1, 4, 'insert itineraries', 730)
    s.bar(4, 730, 780)
    s.msg(4, 1, 'Mã lịch trình', 780, reply=True)
    s.msg(1, 0, 'Đã lưu; link chia sẻ, nút xuất Excel, PDF', 840, reply=True)
    return s.d


def video():
    s = Seq('3.16-tt-chia-se-video', [('Thành viên', True), ('Trang Chia sẻ quán', False), ('detect-place', False), ('TikTok / YouTube', False), ('Gemini API', False), ('PostgreSQL', False)], 900)
    s.bar(1, 110, 840); s.bar(2, 150, 600)
    s.msg(0, 1, 'Dán link video', 110)
    s.msg(1, 2, 'POST link', 150)
    s.msg(2, 3, 'Lấy tiêu đề, mô tả, phụ đề công khai', 190)
    s.bar(3, 190, 235)
    s.msg(3, 2, 'Dữ liệu công khai của video', 235, reply=True)
    s.self_(2, 'Tìm tên quán bằng bộ luật', 265)
    s.msg(2, 5, 'Đối chiếu known_places, place_aliases', 340)
    s.bar(5, 340, 385)
    s.msg(5, 2, 'Quán khớp', 385, reply=True)
    s.frame('opt', 2, 4, 410, 520, [(416, 'bộ luật không tìm thấy quán')])
    s.msg(2, 4, 'Đọc lại văn bản của video', 460)
    s.bar(4, 460, 500)
    s.msg(4, 2, 'Tên quán có nguyên văn trong video', 500, reply=True)
    s.msg(2, 1, 'Danh sách quán và độ chắc chắn', 600, reply=True)
    s.msg(0, 1, 'Giữ quán đúng, bấm Lưu', 660)
    s.msg(1, 5, 'insert video_reviews', 710)
    s.bar(5, 710, 760)
    s.msg(5, 1, 'OK', 760, reply=True)
    s.msg(1, 0, 'Đã lưu, quán được gắn với video', 810, reply=True)
    return s.d


def vnpay():
    s = Seq('3.17-tt-thanh-toan-vnpay', [('Thành viên', True), ('Trang đặt phòng', False), ('vnpay-create-payment', False), ('Cổng VNPay (sandbox)', False), ('vnpay-return', False), ('PostgreSQL', False)], 900)
    s.bar(1, 110, 340); s.bar(2, 150, 300)
    s.msg(0, 1, 'Chọn thanh toán VNPay', 110)
    s.msg(1, 2, 'POST mã đơn', 150)
    s.msg(2, 5, 'Đọc số tiền và chủ đơn', 190)
    s.bar(5, 190, 230)
    s.msg(5, 2, 'Số tiền', 230, reply=True)
    s.self_(2, 'Ký tham số bằng HMAC-SHA512', 255)
    s.msg(2, 1, 'URL thanh toán đã ký', 300, reply=True)
    s.msg(1, 3, 'Chuyển hướng trình duyệt sang VNPay', 340)
    s.bar(3, 340, 470)
    s.msg(0, 3, 'Nhập thông tin thẻ, xác nhận', 400)
    s.msg(3, 4, 'Chuyển về kèm kết quả và chữ ký', 470)
    s.bar(4, 470, 840)
    s.self_(4, 'Kiểm tra chữ ký, số tiền', 500)
    s.frame('alt', 4, 5, 560, 740, [(566, 'chữ ký hợp lệ, giao dịch thành công'), (670, 'không hợp lệ hoặc thất bại')])
    s.msg(4, 5, 'Đơn chuyển “Đã thanh toán”', 630)
    s.msg(4, 5, 'Ghi giao dịch thất bại, giữ đơn chờ', 715)
    s.msg(4, 0, 'Trang kết quả thanh toán', 800, reply=True)
    return s.d


def sepay():
    s = Seq('3.18-tt-thanh-toan-sepay', [('Thành viên', True), ('Trang thanh toán', False), ('sepay-create-payment', False), ('SePay / ngân hàng', False), ('sepay-webhook', False), ('PostgreSQL', False)], 1120)
    s.bar(1, 110, 1060); s.bar(2, 150, 260)
    s.msg(0, 1, 'Mở trang thanh toán đơn', 110)
    s.msg(1, 2, 'POST mã đơn (kèm JWT)', 150)
    s.msg(2, 5, 'Đọc đơn, kiểm tra chủ đơn', 190)
    s.bar(5, 190, 225)
    s.msg(5, 2, 'Số tiền, mã FT…', 225, reply=True)
    s.msg(2, 1, 'Tài khoản, số tiền, nội dung, ảnh VietQR', 260, reply=True)
    s.msg(1, 0, 'Hiện QR, đếm giờ giữ phòng 30 phút', 300, reply=True)
    s.msg(0, 3, 'Quét QR, chuyển khoản', 360)
    s.bar(3, 360, 720)
    s.msg(3, 4, 'POST giao dịch, Authorization: Apikey', 420)
    s.bar(4, 420, 720)
    s.self_(4, 'Kiểm tra khoá, tách mã FT', 450)
    s.msg(4, 5, 'apply_sepay_transfer(giao dịch)', 530)
    s.bar(5, 530, 680)
    s.frame('alt', 4, 5, 555, 700, [(561, 'đúng tài khoản, mã đơn, đủ tiền'), (640, 'thiếu tiền, sai mã hoặc trùng')])
    s.self_(5, 'Đơn chuyển “Đã thanh toán”', 595, 24)
    s.self_(5, 'Lưu giao dịch để đối soát', 668, 24)
    s.msg(4, 3, '200 OK', 720, reply=True)
    s.frame('loop', 1, 5, 760, 900, [(766, 'mỗi 4 giây, khi trang đang mở')])
    s.msg(1, 5, 'Đọc payment_status của đơn', 820)
    s.bar(5, 820, 870)
    s.msg(5, 1, 'paid', 870, reply=True)
    s.msg(1, 0, '“Đã nhận thanh toán”, phiếu đặt phòng', 960, reply=True)
    return s.d


def assistant():
    s = Seq('3.19-tt-tro-ly', [('Người dùng', True), ('Khung chat', False), ('assistant', False), ('Mô hình tự huấn luyện', False), ('Gemini API', False), ('PostgreSQL', False)], 1000)
    s.bar(1, 110, 940); s.bar(2, 150, 760)
    s.msg(0, 1, 'Gõ câu hỏi', 110)
    s.msg(1, 2, 'POST câu hỏi, các lượt trước', 150)
    s.self_(2, 'Bộ luật đọc ý định', 180)
    s.frame('opt', 2, 3, 235, 350, [(241, 'luật chắc chắn dưới 0,7')])
    s.msg(2, 3, 'Phân loại ý định', 290)
    s.bar(3, 290, 330)
    s.msg(3, 2, 'Ý định, độ tin cậy', 330, reply=True)
    s.msg(2, 5, 'Tìm FAQ, quán, sự kiện liên quan', 400)
    s.bar(5, 400, 440)
    s.msg(5, 2, 'Dữ liệu liên quan', 440, reply=True)
    s.msg(2, 4, 'Diễn đạt lại câu trả lời FAQ từ dữ liệu tìm được', 500)
    s.bar(4, 500, 545)
    s.msg(4, 2, 'Câu trả lời', 545, reply=True)
    s.msg(2, 5, 'Lưu tin nhắn ẩn danh (assistant_messages)', 610)
    s.msg(2, 1, 'Câu trả lời, liên kết, gợi ý', 700, reply=True)
    s.frame('opt', 1, 5, 740, 860, [(746, 'người dùng đã đăng nhập')])
    s.msg(1, 5, 'Lưu cuộc trò chuyện (assistant_conversations)', 810)
    s.msg(1, 0, 'Hiển thị câu trả lời', 900, reply=True)
    return s.d


def partner():
    s = Seq('3.20-tt-duyet-doi-tac', [('Quản trị viên', True), ('Trang quản trị', False), ('PostgreSQL (RPC)', False), ('send-notifications', False), ('Đối tác', True)], 900)
    s.bar(1, 110, 560); s.bar(2, 150, 520)
    s.msg(0, 1, 'Mở hồ sơ chờ duyệt', 110)
    s.msg(1, 2, 'Đọc partner_applications', 150)
    s.msg(2, 1, 'Hồ sơ, giấy tờ', 190, reply=True)
    s.msg(0, 1, 'Bấm Duyệt hoặc Từ chối kèm lý do', 240)
    s.msg(1, 2, 'admin_review_application(hồ sơ, quyết định, lý do)', 280)
    s.self_(2, 'Kiểm tra is_admin()', 300)
    s.frame('alt', 2, 2, 350, 470, [(356, 'duyệt'), (420, 'từ chối')])
    s.self_(2, 'Tạo cơ sở, cấp quyền chủ', 380, 24)
    s.self_(2, 'Lưu lý do', 438, 22)
    s.self_(2, 'Ghi admin_audit, thêm notifications', 480, 24)
    s.msg(2, 1, 'Kết quả', 520, reply=True)
    s.msg(1, 0, 'Cập nhật danh sách hồ sơ', 560, reply=True)
    s.msg(3, 2, 'Tác vụ định kỳ đọc thông báo chưa gửi', 650)
    s.bar(3, 650, 760); s.bar(2, 650, 700)
    s.msg(2, 3, 'Thông báo kết quả duyệt', 700, reply=True)
    s.msg(3, 4, 'Email và thông báo trong cổng đối tác', 760)
    return s.d


if __name__ == '__main__':
    for build in [login, plan, video, vnpay, sepay, assistant, partner]:
        print(build().save(OUT))
