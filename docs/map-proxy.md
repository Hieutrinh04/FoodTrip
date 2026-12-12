# Proxy bản đồ nền Track-Asia — đánh giá, chưa đổi code

## Hiện trạng

- Trình duyệt tải style và tile trực tiếp từ Track-Asia:
  - style: `maps.track-asia.com/styles/v1/streets.json`;
  - tile: `tiles.track-asia.com/tiles/v1/{z}/{x}/{y}.pbf`.
- Khoá nằm trên URL (`?key=`), lấy từ `VITE_TRACK_ASIA_API_KEY` và key dự phòng `_BACKUP` (`src/lib/trackAsia.js`).
- Vì là biến `VITE_*`, khoá **luôn công khai** trong bundle. Lớp bảo vệ duy nhất là giới hạn domain hoặc quota đặt trong bảng điều khiển Track-Asia. Chưa kiểm tra khoá hiện tại đã được giới hạn domain hay chưa.
- cmap.vn làm khác: đi qua `/fe_api/vietmap/...` của chính họ, nên khoá không lộ ra trình duyệt.

## Các phương án

| Phương án | Giấu khoá | Chi phí, độ trễ | Ghi chú |
| --- | --- | --- | --- |
| A. Giữ như hiện tại, **giới hạn domain** cho khoá | Không | Không thêm | Việc tối thiểu, cần làm ngay khi có domain |
| B. Worker hoặc CDN của hosting (Cloudflare Worker, Vercel Edge) làm proxy, thêm khoá ở phía máy chủ, cache tile lâu | Có | Thêm một chặng; nếu có cache thì nhanh hơn ở lượt sau | Cần chính sách cache: tile vector ổn định, style đổi theo phiên bản |
| C. Supabase Edge Function làm proxy | Có | Mỗi tile là một lượt gọi function; một lần xem bản đồ tải 20–60 tile | Không khuyên dùng: tốn lượt gọi, không có CDN cache |

## Đề xuất

1. Làm **A** ngay khi chốt domain: giới hạn cả hai khoá theo domain production (và localhost cho môi trường phát triển nếu Track-Asia cho phép), theo dõi quota.
2. Chỉ làm **B** nếu thấy khoá bị dùng ngoài domain hoặc quota tăng bất thường.

Khi làm B:
- `mapRequestTransform` đổi host sang `/map-tiles/...` của chính site;
- Worker thêm khoá và đặt `Cache-Control` dài cho `.pbf`;
- `loadMapStyle` viết lại URL nguồn tile, sprite và glyph.

Không đổi giao diện hay test hiện có.

## Cần chủ dự án

- Gói, quota và điều khoản cache tile của Track-Asia: tôi không biết, cần đọc hợp đồng hoặc bảng giá thật.
- Chọn hosting (quyết định B làm ở đâu).
