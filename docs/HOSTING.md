# Đưa FoodTrip lên tên miền riêng (bản demo cho giảng viên)

Phạm vi: chỉ dùng để demo, ít người dùng. Dữ liệu demo giữ nguyên trên project `bnxqxraqmyemxfdunhar`. Thanh toán dùng SePay thật.

Repo đã có sẵn cấu hình cho cả hai nơi host:
- `public/_redirects`, `public/_headers`: Cloudflare Pages / Netlify.
- `vercel.json`: Vercel.

Mọi đường dẫn như `/plan` hay `/pay/...` đều trả về `index.html`, nên mở thẳng link hoặc F5 không bị 404.

## 1. Host frontend

**Cloudflare Pages:** vào Workers & Pages → Create → Pages → kết nối GitHub repo.
- Build command: `npm run build`. Output: `dist`.
- Biến môi trường (Production):
  - `VITE_SUPABASE_URL`
  - `VITE_SUPABASE_ANON_KEY`
  - các `VITE_*` khác đang có trong `.env.local`

  Chỉ đặt biến có tiền tố `VITE_`; các biến này vốn đã nằm công khai trong bundle. **Không** đưa key server (SePay, Gemini, service role) vào đây.

**Vercel:** Import repo; `vercel.json` đã khai sẵn lệnh build và thư mục output. Biến môi trường đặt giống như trên.

Sau đó gắn tên miền đã mua: Custom domains → làm theo hướng dẫn DNS.

## 2. Supabase Auth (Dashboard → Authentication → URL Configuration)
- **Site URL:** `https://<tên-miền>`
- **Redirect URLs:** thêm `https://<tên-miền>/reset-password`, `https://<tên-miền>/auth/confirm`, `https://<tên-miền>/auth/callback` và `https://<tên-miền>/account` (đổi email). Giữ `http://localhost:5173/**` nếu vẫn muốn chạy local.

## 3. Bật thanh toán thật (SePay)
1. Trên my.sepay.vn → Webhooks:
   - URL: `https://bnxqxraqmyemxfdunhar.supabase.co/functions/v1/sepay-webhook`
   - Kiểu xác thực: API Key, trùng với secret `SEPAY_WEBHOOK_KEY`.
2. **Đã tắt mock ngày 28/11/2026**: `sepay-create-payment` `{check:true}` trả `ready`. Lệnh đã dùng (vào SQL Editor của project):
   ```sql
   delete from private.settings where key = 'payment_mode' and value = 'sepay-mock';
   ```
   Muốn bật lại mock thì chạy `scripts/enable-sepay-mock.sql`.
3. Kiểm tra: trang đặt phòng phải hiện nút "Đặt phòng & chuyển khoản" (không còn chữ "thử"), và trang thanh toán phải hiện mã VietQR.
4. Tự đặt một phòng giá nhỏ, quét QR, chuyển tiền. Trang phải tự chuyển sang "Đã nhận thanh toán!" trong khoảng 1 phút. Nếu không:
   - xem Supabase → Edge Functions → `sepay-webhook` → Logs;
   - xem bảng `payment_transactions`, cột `outcome` (`wrong-account` nghĩa là số tài khoản hoặc VA không khớp `SEPAY_ACCOUNT_NUMBER`).

Lưu ý:
- Đơn đã thanh toán bằng mock (nhãn DEMO) không bao giờ được tính là tiền thật.
- Phòng chỉ được giữ 30 phút; chuyển tiền sau thời hạn đó thì phải hoàn tay.

## 4. Email (một tài khoản Resend dùng cho cả hai việc)

Nếu chưa cấu hình:
- **Email xác nhận đăng ký** đi qua SMTP mặc định của Supabase. SMTP này chỉ gửi tới thành viên trong tổ chức Supabase và chỉ được vài thư mỗi giờ, nên giảng viên đăng ký mới sẽ không nhận được thư.
- **Email thông báo** (đặt phòng, xác nhận, nhắc lịch) chỉ hiện ở chuông trong web.

1. Tạo tài khoản ở resend.com → **Domains** → Add domain bằng tên miền đã mua. Thêm các bản ghi DNS (SPF, DKIM) mà Resend đưa ra, rồi chờ trạng thái **Verified**.
2. **API Keys** → tạo một key quyền *Sending access*. Bạn tự giữ key, không dán vào chat.
3. Email xác nhận đăng ký: vào Supabase → Authentication → **SMTP Settings** → bật Custom SMTP.
   - Host: `smtp.resend.com`
   - Port: `465`
   - Username: `resend`
   - Password: API key vừa tạo
   - Sender: `thongbao@<tên-miền>`, tên người gửi `FoodTrip`

   Sau đó vào Authentication → Email Templates → **Confirm signup**:
   - dán nội dung `supabase/templates/confirmation.html`;
   - đặt tiêu đề `Xác nhận tài khoản FoodTrip / Confirm your FoodTrip account`.
4. Email thông báo: tự chạy trong terminal của bạn.
   ```powershell
   npx supabase secrets set RESEND_API_KEY="<key>" EMAIL_FROM="FoodTrip <thongbao@<tên-miền>>" --project-ref bnxqxraqmyemxfdunhar
   ```
   Function `send-notifications` đọc secret ngay ở lần chạy sau, không cần deploy lại. Cron `ft-send-emails` chạy mỗi phút.
5. Kiểm tra:
   - đăng ký bằng một email của bạn: thư xác nhận phải đến, và link mở `/auth/confirm`;
   - đặt một phòng: thư thông báo phải đến trong khoảng 1–2 phút.

Gói miễn phí của Resend cho 3.000 thư/tháng, đủ cho buổi demo.

## 5. Sau khi có tên miền
- Không cần điền `cover_url` / `photo_url`: khi chưa có ảnh bìa, thẻ tour (do server làm) và thẻ khách sạn (do frontend làm) tự lấy ảnh đầu tiên trong gallery.
- Migration `20261127090000` (avatar, xoá tài khoản), `20261128090000` (cron giữ Render thức) và function `delete-account` đã deploy ngày 28/11/2026.
- Ảnh Wikimedia hiện tên tác giả và giấy phép dưới mỗi ảnh. Trang `/ghi-cong-anh` liệt kê toàn bộ ảnh và có link ở chân trang.
- Thu hồi các key Gemini và Hugging Face đã từng lộ, tạo key mới, rồi chạy `npx supabase secrets set GEMINI_API_KEY="..."`.
