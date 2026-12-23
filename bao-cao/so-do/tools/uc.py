"""Use case diagrams (Hình 3.1 – 3.5): three actors. Coordinates are chosen by hand."""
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
    """Three actors: du khách, đối tác, quản trị viên. The traveller's use cases sit in two dashed
    groups (no login / login needed); the two use cases every actor shares sit in the right column
    between the partner and the admin use cases, reached by the traveller through the gap between
    its two groups, so no line crosses another actor's use cases."""
    from dio import GROUP
    free = ['Khám phá địa điểm, thành phố', 'Khám phá công trình 3D', 'Ăn gì gần đây? (vòng quay)',
            'Trò chuyện với trợ lý FoodTrip', 'Tra cứu tour, vé xe, vé máy bay', 'Xem sự kiện ẩm thực, ưu đãi']
    login = ['Lập lịch trình', 'Lưu, chia sẻ, xuất lịch trình', 'Chia sẻ quán từ video', 'Cộng đồng, đánh giá quán',
             'Đặt phòng khách sạn đối tác', 'Đặt tour', 'Đặt vé xe khách, vé máy bay', 'Thanh toán chuyển khoản QR',
             'Chuyến đi trực tiếp theo nhóm', 'Đăng ký làm đối tác']
    partner = ['Quản lý dịch vụ: phòng, tour, xe', 'Xử lý đơn đặt chỗ', 'Tạo ưu đãi, đề xuất sự kiện',
               'Xem doanh thu, đối soát', 'Quản lý nhân viên']
    adm = ['Duyệt đối tác, sự kiện', 'Kiểm duyệt nội dung, báo cáo vi phạm', 'Đối soát, hoàn tiền, giao dịch',
           'Quản lý người dùng, phân quyền']
    shared = ['Đăng ký, đăng nhập', 'Quản lý tài khoản cá nhân']
    step = 64
    ly = [130 + i * step for i in range(len(free))]
    g1 = (86, ly[-1] + 54 + 16 - 86)
    gap_top = g1[0] + g1[1]
    g2top = gap_top + 64
    ly += [g2top + 44 + i * step for i in range(len(login))]
    g2 = (g2top, ly[-1] + 54 + 16 - g2top)
    rstep = 76
    py = [100 + i * rstep for i in range(len(partner))]
    sy = [gap_top - 20, gap_top - 20 + rstep]
    ay = [sy[-1] + rstep + 40 + i * rstep for i in range(len(adm))]
    sys_h = max(g2[0] + g2[1], ay[-1] + 54 + 200) + 30
    d = Diagram('3.1-uc-tong-quat', 1560, sys_h + 70)
    d.vertex('Website hỗ trợ du lịch tự túc FoodTrip', 300, 30, 960, sys_h, SYSTEM)
    d.vertex('Không cần đăng nhập', 330, g1[0], 400, g1[1], GROUP)
    d.vertex('Cần đăng nhập', 330, g2[0], 400, g2[1], GROUP)
    L = [d.vertex(t, 360, yy, 340, 54, USECASE) for t, yy in zip(free + login, ly)]
    P = [d.vertex(t, 860, yy, 360, 54, USECASE) for t, yy in zip(partner, py)]
    S = [d.vertex(t, 860, yy, 360, 54, SHARED) for t, yy in zip(shared, sy)]
    A = [d.vertex(t, 860, yy, 360, 54, USECASE) for t, yy in zip(adm, ay)]
    legend(d, 820, ay[-1] + 90)
    mid = lambda ys: sum(ys) / len(ys) - 13
    du = d.vertex('Du khách', 110, mid(ly), 40, 80, ACTOR)
    dt = d.vertex('Đối tác', 1330, mid(py + sy), 40, 80, ACTOR)
    qt = d.vertex('Quản trị viên', 1330, mid(ay + sy[-1:]), 40, 80, ACTOR)
    for b in L:
        d.edge(du, b, style=ASSOC, exit=(1, 0.5), entry=(0, 0.5))
    for b in P + S:
        d.edge(dt, b, style=ASSOC, exit=(0, 0.5), entry=(1, 0.5))
    for b in A + S:
        d.edge(qt, b, style=ASSOC, exit=(0, 0.5), entry=(1, 0.5))
    lane = [gap_top + 22, gap_top + 42]
    for b, yy, ln in zip(S, sy, lane):
        d.edge(du, b, style=ASSOC, exit=(1, 0.5), entry=(0, 0.5), points=[(300, ln), (790, ln)])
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
    d, A = role('3.2-uc-du-khach-khong-dang-nhap', 'Phân hệ du khách: không cần đăng nhập', [('Du khách', 120, 450)], [
        ('Khám phá địa điểm trên bản đồ', [0], [('extend', 'Lọc theo loại món, giờ mở cửa'), ('extend', 'Xem chi tiết địa điểm, Street View')]),
        ('Khám phá công trình 3D', [0], [('extend', 'Tham quan cùng người đang trực tuyến')]),
        ('Ăn gì gần đây? (vòng quay)', [0], [('include', 'Tìm quán gần vị trí hiện tại')]),
        ('Trò chuyện với trợ lý FoodTrip', [0], [('extend', 'Gửi câu hỏi cho nhân viên hỗ trợ')]),
        ('Tra cứu tour, vé xe, vé máy bay', [0], []),
        ('Xem sự kiện ẩm thực, ưu đãi', [0], []),
        ('Xem lịch trình được chia sẻ', [0], []),
        ('Xem trước bảng tin cộng đồng', [0], []),
        ('*Đăng ký tài khoản', [0], [('include', 'Xác nhận email')]),
        ('*Đăng nhập', [0], [('extend', 'Khôi phục mật khẩu')]),
    ])
    return d


def member():
    d, A = role('3.3-uc-du-khach-can-dang-nhap', 'Phân hệ du khách: cần đăng nhập', [('Du khách', 120, 680)], [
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
        ('Đăng ký làm đối tác', [0], [('include', 'Chọn loại hình: lưu trú, tour, nhà xe')]),
        ('*Quản lý tài khoản cá nhân', [0], [('extend', 'Đổi ảnh đại diện'), ('extend', 'Xoá tài khoản')]),
    ])
    return d


def partner():
    d, A = role('3.4-uc-doi-tac', 'Phân hệ đối tác (lưu trú, tour, nhà xe)', [('Đối tác', 120, 560)], [
        ('Hoàn thiện hồ sơ đối tác', [0], [('include', 'Chấp nhận điều khoản hoa hồng'), ('include', 'Khai tài khoản nhận tiền')]),
        ('Quản lý dịch vụ', [0], [('extend', 'Quản lý phòng, tồn phòng, lịch giá'), ('extend', 'Quản lý tour, lịch khởi hành'), ('extend', 'Quản lý xe, sơ đồ ghế, tuyến, lịch chạy')]),
        ('Xử lý đơn đặt chỗ', [0], [('extend', 'Xác nhận, từ chối, hoàn tiền'), ('extend', 'Ghi nhận nhận phòng, khách lên xe')]),
        ('Quản lý nhân viên', [0], [('extend', 'Phân công hướng dẫn viên')]),
        ('Tạo ưu đãi, đề xuất sự kiện', [0], []),
        ('Phản hồi đánh giá', [0], []),
        ('Xem doanh thu, đối soát', [0], []),
    ])
    return d


def admin():
    d, A = role('3.5-uc-quan-tri-vien', 'Phân hệ quản trị', [('Quản trị viên', 120, 560)], [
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
    for build in [overview, guest, member, partner, admin]:
        print(build().save(OUT))
