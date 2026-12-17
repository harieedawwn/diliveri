# DILIVERI — Trạng thái dự án (STATE)

## Đang chuyển sang game chạy vô tận
Game thế giới mở cũ đã chuyển sang `legacy/` (chỉ để tham khảo, không build, không test; bản chạy được ở nhánh `legacy-openworld`). Màn hình hiện tại chỉ là chỗ giữ chỗ "Đang dựng lại…" cho tới P07.

## Đã có sau P06 (logic thuần, có test)
- `src/runner/config/tuning.ts`: mọi con số của spec, chia theo mục.
- `src/runner/core/`: `hash` · `grid` (lưới phố, đại lộ, ngõ cụt) · `turns` (bảng rẽ §5) · `router` (BFS, hướng đi tốt nhất) · `orders` (đơn Thường/Khó) · `economy` (tip, tiền thưởng, chuỗi) · `speed` · `spawner` (chướng ngại + vật phẩm) · `collision` · `save` (v1 + migrate).
- Giữ lại trong `src/`: `character/` (rig GLB + xe), `styles/`, `audio/sound.ts`, `content/vi.ts`, `runner/art/materials.ts`.
- Chưa làm: cảnh 3D, điều khiển, UI (P07–P09).

## Sau P09
- `runner/systems/`: `Game` (đơn, tip, chuỗi, tiếp tục, cửa hàng, lưu), `powerups`, `events`. `runner/ui/`: màn chính, HUD, cửa hàng, tạm dừng, tem. Test: `Game.test.ts`, `powerups.test.ts`. QA: `tools/p09-qa.mjs`.

## Sau P10 (kiểm tra)
- `npm run e2e` = build + bot không đầu (`tests/e2e/bot*.ts`, 40 lượt: 10 seed × Thường/Khó/6 đơn/crash ép) + Playwright (`runner.spec.ts` 9 ca, `perf.spec.ts` 180 giây mô phỏng). `npm test` thêm `RunSim.test.ts`.
- Đã sửa: guide/HUD nhắm vào *đường* của đơn (không phải nút đầu mút), quay đầu trong ngõ cụt, `localStorage` bị chặn, tab ẩn thì tạm dừng, chạm đôi lúc đang rẽ, chạm–vuốt–chạm, moto cách hàng sau 25 m.
- Hiệu năng (bot 180 giây): ~30 draw call, ~94k tam giác, heap 53 MB không tăng.
- Chưa thử trên máy thật: xem báo cáo P10.

