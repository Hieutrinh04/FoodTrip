"""Hình 2.1: kiến trúc tổng thể, three tiers stacked top to bottom, narrow
enough to stay legible at the width of a portrait page."""
import sys
from dio import Diagram, BOX, GROUP, DB, LINK, LINK2

OUT = sys.argv[1] if len(sys.argv) > 1 else '..'
SMALL = 'fontSize=16;'


def arch():
    d = Diagram('2.1-kien-truc', 1000, 1000)
    web = d.vertex('Tầng giao diện – trình duyệt của người dùng', 60, 20, 920, 170, GROUP)
    sb = d.vertex('Tầng máy chủ – Supabase', 60, 290, 920, 290, GROUP)
    ext = d.vertex('Dịch vụ bên ngoài', 60, 680, 920, 300, GROUP)

    maplib = d.vertex('<b>MapLibre GL</b><br>bản đồ, tuyến đường', 90, 70, 250, 100, BOX)
    d.vertex('<b>React 19 + Vite</b><br>React Router 7,<br>Tailwind CSS 4', 365, 65, 290, 110, BOX)
    d.vertex('<b>Khung chat trợ lý</b><br>trên mọi trang', 680, 70, 270, 100, BOX)

    d.vertex('<b>Supabase Auth</b><br>đăng nhập, JWT', 90, 340, 230, 90, BOX)
    d.vertex('<b>Realtime</b><br>vị trí nhóm', 90, 450, 110, 100, BOX + SMALL)
    d.vertex('<b>Storage</b><br>ảnh, avatar', 210, 450, 110, 100, BOX + SMALL)
    pg = d.vertex('<b>PostgreSQL</b><br>42 bảng, RLS, RPC<br>pg_cron: 9 tác vụ', 350, 340, 250, 200, DB)
    fn = d.vertex('<b>Edge Functions</b><br>23 hàm Deno: thanh toán, trợ lý, nhận diện quán, địa điểm', 680, 370, 270, 140, BOX)

    names = ['Track-Asia<br>(bản đồ)', 'Google Places,<br>Serper', 'YouTube,<br>TikTok', 'Gemini API', 'Mô hình trợ lý<br>(Render)',
             'SePay<br>(QR, webhook)', 'VNPay<br>(sandbox)', 'Hotelbeds<br>(sandbox)', 'Open-Meteo<br>(thời tiết)', 'Resend<br>(email)']
    xs = [90, 268, 446, 624, 802]
    boxes = [d.vertex(t, xs[i % 5], 730 + (i // 5) * 120, 158, 96, BOX + SMALL) for i, t in enumerate(names)]

    d.edge(web, sb, 'HTTPS kèm JWT người dùng', LINK, exit=(0.5, 1), entry=(0.5, 0))
    d.edge(fn, pg, 'service role,<br>pg_net', LINK2, exit=(0, 0.5), entry=(1, 0.5))
    d.edge(sb, ext, 'HTTPS, khoá bí mật ở máy chủ;<br>SePay gọi webhook', LINK2, exit=(0.79, 1), entry=(0.79, 0))
    d.edge(maplib, boxes[0], 'khoá giới hạn<br>tên miền', LINK, exit=(0, 0.5), entry=(0, 0.5), points=[(30, 120), (30, 778)])
    return d


if __name__ == '__main__':
    print(arch().save(OUT))
