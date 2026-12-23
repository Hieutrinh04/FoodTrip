<div align="center">

# 🍜 FoodTrip

**Nền tảng khám phá địa điểm và lên lịch trình du lịch ẩm thực Việt Nam**

*Đồ án tốt nghiệp*

![React](https://img.shields.io/badge/React_19-20232A?logo=react&logoColor=61DAFB)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS_4-06B6D4?logo=tailwindcss&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-3ECF8E?logo=supabase&logoColor=white)
![MapLibre](https://img.shields.io/badge/MapLibre_GL-396CB2?logo=maplibre&logoColor=white)

</div>

---

## 📖 Giới thiệu

**FoodTrip** giúp người dùng lên kế hoạch cho một chuyến đi xoay quanh ẩm thực. Người dùng chỉ cần chọn điểm đến, thời gian, ngân sách và sở thích, hoặc **gõ một câu mô tả** như *"3 ngày ở Hội An dưới 2 triệu, thích hải sản"*. Hệ thống sẽ tự dựng lịch trình theo từng ngày: sáng ăn gì, trưa tham quan đâu, tối đi dạo chỗ nào. Sau đó người dùng có thể đặt phòng khách sạn, tour, vé xe khách và vé máy bay (mô phỏng), tham quan công trình 3D và chia sẻ trải nghiệm với cộng đồng.

Dự án bao phủ trọn vòng đời sản phẩm: **phân tích yêu cầu → thiết kế → xây dựng → kiểm thử**. Hệ thống phục vụ 5 nhóm người dùng: du khách, đối tác khách sạn, đơn vị tổ chức tour, nhà xe và quản trị viên.

---

## ✨ Tính năng chính

| Nhóm | Tính năng |
|---|---|
| 🗺️ **Lập lịch trình** | Wizard 6 bước, hoặc mô tả chuyến đi bằng một câu để hệ thống điền nhanh thông tin. Hệ thống dựng lịch trình theo khung giờ và dùng giờ mở cửa khi có dữ liệu; người dùng cần xác nhận lại trước khi đi |
| 📊 **Chấm điểm địa điểm** | Mô hình **Weighted Sum**: `0.30×Sở thích + 0.25×Đánh giá + 0.20×Khoảng cách + 0.15×Ngân sách + 0.10×Độ phổ biến` |
| 🧭 **Tối ưu tuyến đường** | Tối ưu thứ tự điểm đến trong ngày, coi như bài toán **TSP có ràng buộc khung giờ** (TSP with Time Windows), dựa trên khoảng cách đường bộ thực tế |
| 🔎 **Khám phá** | Bản đồ quán ăn và địa điểm tại 12 thành phố, lọc theo loại món, giờ mở cửa, khoảng cách. Xem 360° Street View khi có cấu hình khóa Google Maps |
| 🏯 **Khám phá 3D** | Bản đồ Việt Nam 3D với 8 công trình (Chùa Một Cột, Ngọ Môn, Chùa Cầu, Chợ Bến Thành...). Đi dạo trong từng nơi, theo tour có thuyết minh, gặp người đang cùng tham quan |
| 🎡 **Ăn gì gần đây?** | Vòng quay chọn món, sau đó định vị và tìm quán gần nhất |
| 🎬 **Video review** | Tự tìm video YouTube Shorts / TikTok review cho từng quán |
| 🏨 **Đặt phòng & tour** | Giá Hotelbeds là tham khảo từ môi trường thử nghiệm, chưa phải giá đặt được. Đối tác quản lý tồn phòng; luồng VNPay / SePay hỗ trợ chế độ thử theo cấu hình |
| 🚌 **Vé xe khách** | Tìm chuyến một chiều / khứ hồi, chọn ghế trên sơ đồ, huỷ và hoàn vé. Các nhà xe Demo chỉ là mô phỏng, không có xe đón khách |
| ✈️ **Vé máy bay (mô phỏng)** | Tìm chuyến, chọn ghế, đặt và huỷ vé FoodTrip Air Demo. Không có chuyến bay thật và không xuất vé hãng |
| 🧾 **Đơn chuyến đi** | Gom phòng, tour, vé xe và vé máy bay vào một đơn, xem lại lịch trình rồi thanh toán chung bằng một mã QR. QR của dịch vụ Demo vẫn có thể thu tiền thật ở mức nhỏ, cần xem số tiền trước khi chuyển |
| 💬 **Trợ lý FoodTrip** | Hỏi đáp về lịch trình, quán ăn, chi phí và chính sách; lưu lịch sử trò chuyện |
| 🎉 **Sự kiện & ưu đãi** | Sự kiện ẩm thực và ưu đãi của đối tác |
| 🤝 **Đối tác** | Khách sạn, đơn vị tour và nhà xe tự đăng ký, đăng dịch vụ, quản lý đơn, nhân sự và đối soát |
| 👥 **Cộng đồng** | Đăng bài kèm ảnh và vị trí trên bản đồ, bình luận, chia sẻ quán từ link video |
| 📍 **Chuyến đi trực tiếp** | Chia sẻ lịch trình qua link, phòng realtime để cả nhóm cùng theo dõi hành trình |
| 🛡️ **Quản trị** | Quản lý người dùng, đối tác, đơn đặt chỗ, giao dịch, đối soát & hoàn tiền, sự kiện, ưu đãi, bài viết, bình luận, video review và liên hệ |
| 🌐 **Đa ngôn ngữ** | Tiếng Việt / English, giao diện sáng / tối |

---

## 🖼️ Giao diện

*Ảnh chụp giao diện tháng 12/2026. Các màn hình đối tác, quản trị và vé dùng dữ liệu mô phỏng.*

**Trang chủ**

![Trang chủ](docs/screenshots/home.png)

### Lập lịch trình

| Tạo lịch trình 6 bước | Lịch trình theo từng ngày |
|---|---|
| ![Tạo lịch trình 6 bước](docs/screenshots/planner.png) | ![Lịch trình theo từng ngày](docs/screenshots/itinerary.png) |

### Khám phá

| Quán ăn & bản đồ | Ăn gì gần đây? (vòng quay chọn món) |
|---|---|
| ![Quán ăn và bản đồ](docs/screenshots/explore.png) | ![Vòng quay chọn món](docs/screenshots/food-wheel.png) |

| Bản đồ công trình 3D | Tham quan Chùa Cầu Hội An 3D |
|---|---|
| ![Bản đồ công trình 3D](docs/screenshots/explore-3d-map.png) | ![Tham quan Chùa Cầu Hội An 3D](docs/screenshots/explore-3d-hoi-an.png) |

### Đặt vé (mô phỏng)

| Vé xe khách: chọn ghế | Vé máy bay |
|---|---|
| ![Chọn ghế xe khách](docs/screenshots/bus-seats.png) | ![Tìm chuyến bay](docs/screenshots/flights.png) |

### Chia sẻ & trợ lý

| Chia sẻ quán từ video | Trợ lý FoodTrip |
|---|---|
| ![Chia sẻ quán từ video](docs/screenshots/share-video.png) | ![Trợ lý FoodTrip](docs/screenshots/assistant.png) |

### Đối tác & quản trị

| Cổng nhà xe | Trang quản trị |
|---|---|
| ![Cổng nhà xe](docs/screenshots/partner-bus.png) | ![Trang quản trị](docs/screenshots/admin.png) |

---

## 🏗️ Kiến trúc

```
┌─────────────────────┐      ┌──────────────────────────────────────┐
│  React 19 + Vite    │      │  Supabase                            │
│  (SPA, 47 trang)    │◄────►│  • PostgreSQL + Row Level Security   │
│                     │      │  • Auth, Storage, Realtime           │
│  MapLibre · Three.js│      │  • 25 Edge Functions (Deno)          │
└─────────┬───────────┘      └───────────────┬──────────────────────┘
          │                                  │
          ▼                                  ▼
   Track-Asia (bản đồ,              Serper · YouTube Data · Gemini
   tìm kiếm, chỉ đường)             Hotelbeds · VNPay · SePay
```

- **Frontend:** React 19, React Router 7, Tailwind CSS 4, Framer Motion, MapLibre GL, Three.js + React Three Fiber (3D), Pannellum (ảnh 360°)
- **Backend:** Supabase gồm PostgreSQL với **109 migration**, RLS cho mọi bảng và **25 Edge Functions**
- **AI / NLP:**
  - Trợ lý dùng mô hình tự huấn luyện **PhoBERT intent + BIO slots** và bộ tìm FAQ (`ml/assistant`), chạy thành dịch vụ riêng; lần kiểm tra ngày 13/12/2026 dịch vụ có phản hồi. Khi mô hình lỗi, chậm hoặc không đủ tự tin, trợ lý quay về quy tắc, FAQ và dữ liệu ứng dụng.
  - **Gemini** (tuỳ chọn) giúp diễn đạt câu trả lời FAQ, đọc mô tả chuyến đi và hỗ trợ hướng dẫn viên 3D. DeepSeek và Claude có sẵn code tích hợp nhưng chưa cấu hình khóa.
  - Pipeline NER tên quán/địa danh trong phụ đề video là phần riêng (`ml/training`). Phần thử fine-tune sinh câu trả lời chưa được bật trên web.
- **Tích hợp:** Track-Asia, Serper (tìm địa điểm, ảnh, đánh giá), YouTube Data API, Gemini, Hotelbeds (môi trường thử), VNPay (sandbox), SePay

---

## 🗂️ Cấu trúc thư mục

```
src/
├── pages/            # 47 trang: Landing, Planner, Explore, BusSearch, Flights, TripCheckout, Admin...
├── components/       # UI theo module: map, explore3d, planner, booking, bus, checkout, tours, community...
├── lib/              # Nghiệp vụ: itineraryEngine, placeScore, routeOptimizer, pricing, bookings...
├── hooks/            # Custom hooks (live navigation, theme, place enrichment...)
├── auth/             # Đăng nhập, phân quyền truy cập
├── motion/           # Hiệu ứng chuyển động và tuỳ chọn giảm chuyển động
├── data/             # Dữ liệu mẫu 12 thành phố
└── i18n/             # Đa ngôn ngữ VI / EN
supabase/
├── migrations/       # 109 file migration (schema, RLS, booking, tour, bus, trip orders...)
└── functions/        # 25 Edge Functions (assistant, parse-trip-request, walk-guide, vnpay-*, sepay-*...)
ml/                   # Trợ lý PhoBERT intent + slots, FAQ và pipeline NER video riêng
scripts/              # Script dữ liệu, kiểm tra trước phát hành, đo hiệu năng 3D
test/                 # Kiểm thử đơn vị và cơ sở dữ liệu (node --test)
e2e/                  # Kiểm thử giao diện và đầu cuối (Playwright)
docs/                 # Tài liệu triển khai, kiểm tra và ảnh giao diện
```

---

## 🚀 Cài đặt và chạy

```bash
git clone https://github.com/Hieutrinh04/FoodTrip.git
cd FoodTrip
npm install
cp .env.example .env.local   # điền các API key cần thiết
npm run dev                  # http://localhost:5173
```

Thiếu API key thì ứng dụng vẫn chạy với dữ liệu mẫu, nhưng một số tính năng sẽ bị tắt (bản đồ, giá tham khảo nhà cung cấp, thanh toán). Hướng dẫn chi tiết cho từng key có trong [`.env.example`](.env.example).

| Lệnh | Mục đích |
|---|---|
| `npm run dev` | Chạy môi trường phát triển |
| `npm run build` | Build bản production |
| `npm test` | Chạy kiểm thử trong thư mục `test/` |
| `npm run test:e2e:ui` | Kiểm thử giao diện bằng Playwright |
| `npm run test:e2e` | Kiểm thử đầu cuối với Supabase local (cần Docker) |
| `npm run lint` | Kiểm tra mã nguồn |
| `npm run preflight` | Kiểm tra cấu hình và bản build trước khi phát hành |

---

## 👤 Tác giả

**Trịnh Minh Hiếu** · [GitHub](https://github.com/Hieutrinh04)
