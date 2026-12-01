# DILIVERI — Trạng thái dự án (STATE)

## Hiện có (Bản chơi thử đầu tiên — Ca đi bộ)
- **Kiến trúc nền tảng**: Đầy đủ cấu trúc thư mục (`game`, `locomotion`, `cargo`, `world`, `character`, `fx`, `audio`, `ui`, `config`, `content`), chuỗi ngôn ngữ độc quyền tại `src/content/vi.ts` chép nguyên văn từ `docs/bible.md`, thông số cảm giác tập trung tại `src/config/tuning.ts`, lưu trạng thái có phiên bản (`diliveri_save_v1`) trong `localStorage`.
- **Khu phố chiều muộn (120 × 120 m)**: Hệ thống đường chính, ngõ hẻm tắt, vỉa hè bậc thấp, 28 ngôi nhà và cửa tiệm cách điệu (InstancedMesh), trạm Diliveri, tháp nước làm mốc định hướng, cây xanh, đèn đường, cột điện với dây võng, hàng rào/cổng khép kín rìa khu phố. Bầu trời hoàng hôn chuyển sắc khớp màu sương mù, một nguồn nắng đổ bóng bấm lưới texel tránh rung bóng.
- **Nhân vật & Khăn choàng**: Mô hình shipper sau giao diện `CharacterRig` (áo kem viền san hô, mũ phẳng, tóc trắng, mặt nạ hai mắt sáng nhẹ, ba lô chở thùng hàng bật tắt theo trạng thái), chu kỳ đi/chạy đồng bộ bước chân, nghiêng vào cua, nén khi tiếp đất, và dải khăn choàng vật lý Verlet phản ứng với gió, vận tốc và cảnh báo va đập.
- **Điều khiển & Camera**: `tier_0_foot` chạy theo bước vật lý cố định `1/60s` có nội suy khung hình, trèo vỉa hè mượt, trượt tường không giật, xoay hướng cung ngắn nhất. Camera góc nhìn thứ ba có độ trễ, kéo xoay bằng chuột/chạm, tự căn lại nhẹ sau lưng, tự thu gần khi gặp tường nhà, mở FOV theo tốc độ và rung chấn tắt dần (`trauma²`).
- **Vòng lặp giao hàng**: Màn hình mở đầu ("Vào ca") → Ứng dụng đơn hàng Diliveri trên điện thoại (3 đơn, ghi chú đời thường, "Nhận đơn") → Lấy hàng tại trạm → Đi theo bản đồ nhỏ và cột sáng định hướng tới 6 điểm giao → "Bàn giao" → Tổng kết ("Tiền công", "Thưởng giữ nguyên", "Độ nguyên vẹn", "Nhận chuyến tiếp").
- **Tiện ích**: Điều khiển cảm ứng ngang cho điện thoại (joystick trái + 3 nút phải), tạm dừng ("Nghỉ ca", bật/tắt âm thanh), âm thanh tổng hợp WebAudio tắt mặc định tới lần chạm đầu, bảng `?debug` tải lười hiển thị FPS, lệnh vẽ, tam giác và thanh trượt gắn trực tiếp vào `tuning.ts`.

## Bước tiếp theo
- Mở rộng bộ thuộc tính kiện hàng (`src/cargo/`) và đồ nghề ứng biến (`calming_spray`, `anchor_strap`, `shock_foam`, `heat_sink`).
- Bổ sung phương tiện tiếp theo (`tier_1_bike` — Xe đạp khung thép) và mở rộng quận lân cận.
- Nâng cấp mô hình nhân vật GLB thay thế `CourierRig` qua giao diện `CharacterRig`.

## Vấn đề đã biết
- Chưa có thuộc tính hàng dị (bản hiện tại chỉ chạy kiện hàng thường để khóa cảm giác đi bộ và vòng lặp lõi).
- Âm thanh đang tổng hợp bằng WebAudio cho tới khi bổ sung tệp âm thanh thu sẵn.
