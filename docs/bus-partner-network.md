# Mạng lưới nhà xe đối tác FoodTrip

FoodTrip cung cấp nền tảng tìm chuyến, chọn ghế và đặt vé cho nhiều nhà xe độc lập. Mỗi nhà xe giữ thương hiệu riêng, quản lý đội xe, tuyến, lịch chạy, nhân viên và đối soát trong phạm vi của mình. Các nhà xe giả lập FoodTrip vẫn có nhãn và cơ chế thanh toán giả lập riêng.

## Đường dẫn

| Khu vực | Đường dẫn |
| --- | --- |
| Giới thiệu hợp tác nhà xe | `/hop-tac/nha-xe` |
| Đăng ký hợp tác | `/partner/bus?view=application` |
| Khu vực nhà xe | `/partner/bus?operator=<id>` |
| Danh mục nhà xe | `/bus/operators` |
| Trang thương hiệu | `/bus/operators/<id>` |
| Tìm chuyến của một nhà xe | `/bus?from=...&to=...&date=...&operator=<id>` |

## Đăng ký và xét duyệt

Hồ sơ gồm thương hiệu, đơn vị kinh doanh, địa chỉ, giới thiệu, thông tin thuế/giấy phép nếu có, người liên hệ, email, điện thoại, số xe dự kiến và khu vực phục vụ. Bước cuối hiển thị thông tin để kiểm tra và yêu cầu xác nhận trước khi gửi.

`bus_submit_application` kiểm tra dữ liệu trên máy chủ, lưu vào `bus_operators` và `bus_partner_profiles`. Một tài khoản chỉ có một hồ sơ chờ duyệt; gửi lại trong trạng thái này cập nhật cùng hồ sơ. Hồ sơ bị từ chối có thể bổ sung và gửi lại với cùng mã nhà xe. Hồ sơ đã duyệt hoặc bị tạm khoá không thể dùng API đăng ký để thay đổi quyền/trạng thái.

Quản trị viên xem hồ sơ và lịch sử ở tab nhà xe của `/admin`. Việc duyệt, từ chối và tạm khoá được ghi vào `bus_application_events`; phản hồi cũ vẫn tồn tại sau khi nhà xe bổ sung hồ sơ. Duyệt hồ sơ cấp quyền chủ nhà xe. Chỉ khi nhà xe được duyệt, có xe, tuyến công khai và lịch chạy, khách mới có chuyến để đặt.

## Phân quyền và riêng tư

- Chủ nhà xe quản lý xe, sơ đồ ghế, tuyến, giá, lịch chạy, nhân viên, phương thức thanh toán và đối soát.
- Nhân viên được xem danh sách hành khách và cập nhật tình trạng lên xe của nhà xe mình; không được sửa giá, sơ đồ ghế hoặc đọc hồ sơ hợp tác riêng tư.
- Hồ sơ chờ duyệt không cấp quyền vận hành. Tạm khoá nhà xe ngừng quyền vận hành và ẩn trang công khai.
- Email hợp tác, người liên hệ, mã số thuế, giấy phép và lịch sử xét duyệt không xuất hiện trong API danh mục/trang công khai. Số điện thoại và địa chỉ văn phòng công khai được thông báo ở bước kiểm tra hồ sơ.
- Hai bảng hồ sơ/lịch sử bật RLS và không cho khách/người dùng truy cập trực tiếp; các RPC kiểm tra tài khoản, chủ hồ sơ hoặc quản trị viên.
- Vai trò nhà xe được tích hợp vào thẻ công việc và bộ chuyển khu vực làm việc, tách khỏi vai trò khách sạn/tour.

## Vận hành và kiểm chứng

Migration `20261211110000_bus_partner_network.sql` đã triển khai ngày 11/12/2026. Kiểm thử đăng ký, chống trùng hồ sơ, từ chối/gửi lại, lịch sử, cấp quyền chủ xe và bảo vệ hồ sơ công khai đã đạt trên database máy chủ qua `test/busPartnerRemoteRollback.sql`; toàn bộ dữ liệu thử được rollback.

61 kiểm thử nghiệp vụ liên quan, kiểm tra schema/phân quyền và điều hướng đã đạt. Các kiểm thử giao diện đặt vé và đối tác dùng backend mock cục bộ, không tạo giao dịch thật. Build production và lint các file thay đổi đã đạt. Bộ kiểm thử tổng thể có các kiểm thử SSR bị treo trong lần kiểm tra trước; không dùng kết quả từng nhóm để khẳng định toàn bộ bộ kiểm thử đã đạt.

Frontend mới có trong workspace; chưa push hoặc deploy frontend trong lần này. Không tạo hồ sơ giả mang thương hiệu nhà xe thật và không tự cấp quyền cho đơn vị bên ngoài.

```powershell
node --test test/fullSchemaPermissions.test.js test/accessPolicy.test.js test/workspaces.test.js test/busLayout.test.js test/gettingThere.test.js test/sepay.test.js
npx playwright test --config=e2e/playwright.ui.config.js busPartners.spec.js busBooking.spec.js
supabase db query --linked --file test/busPartnerRemoteRollback.sql
```
