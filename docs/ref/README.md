# DILIVERI — Bộ ảnh tham khảo UI, Nhân vật & Gameplay (`docs/ref/`)

Tất cả ảnh tuân theo định hướng thị giác xúc giác (tactile indie game UI): giấy kem ấm (`#F3E9D7`), mực đen than (`#231F1D`), cam đất (`#D96240`), xanh ngọc trầm (`#4A7C7E`), tuyệt đối không dùng emoji hay gradient trang trí kiểu web.

## 1. Nhân vật (Model Sheets)
- `char-female-sheet.png`, `char-female-face.png` — Người giao hàng Nữ & chế độ lượn cánh.
- `char-male-sheet.png`, `char-male-face.png` — Người giao hàng Nam & chế độ lượn cánh.

## 2. Giao diện Menu & Style Sheet
- `ui-main-menu.png` — Màn hình chính (Nữ).
- `ui-main-menu-male.png` — Màn hình chính (Nam; lưu ý khi code chỉ giữ 1 dòng `CÀI ĐẶT`).
- `ui-hud.png` — HUD tối giản trong lúc chơi.
- `ui-order-board.png` — Bảng đơn hàng 2x2 (Đơn thường + Đơn ghi chú riêng).
- `ui-packing.png` — Màn hình Xếp lên khoang & thanh cân bằng (thay chữ nhỏ bằng dữ liệu thật từ `vi.ts`).
- `ui-map-upgrade.png` — Bản đồ địa hình gấp giấy & thẻ kỹ thuật phương tiện.
- `ui-upgrade-workshop.png` — Sổ kỹ thuật Nâng cấp 7 bậc & Gia cố theo bậc.
- `ui-pause-settings.png` — Bảng kẹp Cài đặt & Tạm dừng.
- `ui-result-receipt.png` — Biên lai bàn giao & ghi chú phản hồi ngắn của khách.
- `ui-dev-mode-panel.png` — Bảng Chế độ Dev (`F9`) kiểu máy kiểm tra cầm tay (bỏ nút `GIÀY TL` trùng và chữ thừa góc trái khi code).
- `ui-icons-style-sheet.png` — Bộ ký hiệu chuẩn 6 thuộc tính kiện hàng, 4 đồ nghề ứng biến & khung nút/thanh trạng thái.

## 3. Gameplay & HUD theo 7 bậc phương tiện
- `gameplay-bike-market.png` — `tier_1_bike` (Xe đạp khung thép) tại Chợ Nhỏ Ven Sông.
- `gameplay-moto-pass.png` — `tier_2_moto` (Xe máy giao hàng) đổ cua Chân Đèo Đông.
- `gameplay-van-tunnel.png` — `tier_3_van` (Xe tải thùng kín) trong Hầm cao tốc (góc camera cao thoáng).
- `gameplay-van-incident.png` — Sự cố ven đường sau cửa thùng Xe tải (chốt sắt & khe sáng hổ phách).
- `gameplay-gravboots-rooftops.png` — `tier_4_gravboots` (Giày trọng lực — bản chuẩn không ván trượt) trên Tầng mái.
- `gameplay-mech-mountain.png` — `tier_5_mech` (Khung cơ khí & cánh phản lực) tại Đỉnh Trạm gió + thanh `NHIỆT BỘ ĐẨY`.
- `gameplay-bio-city-flight.png` — `tier_6_bio` (Thể sinh học & cánh thật) bay trên Khu phố chiều (bỏ 3 icon nhỏ hàng dưới góc phải khi code).
- `gameplay-bio-sky-islands.png` — Bãi thử bay Tầng mây với đảo đá sa thạch phân tầng tự nhiên.
