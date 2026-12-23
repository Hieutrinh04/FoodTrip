# Thẻ tìm vé và tên dịch vụ — 13/12/2026

Hai thẻ máy bay/xe khách ở phần lịch trình dùng chung `TransportOption`: nền, viền, biểu tượng, tuyến đi, khung ngày, khung thông tin và hàng nút tìm chuyến/chuyến về. Khung thông tin co giãn để nút dưới cùng thẳng hàng trên laptop; điện thoại xếp dọc.

Các nhãn hiển thị đã đổi sang tên dịch vụ gọn và thuật ngữ mô phỏng/thử nghiệm phù hợp. Thông tin không xuất vé hãng và phân biệt chuyển tiền thật/thanh toán mô phỏng được giữ. `serviceDisplayName` chỉ định dạng chữ ở các vị trí trình bày tên dịch vụ cũ, không sửa dữ liệu lưu trữ, mã định danh hay chế độ thanh toán. Các enum, RPC, cờ cấu hình và đường dẫn tài nguyên giữ nguyên.

Kiểm chứng: 19 kiểm thử logic đạt (`backups/transport-presentation-unit.log`); 8 lượt UI bố cục/lịch trình/đơn chung đạt (`backups/transport-presentation-ui.log`), 4 lượt UI giữ chỗ/thanh toán/huỷ hoàn vé bay đạt (`backups/transport-copy-payment-ui.log`). UI dùng backend giả lập, kích thước 375 và 1280 px; không chuyển tiền thật. Build production đạt (`backups/transport-presentation-final-build.log`); lint chỉ còn cảnh báo cũ trong mã tạo slide. Ảnh giao diện: `test-results/transport-cards-375.png`, `test-results/transport-cards-1280.png`.
