"""Use case diagrams (Hình 3.1 – 3.6). Coordinates are chosen by hand."""
import sys
from dio import Diagram, ACTOR, USECASE, SYSTEM, ASSOC, GEN, DEP

OUT = sys.argv[1] if len(sys.argv) > 1 else '..'
INC, EXT = '«include»', '«extend»'


def overview():
    d = Diagram('3.1-uc-tong-quat', 1500, 1160)
    d.vertex('Website hỗ trợ du lịch tự túc FoodTrip', 330, 30, 840, 1090, SYSTEM)
    left = ['Khám phá địa điểm, thành phố', 'Ăn gì bây giờ? (vòng quay)', 'Trò chuyện với trợ lý FoodTrip',
            'Xem sự kiện ẩm thực, ưu đãi', 'Đăng ký, đăng nhập',
            'Lập lịch trình', 'Lưu, chia sẻ, xuất lịch trình', 'Chia sẻ quán từ video',
            'Cộng đồng, đánh giá quán', 'Đặt phòng và thanh toán', 'Đặt tour và thanh toán',
            'Chuyến đi trực tiếp theo nhóm', 'Quản lý tài khoản cá nhân']
    L = [d.vertex(t, 380, 80 + i * 78, 330, 56, USECASE) for i, t in enumerate(left)]
    right = ['Quản lý cơ sở, phòng, lịch giá', 'Xử lý đơn đặt phòng', 'Tạo ưu đãi, đề xuất sự kiện',
             'Quản lý tour, lịch khởi hành', 'Xác nhận giữ chỗ tour',
             'Duyệt đối tác, sự kiện', 'Kiểm duyệt nội dung, báo cáo vi phạm', 'Đối soát, hoàn tiền, giao dịch',
             'Quản lý người dùng, phân quyền']
    ry = [80, 158, 300, 442, 520, 680, 758, 836, 914]
    R = [d.vertex(t, 790, y, 330, 56, USECASE) for t, y in zip(right, ry)]

    guest = d.vertex('Khách vãng lai', 120, 200, 40, 80, ACTOR)
    member = d.vertex('Thành viên', 120, 690, 40, 80, ACTOR)
    lodging = d.vertex('Đối tác lưu trú', 1300, 130, 40, 80, ACTOR)
    tour = d.vertex('Đơn vị tour', 1300, 420, 40, 80, ACTOR)
    admin = d.vertex('Quản trị viên', 1300, 760, 40, 80, ACTOR)

    # Thành viên kế thừa mọi use case của khách vãng lai.
    d.edge(member, guest, style=GEN, exit=(0, 0.35), entry=(0, 0.5), points=[(70, 718), (70, 240)])
    for i in range(5):
        d.edge(guest, L[i], style=ASSOC, exit=(1, 0.5), entry=(0, 0.5))
    for i in range(5, 13):
        d.edge(member, L[i], style=ASSOC, exit=(1, 0.5), entry=(0, 0.5))
    for i in (0, 1, 2):
        d.edge(lodging, R[i], style=ASSOC, exit=(0, 0.5), entry=(1, 0.5))
    for i in (2, 3, 4):
        d.edge(tour, R[i], style=ASSOC, exit=(0, 0.5), entry=(1, 0.5))
    for i in (5, 6, 7, 8):
        d.edge(admin, R[i], style=ASSOC, exit=(0, 0.5), entry=(1, 0.5))
    return d


def role(name, title, actors, cases, height=None, gens=()):
    """One actor group on the left, its use cases in a column, and the use cases
    they include or are extended by in a second column.

    actors: [(label, x, y)], cases: [(label, [actor indexes], [(kind, label)])]
    """
    rows = sum(max(1, len(extra)) for _, _, extra in cases)
    h = height or 110 + rows * 74
    d = Diagram(name, 1400, h + 40)
    d.vertex(title, 300, 20, 1060, h, SYSTEM)
    A = [d.vertex(label, x, y, 40, 80, ACTOR) for label, x, y in actors]
    y = 80
    for label, who, extra in cases:
        span = max(1, len(extra))
        cy = y + (span - 1) * 74 / 2
        main = d.vertex(label, 350, cy, 340, 56, USECASE)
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
    return d, A


def guest():
    d, A = role('3.2-uc-khach-vang-lai', 'Phân hệ khách vãng lai', [('Khách vãng lai', 120, 460)], [
        ('Xem trang chủ, trang thành phố', [0], []),
        ('Khám phá địa điểm trên bản đồ', [0], [('extend', 'Lọc theo loại món, giờ mở cửa'), ('extend', 'Xem chi tiết địa điểm, Street View')]),
        ('Ăn gì bây giờ? (vòng quay)', [0], [('include', 'Tìm quán gần vị trí hiện tại')]),
        ('Trò chuyện với trợ lý FoodTrip', [0], [('extend', 'Gửi câu hỏi cho nhân viên hỗ trợ')]),
        ('Xem lịch trình được chia sẻ', [0], []),
        ('Xem tour, sự kiện ẩm thực, ưu đãi', [0], []),
        ('Xem trước bảng tin cộng đồng', [0], []),
        ('Đăng ký tài khoản', [0], [('include', 'Xác nhận email')]),
        ('Đăng nhập', [0], [('extend', 'Khôi phục mật khẩu')]),
    ])
    return d


def member():
    d, A = role('3.3-uc-thanh-vien', 'Phân hệ thành viên', [('Thành viên', 120, 780)], [
        ('Lập lịch trình', [0], [('include', 'Chấm điểm và tối ưu tuyến trong ngày'), ('extend', 'Điền tự động từ một câu mô tả')]),
        ('Lưu lịch trình', [0], [('extend', 'Chia sẻ lịch trình qua link'), ('extend', 'Xuất Excel, PDF')]),
        ('Chia sẻ quán từ video', [0], [('extend', 'Dựng lại lịch trình nhiều ngày')]),
        ('Đăng bài, bình luận cộng đồng', [0], [('extend', 'Báo cáo nội dung vi phạm')]),
        ('Đánh giá quán, lưu địa điểm', [0], []),
        ('Đặt phòng khách sạn đối tác', [0], [('include', 'Thanh toán chuyển khoản QR')]),
        ('Huỷ đặt phòng', [0], [('extend', 'Nhận hoàn tiền theo chính sách')]),
        ('Đặt tour', [0], [('extend', 'Thanh toán khi đơn vị xác nhận chỗ')]),
        ('Chuyến đi trực tiếp theo nhóm', [0], [('include', 'Chia sẻ vị trí thời gian thực')]),
        ('Trò chuyện với trợ lý FoodTrip', [0], [('extend', 'Mở lại lịch sử trò chuyện')]),
        ('Quản lý tài khoản cá nhân', [0], [('extend', 'Đổi ảnh đại diện'), ('extend', 'Xoá tài khoản')]),
    ])
    return d


def lodging():
    d, A = role('3.4-uc-doi-tac-luu-tru', 'Cổng đối tác lưu trú', [('Chủ cơ sở', 140, 253), ('Nhân viên', 140, 623)], [
        ('Đăng ký làm đối tác', [0], [('include', 'Chấp nhận điều khoản hoa hồng')]),
        ('Hoàn thiện hồ sơ cơ sở', [0], [('include', 'Khai tài khoản nhận tiền')]),
        ('Quản lý loại phòng, tồn phòng', [0], [('extend', 'Đặt giá, số phòng theo ngày')]),
        ('Quản lý nhân viên', [0], []),
        ('Xem doanh thu, đối soát', [0], []),
        ('Tạo ưu đãi, đề xuất sự kiện', [0], []),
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
        ('Xem đối soát đơn vị', [1], []),
        ('Xem danh sách đoàn được giao', [2], []),
    ], gens=[(0, 1)])
    return d


def admin():
    d, A = role('3.6-uc-quan-tri-vien', 'Phân hệ quản trị', [('Quản trị viên', 120, 560)], [
        ('Xem tổng quan, trạng thái hệ thống', [0], []),
        ('Duyệt hồ sơ đối tác, đơn vị tour', [0], [('include', 'Ghi nhật ký thao tác'), ('extend', 'Từ chối kèm lý do')]),
        ('Duyệt sự kiện ẩm thực, ưu đãi', [0], []),
        ('Kiểm duyệt nội dung', [0], [('extend', 'Xử lý báo cáo vi phạm')]),
        ('Quản lý đặt phòng, giao dịch', [0], [('extend', 'Khớp giao dịch thủ công')]),
        ('Đối soát hoa hồng, hoàn tiền', [0], []),
        ('Quản lý người dùng, quyền quản trị', [0], []),
        ('Xử lý liên hệ, hội thoại chuyển nhân viên', [0], []),
        ('Xem nhật ký thao tác', [0], []),
    ])
    return d


if __name__ == '__main__':
    for build in [overview, guest, member, lodging, tour, admin]:
        print(build().save(OUT))
