# DILIVERI — Trạng thái dự án (STATE)

## Hiện có (Nguyên mẫu bay `tier_6_bio` tại Bãi thử bay + Hệ thống kiện hàng & khu phố)
- **Nguyên mẫu bay `tier_6_bio` (`src/locomotion/flight.ts`, `src/world/FlightTestZone.tsx`, `src/world/flightZoneData.ts`)**:
  - Mở khóa thử nghiệm riêng từ bảng **`?debug` → `Bãi thử bay`** (có nút `Về khu phố` và `Bay lại`).
  - **Không gian thử bay**: quần đảo đá lơ lửng trên biển mây nắng chiều cao và sáng hơn khu phố, có 3 vòm đá tự nhiên, 6 cột khí ấm bốc lên (hạt bụi vàng xoắn + vòng khí mờ), 6 vòng bay trên cao, sàn gỗ xuất phát ở đảo thấp và bãi đáp + cửa bàn giao **Trạm gió đỉnh tháp** trên đảo cao.
  - **Biến hình khăn thành cánh (`src/character/CourierRig.ts`, `src/fx/ScarfRibbon.ts`)**: nhảy + giữ `Space` trên không sẽ bung đôi cánh lông phát sáng ấm từ vai trong ~0,4 giây theo lò xo có độ vọt nhẹ; tiếp đất tự khép mượt về khăn choàng, tách lớp chiều sâu + `polygonOffset` không nháy mặt, không cắt đột ngột.
  - **Mô hình bay hai nhịp (`src/locomotion/flight.ts`)**:
    - *Bay êm*: lượn hạ chậm, nghiêng cánh ôm cua nhạy tức thì, vào cột khí ấm tự nâng độ cao không cần bấm và hồi năng lượng khăn.
    - *Bay nhanh*: giữ `Shift` / `Bổ nhào` để khép cánh lao xuống tích tốc độ, nhả ra để bung cánh chuyển hóa động năng thành cú vọt tiến + vút lên; bay sát vách đá hoặc cắt qua biển mây cộng tốc độ lướt gió (`skim`).
    - *Đập cánh & Khăn đo năng lượng*: nhấn `Space` / `Đập cánh` để đẩy lên tốn năng lượng khăn; độ dài và độ sáng của dải khăn choàng hiển thị trực tiếp mức năng lượng (không cần thanh HUD).
    - *Hạ cánh & Đơn thử dễ vỡ*: mang kiện **Hộp mẫu thủy tinh tầng cao** (`fragile`) từ đảo thấp lên đảo cao; kéo cần về sau để hãm cánh tiếp đất êm giúp kiện nguyên vẹn, lao mạnh sẽ nứt hàng.
  - **Cảm giác bay & Điều khiển cảm ứng (`src/fx/CameraRig.tsx`, `src/fx/SpeedLines.ts`, `src/audio/sound.ts`, `src/ui/TouchControls.tsx`, `src/config/tuning.ts`)**:
    - Tiếng gió liên tục đổi tần số theo tốc độ/bổ nhào/cột khí ấm, cộng thêm âm bung cánh, đập cánh, khép cánh và chuông vòng bay; FOV nới theo tốc độ, vệt gió viền màn hình khi bay nhanh, camera lùi nhẹ nhìn đón hướng bay.
    - Điều khiển cảm ứng giữ gọn cần trái + 3 nút phải (`Bổ nhào`, `Đập cánh`, `Xử lý` / `Bàn giao`), vừa vặn ở màn ngang `800×360`. Toàn bộ thông số bay nằm trong `src/config/tuning.ts` và chỉnh trực tiếp trên bảng `?debug`.
- **Hệ thống kiện hàng dị, đồ nghề & Khu phố đi bộ**:
  - Đủ 6 thuộc tính kiện hàng (`weight_shift`, `fragile`, `keep_moving`, `restless`, `float_leak`, `temp_spike`), 4 đồ nghề 2×2 tại màn hình **Xếp lên khoang**, chuyến ghép 1–4 đơn, ánh sáng chiều muộn khóa thị giác và 3 mức đồ họa (`Thấp / Vừa / Cao`).

## Bước tiếp theo
- Xây dựng chuỗi phương tiện trung gian (`tier_1_bike` → `tier_2_moto` → `tier_3_van` → `tier_4_gravboots` → `tier_5_mech`) theo chung giao diện `LocomotionMode`.
- Mở rộng dần các quận lân cận và tuyến leo tầng mây để mở khóa tự nhiên `tier_6_bio` ở cuối tiến trình.
- Thay âm thanh tổng hợp WebAudio bằng tệp âm thanh thu sẵn khi chốt bộ tiếng.

## Vấn đề đã biết
- Âm thanh (kể cả tiếng gió và đập cánh) hiện vẫn tổng hợp bằng WebAudio chưa có tệp thu sẵn.
- Trên trình duyệt không có GPU phần cứng (software WebGL), hậu kỳ bloom tự tắt để giữ khung hình ổn định.
