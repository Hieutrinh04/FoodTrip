# Xem trước khi chia sẻ link (Open Graph) — thiết kế, chưa bật

## Vấn đề

FoodTrip là SPA (React + Vite). `index.html` có một bộ thẻ `og:` chung. `usePageMeta` (`src/hooks/usePageMeta.js`) đổi tiêu đề và thẻ meta **sau khi JavaScript chạy**.

Facebook, Zalo, Messenger và phần lớn bot xem trước link chỉ đọc HTML máy chủ trả về, không chạy JS. Vì vậy chia sẻ link quán, thành phố, sự kiện, tour hay lịch trình đều hiện cùng một xem trước chung.

## Cách làm đề xuất

Đặt một hàm nhỏ ở **tầng hosting của frontend**. Hàm này nhận yêu cầu tới một số đường dẫn, lấy `index.html` đã build, chèn thẻ meta riêng cho trang đó, rồi trả HTML về. Người dùng vẫn nhận đúng SPA như hiện nay; chỉ phần `<head>` khác.

| Đường dẫn | Nguồn dữ liệu (chỉ dữ liệu công khai) |
| --- | --- |
| `/thanh-pho/:cityId` | Danh sách thành phố trong bundle (`src/data/destinations.js`): tên, tagline, ảnh |
| `/place/:id` | Quán mẫu trong bundle; quán từ danh mục: RPC `place_catalog` |
| `/su-kien/:id` | `food_events` với `status = 'published'` (anon đọc được qua RLS) |
| `/tour/:id` | RPC `tour_detail(uuid)` (đã cấp quyền cho `anon`) |
| `/trip/:id` | RPC `shared_itinerary(uuid)`: chỉ lịch trình đang chia sẻ, không có `user_id` |

Các quy tắc khi làm:

- Chỉ dùng **anon key** (khoá công khai). Không dùng service role ở hàm này.
- Không có dữ liệu thì giữ meta mặc định; tuyệt đối không bịa mô tả.
- Escape mọi chuỗi trước khi chèn vào HTML.
- Đặt cache ngắn (vài phút) để không gọi Supabase mỗi lượt bot.
- Trang lịch trình riêng tư hoặc đã thu hồi phải trả meta mặc định, giống cách RPC đang fail closed.

Dữ liệu thành phố và quán mẫu nên được build ra một tệp JSON nhỏ (ví dụ `dist/og/catalog.json`), để hàm không phải tải cả bundle.

## Theo từng nhà cung cấp hosting (chủ dự án chọn)

| Hosting | Chỗ đặt hàm |
| --- | --- |
| Vercel | Edge Middleware hoặc Edge Function có rewrite cho các đường dẫn trên |
| Netlify | Edge Functions khai báo `path` cho các đường dẫn trên |
| Cloudflare Pages | Pages Functions (`functions/place/[id].js`…) dùng `HTMLRewriter` để thay `<head>` |
| Nginx tự quản | Chuyển các đường dẫn trên tới một service nhỏ (Node/Deno), còn lại trả file tĩnh |

**Supabase Edge Functions không phù hợp ở đây.** Theo tôi nhớ, trên tên miền mặc định `*.supabase.co`, Supabase trả HTML dưới dạng văn bản thường. Ngoài ra function đó cũng không nằm trên tên miền của website, nên link chia sẻ sẽ khác tên miền. Hãy kiểm tra lại tài liệu Supabase trước khi quyết định.

## Kiểm chứng khi làm

1. Unit test cho hàm dựng meta: escape, fallback khi không có dữ liệu, và lịch trình riêng tư không lộ.
2. `curl -A "facebookexternalhit/1.1" https://<domain>/thanh-pho/hanoi`, rồi kiểm tra `og:title`, `og:image`.
3. Dùng Sharing Debugger của Facebook và công cụ kiểm tra link của Zalo trên domain thật.

## Chưa làm vì

Chưa chốt hosting và domain (`docs/release-readiness.md`). Hàm phụ thuộc nền tảng, nên viết trước sẽ phải viết lại.
