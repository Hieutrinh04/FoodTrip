"""Activity diagrams (Hình 3.7 – 3.13), drawn as swimlanes. Every node's lane,
column and height is chosen by hand below.

Lane i is 460 wide; its centre is 250 + 460 i, with a left column at -115 and a
right column at +115. Loops run along lane margins where nothing else is drawn.
"""
import sys
from dio import Diagram, START, END, ACTION, DECISION, LANE, FLOW

OUT = sys.argv[1] if len(sys.argv) > 1 else '..'
LW = 460          # lane width
TOP = 20          # lane top


class Act:
    def __init__(self, name, lanes, height):
        self.d = Diagram(name, 40 + LW * len(lanes), height + 60)
        self.lanes = [self.d.vertex(t, 20 + i * LW, TOP, LW, height, LANE) for i, t in enumerate(lanes)]

    def cx(self, lane, dx=0):
        return 20 + lane * LW + LW / 2 + dx

    def _put(self, label, lane, y, w, h, style, dx=0):
        x = self.cx(lane, dx) - w / 2
        return self.d.vertex(label, x - (20 + lane * LW), y - TOP, w, h, style, parent=self.lanes[lane])

    def start(self, lane, y, dx=0):
        return self._put('', lane, y, 30, 30, START, dx)

    def end(self, lane, y, dx=0):
        return self._put('', lane, y, 32, 32, END, dx)

    def act(self, label, lane, y, dx=0, w=270, h=58):
        return self._put(label, lane, y, w, h, ACTION, dx)

    def dec(self, label, lane, y, dx=0, w=170, h=96):
        return self._put(label, lane, y, w, h, DECISION, dx)

    def merge(self, lane, y, dx=0):
        return self._put('', lane, y, 40, 40, 'rhombus;html=1;fillColor=#ffffff;', dx)

    def go(self, a, b, label='', points=(), exit=None, entry=None):
        return self.d.edge(a, b, label, FLOW, points=points, exit=exit, entry=entry)


def login():
    # user columns 135 | 250 | 365 ; system 595 | 710 | 825
    a = Act('3.7-hd-dang-nhap', ['Người dùng', 'Hệ thống FoodTrip'], 1180)
    s = a.start(0, 70)
    open_ = a.act('Mở hộp thoại Đăng nhập / Đăng ký', 0, 140)
    has = a.dec('Đã có tài khoản?', 0, 240)
    inp = a.act('Nhập email, mật khẩu', 0, 400, dx=-115, w=180, h=70)
    reg = a.act('Nhập email, mật khẩu, tên hiển thị', 0, 400, dx=115, w=200, h=70)
    create = a.act('Tạo tài khoản chưa xác nhận, gửi email xác nhận', 1, 400, dx=-115, w=210, h=70)
    link = a.act('Mở liên kết xác nhận trong email', 0, 530, dx=115, w=200)
    active = a.act('Xác nhận email, kích hoạt tài khoản', 1, 530, dx=-115, w=210)
    verify = a.act('Kiểm tra email và mật khẩu', 1, 640, dx=-115, w=210)
    ok = a.dec('Hợp lệ?', 1, 740, dx=-115, w=150, h=96)
    err = a.act('Báo lỗi, giữ nguyên biểu mẫu', 0, 760, dx=115, w=200)
    sess = a.act('Tạo phiên đăng nhập, tải vai trò và quyền truy cập', 1, 900, dx=-115, w=210, h=70)
    back = a.act('Quay lại đúng trang đang xem', 0, 1030)
    e = a.end(0, 1130)
    a.go(s, open_); a.go(open_, has)
    a.go(has, inp, 'Có', exit=(0, 0.5), entry=(0.5, 0))
    a.go(has, reg, 'Chưa', exit=(1, 0.5), entry=(0.5, 0))
    a.go(reg, create, exit=(1, 0.5), entry=(0, 0.5))
    a.go(create, link, exit=(0.5, 1), entry=(0.5, 0), points=[(595, 500), (365, 500)])
    a.go(link, active, exit=(1, 0.5), entry=(0, 0.5))
    a.go(active, sess, exit=(1, 0.5), entry=(1, 0.5), points=[(860, 559), (860, 935)])
    a.go(inp, verify, exit=(0.5, 1), entry=(0, 0.5), points=[(135, 669)])
    a.go(verify, ok)
    a.go(ok, err, 'Không', exit=(0, 0.5), entry=(1, 0.5))
    a.go(err, inp, exit=(0, 0.5), entry=(0, 0.5), points=[(32, 789), (32, 435)])
    a.go(ok, sess, 'Có')
    a.go(sess, back, exit=(0.5, 1), entry=(1, 0.5), points=[(595, 1059)])
    a.go(back, e)
    return a.d


def plan():
    a = Act('3.8-hd-lap-lich-trinh', ['Thành viên', 'Hệ thống FoodTrip'], 1560)
    s = a.start(0, 70)
    how = a.dec('Mô tả bằng một câu?', 0, 130)
    text = a.act('Gõ câu mô tả, bấm “Điền tự động”', 0, 270, dx=115, w=200, h=70)
    wiz = a.act('Đi qua 6 bước: điểm đến, ngày, số người, ngân sách, sở thích, phương tiện', 0, 270, dx=-115, w=200, h=100)
    read = a.act('Gemini đọc yêu cầu; bộ luật bổ sung chỗ còn thiếu', 1, 270, dx=-115, w=210, h=70)
    fill = a.act('Điền sẵn các bước, hiện “AI đã hiểu: …”', 1, 380, dx=-115, w=210, h=70)
    go = a.act('Bấm “Tạo lịch trình”', 0, 520)
    logged = a.dec('Đã đăng nhập?', 1, 500)
    login = a.act('Đăng nhập; lựa chọn đang điền được giữ', 0, 640, dx=115, w=200, h=70)
    places = a.act('Lấy địa điểm của thành phố từ danh mục và bản đồ', 1, 640, dx=115, w=210, h=70)
    score = a.act('Chấm điểm 5 tiêu chí bằng mô hình tổng có trọng số', 1, 740, dx=115, w=210, h=70)
    slot = a.act('Xếp địa điểm vào từng ngày, khung giờ', 1, 840, dx=115, w=210, h=70)
    opt = a.act('Tối ưu thứ tự trong ngày (2-opt, hoán đổi)', 1, 940, dx=115, w=210, h=70)
    extra = a.act('Lấy dự báo thời tiết, vẽ tuyến đường', 1, 1040, dx=115, w=210, h=70)
    view = a.act('Xem lịch trình theo ngày trên bản đồ', 0, 1150, h=70)
    happy = a.dec('Ưng ý?', 0, 1260)
    edit = a.act('Cập nhật lịch trình theo thao tác đổi quán, kéo thả thứ tự', 1, 1273, dx=-115, w=210, h=70)
    save = a.act('Lưu, chia sẻ link hoặc xuất Excel, PDF', 0, 1410)
    e = a.end(0, 1500)
    a.go(s, how)
    a.go(how, text, 'Có', exit=(1, 0.5), entry=(0.5, 0))
    a.go(how, wiz, 'Không', exit=(0, 0.5), entry=(0.5, 0))
    a.go(text, read, exit=(1, 0.5), entry=(0, 0.5))
    a.go(read, fill)
    a.go(fill, go, exit=(0.5, 1), entry=(0.5, 0), points=[(595, 490), (250, 490)])
    a.go(wiz, go, exit=(0.5, 1), entry=(0, 0.5), points=[(135, 549)])
    a.go(go, logged, exit=(1, 0.5), entry=(0, 0.5))
    a.go(logged, login, 'Chưa', exit=(0.5, 1), entry=(1, 0.5), points=[(710, 675)])
    a.go(login, go, exit=(0.5, 0), entry=(0.5, 1), points=[(365, 605), (250, 605)])
    a.go(logged, places, 'Rồi', exit=(1, 0.5), entry=(0.5, 0), points=[(825, 548)])
    a.go(places, score); a.go(score, slot); a.go(slot, opt); a.go(opt, extra)
    a.go(extra, view, exit=(0.5, 1), entry=(0.5, 0), points=[(825, 1125), (250, 1125)])
    a.go(view, happy)
    a.go(happy, edit, 'Chưa', exit=(1, 0.5), entry=(0, 0.5))
    a.go(edit, view, exit=(0.5, 0), entry=(1, 0.5), points=[(595, 1185)])
    a.go(happy, save, 'Rồi')
    a.go(save, e)
    return a.d


def video():
    a = Act('3.9-hd-chia-se-video', ['Thành viên', 'Hệ thống FoodTrip', 'TikTok / YouTube'], 1080)
    s = a.start(0, 70)
    paste = a.act('Dán link video vào trang Chia sẻ quán', 0, 133)
    valid = a.dec('Link TikTok, YouTube hợp lệ?', 1, 114, w=190, h=96)
    bad = a.act('Báo link không được hỗ trợ', 0, 260, dx=115, w=200)
    e1 = a.end(0, 350, dx=115)
    fetch = a.act('Trả tiêu đề, mô tả, thẻ vị trí, phụ đề công khai', 2, 127, w=280, h=70)
    rules = a.act('Tìm tên quán bằng bộ luật và danh mục quán đã biết', 1, 260, dx=115, w=210, h=70)
    found = a.dec('Tìm thấy quán?', 1, 370, dx=115, w=170)
    ai = a.act('Gemini đọc lại, chỉ giữ tên có nguyên văn trong video', 2, 383, w=280, h=70)
    match = a.act('Đối chiếu danh mục, tìm vị trí trên bản đồ', 1, 520, dx=115, w=210, h=70)
    multi = a.dec('Video là lịch trình nhiều ngày?', 1, 630, dx=115, w=190, h=104)
    days = a.act('Dựng kế hoạch theo từng ngày', 2, 647, w=280, h=70)
    show = a.act('Hiện các quán tìm được và mức độ chắc chắn', 1, 790, dx=115, w=210, h=70)
    pick = a.act('Bỏ quán sai, giữ quán đúng', 0, 796)
    save = a.act('Lưu video review, gắn quán; có thể đưa vào lịch trình', 0, 900, h=70)
    rev = a.act('Lưu bài, cập nhật số lượt chia sẻ của quán', 1, 900, dx=-115, w=210, h=70)
    e = a.end(1, 1010, dx=-115)
    a.go(s, paste)
    a.go(paste, valid, exit=(1, 0.5), entry=(0, 0.5))
    a.go(valid, bad, 'Không', exit=(0.5, 1), entry=(1, 0.5), points=[(710, 289)])
    a.go(bad, e1)
    a.go(valid, fetch, 'Có', exit=(1, 0.5), entry=(0, 0.5))
    a.go(fetch, rules, exit=(0.5, 1), entry=(1, 0.5), points=[(1170, 295)])
    a.go(rules, found)
    a.go(found, ai, 'Không', exit=(1, 0.5), entry=(0, 0.5))
    a.go(ai, match, exit=(0.5, 1), entry=(1, 0.5), points=[(1170, 555)])
    a.go(found, match, 'Có')
    a.go(match, multi)
    a.go(multi, days, 'Có', exit=(1, 0.5), entry=(0, 0.5))
    a.go(days, show, exit=(0.5, 1), entry=(1, 0.5), points=[(1170, 825)])
    a.go(multi, show, 'Không')
    a.go(show, pick, exit=(0, 0.5), entry=(1, 0.5))
    a.go(pick, save)
    a.go(save, rev, exit=(1, 0.5), entry=(0, 0.5))
    a.go(rev, e)
    return a.d


def booking():
    a = Act('3.10-hd-dat-phong', ['Thành viên', 'Hệ thống FoodTrip', 'SePay / ngân hàng'], 1320)
    s = a.start(0, 70)
    pick = a.act('Chọn khách sạn đối tác, ngày nhận, trả phòng, số khách', 0, 130, h=70)
    quote = a.act('Báo giá và tồn phòng của từng đêm', 1, 130, h=70)
    room = a.dec('Còn phòng?', 1, 240)
    info = a.act('Chọn phòng, nhập họ tên, số điện thoại', 0, 259)
    confirm = a.act('Bấm “Đặt phòng & chuyển khoản”', 0, 360)
    full = a.act('Báo hết phòng, gợi ý cơ sở đối tác gần đó', 1, 380, h=70)
    e1 = a.end(1, 480)
    hold = a.act('Tạo đơn chờ thanh toán, giữ phòng 30 phút', 1, 560, h=70)
    qr = a.act('Hiện mã VietQR: số tiền và nội dung mã đơn FT…', 1, 670, h=70)
    pay = a.act('Quét QR, chuyển khoản', 0, 676)
    hook = a.act('SePay thấy tiền về, gọi webhook kèm khoá API', 2, 765, h=70)
    check = a.dec('Đúng tài khoản, mã đơn và đủ tiền?', 1, 875, w=240, h=120)
    paid = a.act('Đơn chuyển “Đã thanh toán”, báo cho đối tác', 1, 1040, dx=-115, w=210, h=70)
    log = a.act('Ghi giao dịch để đối soát thủ công', 1, 1040, dx=115, w=210, h=70)
    late = a.act('Quá 30 phút: tác vụ định kỳ huỷ đơn, trả phòng', 1, 1140, dx=115, w=210, h=70)
    e2 = a.end(1, 1250, dx=115)
    done = a.act('Trang thanh toán tự chuyển sang “Đã nhận”, hiện phiếu đặt phòng', 0, 1140, h=70)
    e = a.end(0, 1250)
    a.go(s, pick)
    a.go(pick, quote, exit=(1, 0.5), entry=(0, 0.5))
    a.go(quote, room)
    a.go(room, info, 'Có', exit=(0, 0.5), entry=(1, 0.5))
    a.go(room, full, 'Không')
    a.go(full, e1)
    a.go(info, confirm)
    a.go(confirm, hold, exit=(0.5, 1), entry=(0, 0.5), points=[(250, 595)])
    a.go(hold, qr)
    a.go(qr, pay, exit=(0, 0.5), entry=(1, 0.5))
    a.go(pay, hook, exit=(0.5, 1), entry=(0, 0.5), points=[(250, 800)])
    a.go(hook, check, exit=(0.5, 1), entry=(0.5, 0), points=[(1170, 852), (710, 852)])
    a.go(check, paid, 'Có', exit=(0.5, 1), entry=(0.5, 0), points=[(710, 1010), (595, 1010)])
    a.go(check, log, 'Không', exit=(1, 0.5), entry=(0.5, 0), points=[(825, 935)])
    a.go(log, late)
    a.go(late, e2)
    a.go(paid, done, exit=(0.5, 1), entry=(1, 0.5), points=[(595, 1175)])
    a.go(done, e)
    return a.d


def tour():
    a = Act('3.11-hd-dat-tour', ['Thành viên', 'Hệ thống FoodTrip', 'Đơn vị tour'], 1020)
    s = a.start(0, 70)
    pick = a.act('Chọn tour, lịch khởi hành, số khách, hạng lưu trú', 0, 130, h=70)
    price = a.act('Tính giá ở máy chủ, tạo yêu cầu giữ chỗ “chờ xác nhận”', 1, 130, h=70)
    notify = a.act('Nhận thông báo yêu cầu mới', 2, 130, h=70)
    ok = a.dec('Xác nhận trong 48 giờ?', 2, 250, w=190, h=104)
    cancel = a.act('Huỷ yêu cầu, trả lại chỗ', 1, 273)
    told = a.act('Nhận thông báo yêu cầu bị huỷ', 0, 273)
    e1 = a.end(0, 370)
    assign = a.act('Xác nhận chỗ, phân công hướng dẫn viên', 2, 410, h=70)
    conf = a.act('Đơn “Đã xác nhận”, báo cho khách', 1, 410, h=70)
    online = a.dec('Đơn vị thu tiền qua FoodTrip?', 0, 520, w=190, h=96)
    qr = a.act('Quét mã QR, chuyển khoản', 0, 650, dx=115, w=200)
    direct = a.act('Thanh toán trực tiếp với đơn vị', 0, 650, dx=-115, w=200)
    paid = a.act('Webhook SePay ghi nhận đã thanh toán', 1, 644, h=70)
    merge = a.merge(0, 770)
    review = a.act('Đi tour; sau chuyến đi được mời đánh giá', 0, 850, h=70)
    e = a.end(0, 960)
    a.go(s, pick)
    a.go(pick, price, exit=(1, 0.5), entry=(0, 0.5))
    a.go(price, notify, exit=(1, 0.5), entry=(0, 0.5))
    a.go(notify, ok)
    a.go(ok, cancel, 'Không', exit=(0, 0.5), entry=(1, 0.5))
    a.go(cancel, told, exit=(0, 0.5), entry=(1, 0.5))
    a.go(told, e1)
    a.go(ok, assign, 'Có')
    a.go(assign, conf, exit=(0, 0.5), entry=(1, 0.5))
    a.go(conf, online, exit=(0.5, 1), entry=(0.5, 0), points=[(710, 500), (250, 500)])
    a.go(online, qr, 'Có', exit=(1, 0.5), entry=(0.5, 0), points=[(365, 568)])
    a.go(online, direct, 'Không', exit=(0, 0.5), entry=(0.5, 0), points=[(135, 568)])
    a.go(qr, paid, exit=(1, 0.5), entry=(0, 0.5))
    a.go(paid, merge, exit=(0.5, 1), entry=(1, 0.5), points=[(710, 790)])
    a.go(direct, merge, exit=(0.5, 1), entry=(0, 0.5), points=[(135, 790)])
    a.go(merge, review)
    a.go(review, e)
    return a.d


def partner():
    a = Act('3.12-hd-duyet-doi-tac', ['Đối tác', 'Hệ thống FoodTrip', 'Quản trị viên'], 1040)
    s = a.start(0, 70)
    form = a.act('Điền hồ sơ: cơ sở, liên hệ, giấy tờ', 0, 130)
    terms = a.act('Đọc và chấp nhận điều khoản hoa hồng', 0, 230)
    store = a.act('Lưu hồ sơ “chờ duyệt”, báo quản trị viên', 1, 224, h=70)
    look = a.act('Xem hồ sơ và giấy tờ', 2, 230)
    ok = a.dec('Hồ sơ hợp lệ?', 2, 330)
    refuse = a.act('Từ chối, ghi rõ lý do', 2, 470)
    told = a.act('Báo kết quả và lý do cho đối tác', 1, 470)
    fix = a.act('Sửa hồ sơ, gửi lại', 0, 470)
    approve = a.act('Duyệt hồ sơ', 2, 600)
    grant = a.act('Tạo cơ sở, cấp quyền chủ cơ sở, ghi nhật ký quản trị', 1, 594, h=70)
    check = a.act('Hoàn thiện danh sách kiểm tra: ảnh, phòng, giá, tài khoản nhận tiền', 0, 590, h=78)
    ready = a.dec('Đủ điều kiện mở bán?', 1, 712, w=190, h=96)
    sell = a.act('Mở bán: cơ sở hiện “Đặt ngay trên FoodTrip”', 1, 860, h=70)
    e = a.end(1, 970)
    a.go(s, form); a.go(form, terms)
    a.go(terms, store, exit=(1, 0.5), entry=(0, 0.5))
    a.go(store, look, exit=(1, 0.5), entry=(0, 0.5))
    a.go(look, ok)
    a.go(ok, refuse, 'Không')
    a.go(refuse, told, exit=(0, 0.5), entry=(1, 0.5))
    a.go(told, fix, exit=(0, 0.5), entry=(1, 0.5))
    a.go(fix, store, exit=(0.5, 0), entry=(0.5, 1), points=[(250, 440), (710, 440)])
    a.go(ok, approve, 'Có', exit=(1, 0.5), entry=(1, 0.5), points=[(1360, 378), (1360, 629)])
    a.go(approve, grant, exit=(0, 0.5), entry=(1, 0.5))
    a.go(grant, check, exit=(0, 0.5), entry=(1, 0.5))
    a.go(check, ready, exit=(0.5, 1), entry=(0, 0.5), points=[(250, 760)])
    a.go(ready, check, 'Chưa', exit=(0.5, 0), entry=(1, 0.75), points=[(710, 690), (420, 690), (420, 648)])
    a.go(ready, sell, 'Đủ')
    a.go(sell, e)
    return a.d


def assistant():
    a = Act('3.13-hd-tro-ly', ['Người dùng', 'Khung chat (trình duyệt)', 'Máy chủ trợ lý'], 1100)
    s = a.start(0, 70)
    ask = a.act('Gõ câu hỏi hoặc yêu cầu lên lịch', 0, 130)
    local = a.dec('Hỏi về đơn của mình hoặc chuyến đi đang bàn?', 1, 99, w=210, h=120)
    mine = a.act('Đọc đơn, chuyến đi của tài khoản và trả lời', 1, 270, h=70)
    rules = a.act('Bộ luật đọc ý định và thông tin trong câu', 2, 124, h=70)
    model = a.dec('Luật chắc chắn dưới 0,7?', 2, 240, w=190, h=104)
    ml = a.act('Hỏi mô hình PhoBERT tự huấn luyện; dùng khi mô hình ≥ 0,8', 2, 400, h=70)
    rag = a.act('Tìm mục FAQ, quán, sự kiện liên quan (RAG)', 2, 520, h=70)
    llm = a.act('Gemini diễn đạt lại câu trả lời FAQ (câu tính toán không gửi AI); lỗi thì giữ câu có sẵn', 2, 640, h=78)
    show = a.act('Hiện câu trả lời, gợi ý câu hỏi, nút hành động', 1, 644, h=70)
    save = a.act('Lưu cuộc trò chuyện vào tài khoản (nếu đã đăng nhập)', 1, 760, h=70)
    good = a.dec('Câu trả lời đúng ý?', 0, 747)
    human = a.act('Gửi câu hỏi kèm hội thoại cho nhân viên hỗ trợ', 0, 900, h=70)
    e = a.end(0, 1020)
    a.go(s, ask)
    a.go(ask, local, exit=(1, 0.5), entry=(0, 0.5))
    a.go(local, mine, 'Có')
    a.go(local, rules, 'Không', exit=(1, 0.5), entry=(0, 0.5))
    a.go(rules, model)
    a.go(model, ml, 'Có')
    a.go(model, rag, 'Không', exit=(1, 0.5), entry=(1, 0.5), points=[(1370, 292), (1370, 555)])
    a.go(ml, rag); a.go(rag, llm)
    a.go(llm, show, exit=(0, 0.5), entry=(1, 0.5))
    a.go(mine, show)
    a.go(show, save)
    a.go(save, good, exit=(0, 0.5), entry=(1, 0.5))
    a.go(good, human, 'Không')
    a.go(human, e)
    a.go(good, e, 'Đúng', exit=(0, 0.5), entry=(0, 0.5), points=[(80, 795), (80, 1036)])
    return a.d


if __name__ == '__main__':
    for build in [login, plan, video, booking, tour, partner, assistant]:
        print(build().save(OUT))
