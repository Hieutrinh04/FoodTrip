# Đăng ký và email xác nhận FoodTrip

## Phần đã hoàn thiện trong code — 04/11/2026

- Đăng ký bằng Supabase Auth `signUp`: email/mật khẩu thật, tên hiển thị tuỳ chọn; không có tài khoản hardcode hoặc bypass xác nhận.
- Gửi `emailRedirectTo` bằng origin website hiện tại + `/auth/confirm`. Trang này dùng session do Supabase SDK xử lý từ liên kết xác nhận theo implicit flow của SPA; không verify token lần hai trong React Strict Mode.
- Gửi lại bằng `auth.resend({ type: 'signup', ... })`; thông báo cho người chưa xác nhận email, thời gian chờ 60 giây và xử lý giới hạn/lỗi dịch vụ. Không cần nhập mật khẩu để yêu cầu gửi lại ở trang link hết hạn.
- Bản nháp email được giữ khi lỗi; mật khẩu được xoá khỏi form sau khi yêu cầu đăng ký được chấp nhận. Không lưu mật khẩu hoặc email trong bộ nhớ quay lại trang.
- Lưu đường dẫn nội bộ cần quay lại trong localStorage tối đa 24 giờ, bỏ fragment và chặn URL ngoài origin. Xác nhận ở trình duyệt/thiết bị khác không có dữ liệu này sẽ tiếp tục vào `/account`.
- Trang link sai/hết hạn có lối đăng nhập/gửi lại; không hiển thị error_description từ URL. Sau khi SDK xử lý, URL callback được dọn query/fragment.
- Giữ nguyên đăng nhập email/password, đăng xuất và khôi phục mật khẩu qua `/reset-password`.
- Mọi nội dung giao diện mới có VI/EN. Mẫu email song ngữ đặt tại `supabase/templates/confirmation.html`, dùng `{{ .ConfirmationURL }}` do Supabase tạo; không tự ghép OTP, token hoặc mật khẩu vào email.

Thông báo “yêu cầu được tiếp nhận” phản ánh phản hồi API, **không chứng minh thư đã vào hộp thư**. Supabase có thể trả phản hồi không tiết lộ tài khoản đã tồn tại. Code frontend không thể tự bật xác nhận email ở máy chủ.

## Cấu hình cần thực hiện trên đúng project Supabase

Chưa thực hiện các thay đổi bên dưới: tab quản trị hiện yêu cầu đăng nhập, chưa có URL website đã chốt, SMTP hoặc email người nhận thử do chủ dự án cung cấp. Không đọc `.env.local`, không đổi secret, không chạy migration, không đăng ký tài khoản hay gửi email thật trong đợt kiểm tra này.

1. Deploy frontend có `/auth/confirm` và cấu hình SPA fallback về `index.html` cho cả đường dẫn này. Chốt origin HTTPS của website; localhost chỉ dùng phát triển trên máy có mở web.
2. Trong Authentication, bật Email provider và **Confirm email**. Giữ chính sách mật khẩu/rate limit phù hợp trên server. Không dùng auto-confirm/admin create-user để giả lập xác nhận email cho khách.
3. Trong URL Configuration, đặt Site URL là origin website thực tế, và thêm redirect URL chính xác:
   - `<origin>/auth/confirm`
   - `<origin>/reset-password`
   - Thêm origin phát triển/staging riêng nếu thực sự sử dụng. Không dùng allowlist `**` rộng cho production. Email đăng ký hiện không chứa query `next`, nên không cần wildcard cho đường dẫn callback.
4. Cấu hình **Custom SMTP** với dịch vụ gửi mail do chủ dự án chọn. Cần host, port, username, password/credential SMTP, địa chỉ và tên người gửi. Người vận hành nhập credential trực tiếp vào Supabase; không đặt trong `VITE_*`, repo hoặc chat. Xác minh địa chỉ/domain gửi và SPF/DKIM theo nhà cung cấp. Không tự mua gói hoặc chọn domain thay chủ dự án.
5. Trong email template Confirm signup, đặt subject `Xác nhận tài khoản FoodTrip / Confirm your FoodTrip account`, dùng nội dung `supabase/templates/confirmation.html`. Giữ liên kết `{{ .ConfirmationURL }}`. Không thay bằng Site URL đơn thuần vì sẽ bỏ bước xác nhận trên máy chủ. Kiểm tra cấu hình link tracking của nhà cung cấp nếu họ thay đổi URL.
6. Nếu project đã bật CAPTCHA, cần kiểm tra/tích hợp đúng giao diện trước khi mở đăng ký; không tắt bảo vệ để cho test qua. Cấu hình thực tế chưa được đọc ở đợt này.

SMTP mặc định của Supabase dành cho thử nghiệm và hạn chế người nhận ở thành viên tổ chức; để phục vụ người dùng bên ngoài cần Custom SMTP. Xem [hướng dẫn SMTP chính thức](https://supabase.com/docs/guides/auth/auth-smtp). Quy tắc redirect xem [Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls); API gửi lại xem [auth.resend](https://supabase.com/docs/reference/javascript/auth-resend).

## Kiểm chứng email thật sau khi có quyền quản trị

Chỉ dùng email nhận thử được chủ dự án cung cấp, không tự chọn địa chỉ hay gửi hàng loạt.

1. Từ trang cần đăng nhập, tạo tài khoản thử qua UI. Xác nhận app hiển thị yêu cầu kiểm tra hộp thư, vẫn chưa vào được trang cá nhân trước khi xác nhận.
2. Kiểm tra thư thật đến hộp thư (và thư rác), sender/subject/nội dung/link đúng domain. Người nhận tự mở email và liên kết; không đăng token vào log/chat.
3. Liên kết đi qua xác nhận của Supabase rồi về `/auth/confirm`, tạo session, hiển thị email đã xác nhận và có nút tiếp tục. Kiểm tra email_confirmed_at bằng công cụ quản trị nếu cần, không dùng thao tác xác nhận thủ công thay cho link.
4. Đăng xuất rồi đăng nhập lại bằng mật khẩu. Thử sai mật khẩu, email chưa xác nhận, gửi lại có cooldown và link đã dùng/hết hạn. Gửi lại không được tạo tài khoản hoặc session mới.
5. Kiểm tra quên mật khẩu và `/reset-password` bằng chính hộp thư thử. Kiểm tra cả trình duyệt khác: khi không có trang quay lại thì về `/account`.

## Kết quả đã chạy

| Kiểm tra | Kết quả | Giới hạn |
|---|---|---|
| `npm run lint` | Qua | Không có lỗi/cảnh báo mới |
| `npm test` | 277/277 qua | Unit/PGlite, không có máy chủ Auth thật |
| Build với config Vite hiện hành và `envDir:false` | Qua, 13,64 giây | Còn cảnh báo map chunk >500 kB; không nạp cấu hình production |
| Playwright `e2e/ui/authEmail.spec.js --workers=2` | 18/18 qua | Mock toàn bộ backend, không gửi thư thật |
| Đăng ký UI VI/EN sáng/tối ở 375/1280 | Qua | Kiểm tra payload, callback URL, tên, giữ email, xoá mật khẩu, chốt đăng nhập |
| Chưa xác nhận/gửi lại/lỗi SMTP | Qua | Fixture; kiểm tra cooldown và không báo thành công khi API từ chối |
| Liên kết implicit callback, làm sạch URL, tiếp tục trang cũ | Qua | Token/session fixture; không kiểm chứng hộp thư |
| Link hết hạn, thông tin kỹ thuật không lộ | Qua | Fixture |
| Bật SMTP/Confirm email/redirect trên hosted project | Chưa làm | Thiếu phiên đăng nhập và thông tin triển khai |
| Thư thật đến inbox, xác nhận và đăng nhập production | Chưa chạy | Chờ email nhận thử và cấu hình SMTP thực tế |

Các tệp chính: `src/lib/authEmail.js`, `src/auth/AuthContext.jsx`, `src/components/auth/AuthModal.jsx`, `src/pages/AuthConfirmation.jsx`, route trong `src/App.jsx`, `test/authEmail.test.js`, fixtures và `e2e/ui/authEmail.spec.js`.

Các thay đổi chia sẻ video/Cộng đồng có sẵn trong working tree được giữ nguyên. Chưa commit/push/deploy các thay đổi của lượt này.

## Đăng nhập Google / Facebook (26/11)

Code đã có: hộp đăng nhập/đăng ký hiện nút "Tiếp tục với Google" và "Tiếp tục với Facebook". Bấm nút, trình duyệt sang trang của Google/Facebook, quay về `/auth/callback`, rồi về đúng trang người dùng đang xem. Nhà cung cấp nào chưa bật trên Supabase thì nút báo rõ "chưa được bật" thay vì dẫn tới trang lỗi. Tài khoản mạng xã hội trùng email với tài khoản email đã có sẽ được Supabase gộp vào cùng một người dùng.

Hai nhà cung cấp phải được bật trên **project Supabase** (người có quyền quản trị project làm, không đưa secret vào repo). URL callback chung cho cả hai: `https://<project-ref>.supabase.co/auth/v1/callback`.

### Google

1. Google Cloud Console → APIs & Services → **OAuth consent screen**: loại External, tên ứng dụng FoodTrip, email hỗ trợ, phạm vi `email`, `profile`, `openid`.
2. **Credentials → Create credentials → OAuth client ID** → Web application.
   - Authorized JavaScript origins: địa chỉ site (ví dụ `https://<tên-miền>` và `http://localhost:5173`).
   - Authorized redirect URIs: `https://<project-ref>.supabase.co/auth/v1/callback`.
3. Supabase Dashboard → **Authentication → Sign In / Providers → Google**: bật, dán Client ID và Client Secret, lưu.

### Facebook

1. developers.facebook.com → **Create app** → loại Consumer (hoặc "Authenticate and request data from users with Facebook Login").
2. Thêm sản phẩm **Facebook Login** → Settings → **Valid OAuth Redirect URIs**: `https://<project-ref>.supabase.co/auth/v1/callback`.
3. App settings → Basic: lấy App ID và App Secret; điền Privacy Policy URL (ví dụ `https://<tên-miền>/privacy`) — bắt buộc để chuyển app sang chế độ Live. Ở chế độ Development, chỉ tài khoản được thêm vào app (Roles) đăng nhập được.
4. Supabase Dashboard → **Authentication → Sign In / Providers → Facebook**: bật, dán App ID và App Secret, lưu.

### Địa chỉ được phép quay về

Supabase Dashboard → **Authentication → URL Configuration**:
- Site URL: địa chỉ site chính.
- Redirect URLs: thêm `https://<tên-miền>/**` và `http://localhost:5173/**` (gồm `/auth/callback`, `/auth/confirm`, `/reset-password`).

### Kiểm tra

Mở site, bấm Đăng nhập → "Tiếp tục với Google": chọn tài khoản Google, quay về đúng trang trước đó và thấy ảnh/email trên thanh tài khoản. Huỷ ở trang Google thì `/auth/callback` báo "Bạn đã huỷ đăng nhập" và có nút thử lại. Làm tương tự với Facebook.

Supabase local: điền biến môi trường `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID`, `..._SECRET` (và Facebook) rồi đổi `enabled = true` trong `supabase/config.toml`; client OAuth phải có thêm redirect URI `http://127.0.0.1:54321/auth/v1/callback`.
