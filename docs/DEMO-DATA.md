# Dữ liệu mẫu cho bản demo FoodTrip

Hai file seed tạo một cộng đồng đầy đủ cho 22 điểm đến:

| File | Nội dung |
|---|---|
| `e2e/demo-seed.sql` | Biển Xanh Homestay Mỹ Khê, đơn vị "Đà Nẵng Ăn Gì Tours", 6 tài khoản (chủ, nhân viên, chủ tour, hướng dẫn viên, khách, admin) |
| `e2e/demo-community-seed.sql` | 13 tour nhiều ngày kiểu công ty lữ hành (mỗi điểm đến ít nhất 1, ví dụ Hà Nội – Hạ Long, Miền Tây, Đà Lạt 3N2Đ; có hạng lưu trú, giá trẻ em, phụ thu phòng đơn, 14 chuyến hằng ngày), 36 cơ sở lưu trú (3/thành phố, mỗi cơ sở có chủ và nhân viên), 12 đơn vị tour, 24 hướng dẫn viên, 23 tour đã công bố với lịch khởi hành, 24 khách, 118 bài cộng đồng và bình luận. Sinh lại bằng `node scripts/generate-demo-community.mjs` |

Tất cả tên người, cơ sở, số điện thoại và số tài khoản ngân hàng đều là **bịa**. Email có đuôi `@demo.example.test` (tên miền không có thật).

## Chỉ dùng cho project demo

- Chỉ nạp vào **project Supabase riêng cho demo**, không bao giờ vào project có người dùng hoặc đối tác thật. Đối tác giả trên site thật có thể nhận tiền đặt phòng của khách thật.
- Dải thông báo "Bản demo — dữ liệu mẫu, thanh toán mô phỏng" mặc định tắt. Bật lại bằng `VITE_DEMO_MODE=true` khi build nếu đường link demo được chia sẻ ra ngoài hội đồng.
- Bật thanh toán mô phỏng trên project demo bằng `scripts/enable-sepay-mock.sql` (script tự dừng nếu đã có đơn thanh toán thật).

## Mật khẩu

File seed **không chứa mật khẩu**. Người nạp tự chọn một mật khẩu (ít nhất 10 ký tự) và đặt nó trong cùng phiên psql bằng `set demo.password = '...'`; mọi tài khoản mẫu dùng mật khẩu đó. Thiếu bước này, seed dừng ngay với thông báo lỗi và không ghi gì.

Chạy lại seed không đổi mật khẩu của tài khoản đã có (dòng đã tồn tại được bỏ qua).

## Nạp vào project online (một lệnh)

Cần: Docker đang chạy `npx supabase start` (script mượn `psql` trong container `supabase_db_Tripfood`; dữ liệu vẫn ghi vào project online).

1. Lấy chuỗi kết nối: Supabase Dashboard của project → **Connect** → **Session pooler** (cổng 5432) hoặc **Direct connection**, thay `[YOUR-PASSWORD]` bằng mật khẩu database. Không dùng Transaction pooler (cổng 6543): script sẽ từ chối.
2. Chạy từ thư mục dự án:

   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts/load-demo-data.ps1
   ```

   Script lần lượt:
   - hỏi chuỗi kết nối và mật khẩu cho các tài khoản demo (gõ không hiện ra, không lưu lại), hiện tên máy chủ đích và chỉ chạy khi bạn gõ `DEMO`;
   - liệt kê migration project còn thiếu (`supabase db push --dry-run`), hỏi `CO`, rồi áp chúng theo thứ tự;
   - bật thanh toán mô phỏng (tự dừng nếu project đã có đơn thanh toán thật);
   - nạp hai file seed và in tổng kết (tài khoản, cơ sở, tour, bài viết).

   Mỗi file seed chạy trong một transaction: bước nào lỗi thì bước đó không ghi gì. Chạy lại an toàn; project đã đủ migration thì thêm `-SkipMigrations`.
3. Dùng `npm run dev` (cổng 5173) hoặc bản deploy như bình thường: cả hai đọc project online, nên thấy đủ dữ liệu. Bản `tripfood-localdb` (cổng 5180) và Docker không còn cần cho việc xem.

### Lịch sử migration lệch

Nếu bước kiểm tra báo "Remote migration versions not found in local migrations directory", project có migration được áp bằng cách khác (ví dụ chạy tay trong SQL Editor). Đối chiếu từng phiên bản được liệt kê với thư mục `supabase/migrations`, rồi đánh dấu lại bằng `npx supabase migration repair --db-url "<chuỗi kết nối>" --status applied <phiên bản>` (đã áp, có file) hoặc `--status reverted <phiên bản>` (không có file tương ứng). Không chạy repair khi chưa chắc.

## Kịch bản demo trước hội đồng (khoảng 15 phút)

Mở sẵn 3 cửa sổ trình duyệt ẩn danh (mỗi cửa sổ một phiên đăng nhập) để chuyển vai không phải đăng xuất. Mật khẩu: mật khẩu demo bạn đã chọn.

| # | Vai trò, tài khoản | Trình diễn | Điểm cần nói |
|---|---|---|---|
| 1 | Khách (chưa đăng nhập) | Trang chủ → Tạo lịch trình Sa Pa 3 ngày, 2 người | Gợi ý quán ăn, tuyến đường, thời tiết; bước chọn khách sạn hiện 3 cơ sở "Đặt ngay trên FoodTrip"; bước tour hiện tour có lịch khớp ngày đi |
| 2 | Khách | Bấm khách sạn từ lịch trình | Trang đặt phòng mở sẵn đúng ngày và số khách của chuyến đi; khách sạn không phải đối tác chỉ là trang tham khảo, kèm gợi ý đối tác gần đó |
| 3 | `traveller-1@demo.example.test` | Đăng nhập ngay trên trang đặt phòng → chọn phòng → nhập SĐT sai rồi đúng → Đặt | Phòng, ngày đã chọn được giữ sau đăng nhập; kiểm tra số điện thoại; giữ phòng 30 phút |
| 4 | Khách | Trang thanh toán → "Đúng số tiền" (mô phỏng SePay) | VietQR + webhook SePay; giao dịch mô phỏng gắn nhãn DEMO; phiếu đặt phòng có mã đơn |
| 5 | `staff-sapa-1@demo.example.test` | Cổng đối tác → Đặt phòng → Xác nhận còn phòng | Nhân viên không thấy doanh thu, nhân sự (phân quyền theo vai trò); khách nhận thông báo ở chuông |
| 6 | `hotel-sapa-1@demo.example.test` | Tổng quan, Phòng & giá, Doanh thu & đối soát, Nhân sự | Chủ cơ sở quản lý giá theo ngày, thêm/gỡ nhân viên, xem đối soát |
| 7 | `traveller-2@demo.example.test` | Trang tour "Miền Tây 2 ngày 1 đêm" (Cần Thơ, mã MT-2N1D) → bảng giá theo hạng khách sạn → Chọn chuyến → 2 người lớn, 1 trẻ em, 1 em bé, khách sạn 4 sao, 1 phòng đơn | Giá trẻ em, em bé miễn phí, phụ thu phòng đơn tính ở máy chủ (5.350.000đ); tour thanh toán sau khi đơn vị xác nhận chỗ |
| 8 | `tour-cantho@demo.example.test` | Cổng tour → Đơn giữ chỗ (thấy thành phần đoàn, hạng khách sạn) → Xác nhận; Tour → "Giá & lưu trú" và "Mở lịch khởi hành hằng ngày" | Đơn vị tự đặt giá trẻ em, hạng lưu trú, mở chuyến hằng ngày một lần cho cả tháng |
| 9 | `guide-cantho-1@demo.example.test` hoặc `guide-cantho-2@…` | Lịch hướng dẫn của tôi + chuông thông báo | Hướng dẫn viên chỉ thấy đoàn được giao (tên khách, số người, điểm hẹn), không thấy SĐT khách hay doanh thu; được báo khi được phân công |
| 9b | Khách (chưa đăng nhập) | Khám phá → gõ "miền tây", "hạ long", "sapa", "2 ngày 1 đêm" | Ô tìm kiếm ra cả tour (có/không dấu, theo vùng, theo số ngày, theo mã tour) bên cạnh quán ăn |
| 10 | Bất kỳ | Cộng đồng: bảng tin, bình luận, báo cáo nội dung | 120 bài từ chủ cơ sở, hướng dẫn viên và khách ở 12 thành phố; tour mới công bố hiện xen giữa bài viết ("… vừa mở tour mới") kèm giá, chuyến gần nhất và nút giữ chỗ |
| 11 | `admin@demo.example.test` | Admin: duyệt đối tác, kiểm duyệt, đối soát | Quyền quản trị kiểm tra ở máy chủ (RLS), trang `/permissions` tóm tắt ma trận 7 vai trò |

Chuẩn bị trước buổi bảo vệ:

- Chạy lại `scripts/load-demo-data.ps1` sáng hôm đó: lịch khởi hành được tính từ ngày nạp, và mỗi lần nạp lại, các chuyến chưa có ai giữ chỗ được dời về 1–10 ngày tới. Chuyến đã có khách giữ nguyên ngày.
- Thử trọn kịch bản một lần trên đúng máy và mạng sẽ dùng.
- Nói rõ với hội đồng rằng đối tác và bài viết là dữ liệu mẫu, thanh toán là mô phỏng (dải thông báo trên trang đang tắt).

## Nạp vào Supabase local (Docker)

```powershell
docker cp e2e/demo-community-seed.sql supabase_db_Tripfood:/tmp/demo-community-seed.sql
```

```powershell
docker exec supabase_db_Tripfood psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c "set demo.password = 'MatKhauDemoCuaBan'" -f /tmp/demo-community-seed.sql
```

Chạy web với CSDL local: cấu hình `tripfood-localdb` trong `.claude/launch.json` (đọc `.env.localdb.local`, không commit).

## Tài khoản

| Vai trò | Email |
|---|---|
| Chủ cơ sở | `hotel-<city>-<1..3>@demo.example.test` |
| Nhân viên | `staff-<city>-<1..3>@demo.example.test` |
| Chủ đơn vị tour | `tour-<city>@demo.example.test` |
| Hướng dẫn viên | `guide-<city>-<1..2>@demo.example.test` |
| Khách | `traveller-<1..24>@demo.example.test` |
| Bộ Đà Nẵng đầu tiên | `hotel-owner`, `hotel-staff`, `tour-owner`, `guide`, `traveller`, `admin` `@demo.example.test` |

`<city>`: hanoi, hoian, danang, hcmc, dalat, hue, phuquoc, nhatrang, ninhbinh, cantho, sapa, phanthiet (3 cơ sở mỗi nơi), halong, haiphong, hagiang, quangbinh, quynhon, phuyen, buonmathuot, vungtau, chaudoc, condao (2 cơ sở mỗi nơi).

## Ảnh

Mười thành phố thêm ngày 26/11 (Hạ Long, Hải Phòng, Hà Giang, Quảng Bình, Quy Nhơn, Phú Yên, Buôn Ma Thuột, Vũng Tàu, Châu Đốc, Côn Đảo) chưa có ảnh thành phố: trang hiện hình minh hoạ theo chủ đề; địa điểm của chúng chưa có điểm đánh giá (để trống, không bịa). Sáu thành phố (Phú Quốc, Nha Trang, Ninh Bình, Cần Thơ, Sa Pa, Phan Thiết) chưa có ảnh địa điểm trong `public/media/places`; khách sạn và tour ở đó tạm dùng ảnh thành phố, `hero-travel.png` và hai ảnh món ăn của nơi khác. Thay bằng ảnh thật trước khi trình diễn.

## Gỡ dữ liệu mẫu

Mọi dòng mẫu có id bắt đầu bằng `d` theo mẫu `dX000000-0000-4000-8000-…` và mọi tài khoản mẫu có email `@demo.example.test`. Xoá các tài khoản đó trong Authentication sẽ không tự xoá cơ sở/tour (khoá ngoại không cascade hết); muốn làm sạch hoàn toàn, reset project demo.

## Sao lưu và khôi phục CSDL local

Toàn bộ dữ liệu trên máy (tài khoản, khách sạn, phòng, tour, đơn, bài viết, bình luận, thông báo, cấu hình) nằm trong Supabase chạy bằng Docker. Dữ liệu không mất khi tắt Docker, nhưng sẽ mất nếu chạy `npx supabase db reset` hoặc xoá ổ dữ liệu (volume) của Docker. Vì vậy nên sao lưu trước những việc đó.

Cần Docker Desktop đang chạy và đã `npx supabase start`.

- **Sao lưu** (tạo `backups\<ngày-giờ>\app.dump` và `accounts.dump`):

  ```powershell
  powershell -ExecutionPolicy Bypass -File scripts/backup-local-db.ps1
  ```

- **Khôi phục** bản mới nhất (hỏi xác nhận, gõ `KHOIPHUC`; thêm `-Backup backups\<thư mục>` để chọn bản khác):

  ```powershell
  powershell -ExecutionPolicy Bypass -File scripts/restore-local-db.ps1
  ```

Khôi phục thay toàn bộ dữ liệu hiện tại bằng bản sao lưu, trong một giao dịch: lỗi giữa chừng thì không có gì thay đổi. CSDL phải đã chạy đủ migration (`npx supabase migration up --local`). Phiên đăng nhập đang mở sẽ bị đăng xuất. Thư mục `backups/` không được commit vì chứa email và mật khẩu đã mã hoá của các tài khoản.
