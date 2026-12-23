"""Use case diagrams (Hình 3.1 – 3.6). Coordinates are chosen by hand."""
import sys
from dio import Diagram, ACTOR, USECASE, SYSTEM, ASSOC, GEN, DEP

OUT = sys.argv[1] if len(sys.argv) > 1 else '..'
INC, EXT = '«include»', '«extend»'


SHARED = USECASE.replace('fillColor=#ffffff;', 'fillColor=#FFF2CC;')
NOTEBOX = 'rounded=0;whiteSpace=wrap;html=1;fillColor=#ffffff;align=left;verticalAlign=top;spacingLeft=8;spacingTop=4;fontFamily=Times New Roman;fontSize=16;'


def legend(d, x, y):
    """Key: shared use cases are shaded, one-actor use cases stay white."""
    d.vertex('<b>Chú thích</b>', x, y, 420, 120, NOTEBOX)
    d.vertex('', x + 16, y + 38, 70, 30, SHARED)
    d.vertex('Chức năng dùng chung của nhiều tác nhân', x + 96, y + 36, 320, 34, 'text;html=1;fontFamily=Times New Roman;fontSize=16;verticalAlign=middle;')
    d.vertex('', x + 16, y + 78, 70, 30, USECASE)
    d.vertex('Chức năng riêng của một tác nhân', x + 96, y + 76, 320, 34, 'text;html=1;fontFamily=Times New Roman;fontSize=16;verticalAlign=middle;')


def overview():
    """Six separate actors, no inheritance: each actor is joined to every use case it
    performs, and use cases performed by more than one actor are shaded."""
    step = 70
    left = [  # (label, actors)  G = khách vãng lai, M = thành viên
        ('Khám phá địa điểm, thành phố', 'GM'), ('Khám phá công trình 3D', 'GM'), ('Ăn gì gần đây? (vòng quay)', 'GM'),
        ('Trò chuyện với trợ lý FoodTrip', 'GM'), ('Tra cứu tour, vé xe, vé máy bay', 'GM'), ('Xem sự kiện ẩm thực, ưu đãi', 'GM'),
        ('Đăng ký, đăng nhập', 'G'),
        ('Lập lịch trình', 'M'), ('Lưu, chia sẻ, xuất lịch trình', 'M'), ('Chia sẻ quán từ video', 'M'),
        ('Cộng đồng, đánh giá quán', 'M'), ('Đặt phòng khách sạn đối tác', 'M'), ('Đặt tour', 'M'),
        ('Đặt vé xe khách, vé máy bay', 'M'), ('Thanh toán chuyển khoản QR', 'M'), ('Chuyến đi trực tiếp theo nhóm', 'M'),
        ('Đăng ký làm đối tác, nhà xe', 'M'), ('Quản lý tài khoản cá nhân', 'M'),
    ]
    right = [  # L = đối tác lưu trú, T = đơn vị tour, B = nhà xe, A = quản trị viên
        ('Quản lý cơ sở, phòng, lịch giá', 'L'), ('Xử lý đơn đặt phòng', 'L'), ('Tạo ưu đãi, đề xuất sự kiện', 'LT'),
        ('Quản lý tour, lịch khởi hành', 'T'), ('Xác nhận giữ chỗ tour', 'T'), ('Xem doanh thu, đối soát', 'LTB'),
        ('Quản lý xe, tuyến, lịch chạy', 'B'), ('Quản lý vé, danh sách khách', 'B'),
        ('Duyệt đối tác, nhà xe, sự kiện', 'A'), ('Kiểm duyệt nội dung, báo cáo vi phạm', 'A'),
        ('Đối soát, hoàn tiền, giao dịch', 'A'), ('Quản lý người dùng, phân quyền', 'A'),
    ]
    top = 80
    H = top + len(left) * step + 20
    d = Diagram('3.1-uc-tong-quat', 1500, H + 60)
    d.vertex('Website hỗ trợ du lịch tự túc FoodTrip', 330, 30, 840, H, SYSTEM)
    L = [d.vertex(t, 380, top + i * step, 330, 54, SHARED if len(w) > 1 else USECASE) for i, (t, w) in enumerate(left)]
    ry = [top + i * (step + 22) for i in range(len(right))]
    R = [d.vertex(t, 800, y, 330, 54, SHARED if len(w) > 1 else USECASE) for (t, w), y in zip(right, ry)]
    legend(d, 760, ry[-1] + 90)

    def mid(rows, ys):
        return sum(ys[i] for i in rows) / len(rows) - 13
    who = lambda items, k: [i for i, (_, w) in enumerate(items) if k in w]
    ly = [top + i * step for i in range(len(left))]
    actors = {'G': ('Khách vãng lai', 120, mid(who(left, 'G'), ly), 'L'), 'M': ('Thành viên', 120, mid(who(left, 'M')[6:], ly), 'L'),
              'L': ('Đối tác lưu trú', 1330, mid([0, 1], ry), 'R'), 'T': ('Đơn vị tour', 1330, mid([3, 4], ry), 'R'),
              'B': ('Nhà xe', 1330, mid([6, 7], ry), 'R'), 'A': ('Quản trị viên', 1330, mid([9, 10], ry), 'R')}
    for k, (label, x, y, side) in actors.items():
        a = d.vertex(label, x, y, 40, 80, ACTOR)
        items, boxes = (left, L) if side == 'L' else (right, R)
        for i in who(items, k):
            if side == 'L':
                d.edge(a, boxes[i], style=ASSOC, exit=(1, 0.5), entry=(0, 0.5))
            else:
                d.edge(a, boxes[i], style=ASSOC, exit=(0, 0.5), entry=(1, 0.5))
    return d


def role(name, title, actors, cases, height=None, gens=()):
    """One actor group on the left, its use cases in a column, and the use cases
    they include or are extended by in a second column.

    actors: [(label, x, y)], cases: [(label, [actor indexes], [(kind, label)])]
    """
    rows = sum(max(1, len(extra)) for _, _, extra in cases)
    has_shared = any(c[0].startswith('*') for c in cases)
    h = (height or 110 + rows * 74) + (150 if has_shared else 0)
    d = Diagram(name, 1400, h + 40)
    d.vertex(title, 300, 20, 1060, h, SYSTEM)
    A = [d.vertex(label, x, y, 40, 80, ACTOR) for label, x, y in actors]
    y = 80
    for label, who, extra in cases:
        span = max(1, len(extra))
        cy = y + (span - 1) * 74 / 2
        shared = label.startswith('*')
        main = d.vertex(label.lstrip('*'), 350, cy, 340, 56, SHARED if shared else USECASE)
        for a in who:
            d.edge(A[a], main, style=ASSOC, exit=(1, 0.5), entry=(0, 0.5))
        for i, (kind, text) in enumerate(extra):
            other = d.vertex(text, 960, y + i * 74, 340, 56, USECASE)
            if kind == 'include':
                d.edge(main, other, INC, style=DEP, exit=(1, 0.5), entry=(0, 0.5))
            else:
                d.edge(other, main, EXT, style=DEP, exit=(0, 0.5), entry=(1, 0.5))
        y += span * 74
    # Generalisation (child inherits the parent's use cases), routed down the left margin.
    for k, (child, parent) in enumerate(gens):
        cx = 40 + 14 * k
        cy, py = actors[child][2] + 40, actors[parent][2] + 40
        d.edge(A[child], A[parent], style=GEN, exit=(0, 0.5), entry=(0, 0.5), points=[(cx, cy), (cx, py)])
    if has_shared:
        legend(d, 920, h - 140)
    return d, A


def guest():
    d, A = role('3.2-uc-khach-vang-lai', 'Phân hệ khách vãng lai', [('Khách vãng lai', 120, 450)], [
        ('*Khám phá địa điểm trên bản đồ', [0], [('extend', 'Lọc theo loại món, giờ mở cửa'), ('extend', 'Xem chi tiết địa điểm, Street View')]),
        ('*Khám phá công trình 3D', [0], [('extend', 'Tham quan cùng người đang trực tuyến')]),
        ('*Ăn gì gần đây? (vòng quay)', [0], [('include', 'Tìm quán gần vị trí hiện tại')]),
        ('*Trò chuyện với trợ lý FoodTrip', [0], [('extend', 'Gửi câu hỏi cho nhân viên hỗ trợ')]),
        ('*Tra cứu tour, vé xe, vé máy bay', [0], []),
        ('*Xem sự kiện ẩm thực, ưu đãi', [0], []),
        ('Xem lịch trình được chia sẻ', [0], []),
        ('Xem trước bảng tin cộng đồng', [0], []),
        ('Đăng ký tài khoản', [0], [('include', 'Xác nhận email')]),
        ('Đăng nhập', [0], [('extend', 'Khôi phục mật khẩu')]),
    ])
    return d


def member():
    d, A = role('3.3-uc-thanh-vien', 'Phân hệ thành viên', [('Thành viên', 120, 680)], [
        ('Lập lịch trình', [0], [('include', 'Chấm điểm và tối ưu tuyến trong ngày'), ('extend', 'Điền tự động từ một câu mô tả')]),
        ('Lưu lịch trình', [0], [('extend', 'Chia sẻ lịch trình qua link'), ('extend', 'Xuất Excel, PDF')]),
        ('Chia sẻ quán từ video', [0], [('extend', 'Dựng lại lịch trình nhiều ngày')]),
        ('Đăng bài, bình luận cộng đồng', [0], [('extend', 'Báo cáo nội dung vi phạm')]),
        ('Đánh giá quán, lưu địa điểm', [0], []),
        ('Đặt phòng khách sạn đối tác', [0], [('include', 'Thanh toán chuyển khoản QR')]),
        ('Đặt tour', [0], [('extend', 'Thanh toán khi đơn vị xác nhận chỗ')]),
        ('Đặt vé xe khách', [0], [('include', 'Chọn ghế trên sơ đồ xe'), ('extend', 'Đặt khứ hồi, mã đơn chung')]),
        ('Đặt vé máy bay (mô phỏng)', [0], [('include', 'Chọn ghế lượt đi, lượt về')]),
        ('Huỷ đơn đặt chỗ', [0], [('extend', 'Nhận hoàn tiền theo chính sách')]),
        ('Chuyến đi trực tiếp theo nhóm', [0], [('include', 'Chia sẻ vị trí thời gian thực')]),
        ('Xem lại lịch sử trò chuyện', [0], []),
        ('Đăng ký làm đối tác, nhà xe', [0], []),
        ('Quản lý tài khoản cá nhân', [0], [('extend', 'Đổi ảnh đại diện'), ('extend', 'Xoá tài khoản')]),
    ])
    return d


def lodging():
    d, A = role('3.4-uc-doi-tac-luu-tru', 'Cổng đối tác lưu trú', [('Chủ cơ sở', 140, 253), ('Nhân viên', 140, 623)], [
        ('Đăng ký làm đối tác', [0], [('include', 'Chấp nhận điều khoản hoa hồng')]),
        ('Hoàn thiện hồ sơ cơ sở', [0], [('include', 'Khai tài khoản nhận tiền')]),
        ('Quản lý loại phòng, tồn phòng', [0], [('extend', 'Đặt giá, số phòng theo ngày')]),
        ('Quản lý nhân viên', [0], []),
        ('*Xem doanh thu, đối soát', [0], []),
        ('*Tạo ưu đãi, đề xuất sự kiện', [0], []),
        ('Phản hồi đánh giá', [1], []),
        ('Xem tổng quan cơ sở', [1], []),
        ('Xử lý đơn đặt phòng', [1], [('extend', 'Từ chối đơn, hoàn tiền'), ('extend', 'Ghi nhận nhận phòng, trả phòng')]),
    ], gens=[(0, 1)])
    return d


def tour():
    d, A = role('3.5-uc-don-vi-tour', 'Cổng đơn vị tour', [('Chủ đơn vị', 140, 77), ('Quản lý tour', 140, 364), ('Hướng dẫn viên', 140, 586)], [
        ('Đăng ký đơn vị tour', [0], [('include', 'Chấp nhận điều khoản')]),
        ('Quản lý thành viên đơn vị', [0], []),
        ('Soạn tour, bảng giá', [1], [('extend', 'Tạo tour từ bài mẫu')]),
        ('Tạo lịch khởi hành', [1], [('include', 'Phân công hướng dẫn viên')]),
        ('Xác nhận yêu cầu giữ chỗ', [1], [('extend', 'Từ chối, hoàn tiền')]),
        ('Trả lời đánh giá tour', [1], []),
        ('*Xem đối soát đơn vị', [1], []),
        ('*Tạo ưu đãi, đề xuất sự kiện', [1], []),
        ('Xem danh sách đoàn được giao', [2], []),
    ], gens=[(0, 1)])
    return d


def bus():
    d, A = role('3.5b-uc-nha-xe', 'Cổng nhà xe', [('Chủ nhà xe', 140, 280), ('Nhân viên nhà xe', 140, 610)], [
        ('Đăng ký nhà xe', [0], [('include', 'Chấp nhận điều khoản hoa hồng')]),
        ('Quản lý xe và sơ đồ ghế', [0], [('extend', 'Thêm xe từ mẫu có sẵn')]),
        ('Quản lý tuyến, điểm đón trả', [0], []),
        ('Lên lịch chạy và mở bán', [0], [('extend', 'Đóng bán, huỷ chuyến')]),
        ('Cài đặt thanh toán, tài khoản nhận tiền', [0], []),
        ('*Xem thanh toán và đối soát', [0], []),
        ('Quản lý nhân viên nhà xe', [0], []),
        ('Xem danh sách khách theo chuyến', [1], [('extend', 'Xác nhận khách lên xe'), ('extend', 'Ghi nhận đã thu tiền tại xe')]),
    ], gens=[(0, 1)])
    return d


def admin():
    d, A = role('3.6-uc-quan-tri-vien', 'Phân hệ quản trị', [('Quản trị viên', 120, 560)], [
        ('Xem tổng quan, trạng thái hệ thống', [0], []),
        ('Duyệt hồ sơ đối tác, đơn vị tour, nhà xe', [0], [('include', 'Ghi nhật ký thao tác'), ('extend', 'Từ chối kèm lý do')]),
        ('Duyệt sự kiện ẩm thực, ưu đãi', [0], []),
        ('Kiểm duyệt nội dung', [0], [('extend', 'Xử lý báo cáo vi phạm')]),
        ('Quản lý đặt phòng, vé xe, giao dịch', [0], [('extend', 'Khớp giao dịch thủ công')]),
        ('Đối soát hoa hồng, hoàn tiền', [0], []),
        ('Quản lý người dùng, quyền quản trị', [0], []),
        ('Xử lý liên hệ, hội thoại chuyển nhân viên', [0], []),
        ('Xem nhật ký thao tác', [0], []),
    ])
    return d


if __name__ == '__main__':
    for build in [overview, guest, member, lodging, tour, bus, admin]:
        print(build().save(OUT))
