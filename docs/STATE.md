# DILIVERI — Trạng thái dự án (STATE)

## Đang chuyển sang game chạy vô tận
Game thế giới mở cũ đã chuyển sang `legacy/` (chỉ để tham khảo, không build, không test; bản chạy được ở nhánh `legacy-openworld`). Màn hình hiện tại chỉ là chỗ giữ chỗ "Đang dựng lại…" cho tới P07.

## Đã có sau P06 (logic thuần, có test)
- `src/runner/config/tuning.ts`: mọi con số của spec, chia theo mục.
- `src/runner/core/`: `hash` · `grid` (lưới phố, đại lộ, ngõ cụt) · `turns` (bảng rẽ §5) · `router` (BFS, hướng đi tốt nhất) · `orders` (đơn Thường/Khó) · `economy` (tip, tiền thưởng, chuỗi) · `speed` · `spawner` (chướng ngại + vật phẩm) · `collision` · `save` (v1 + migrate).
- Giữ lại trong `src/`: `character/` (rig GLB + xe), `styles/`, `audio/sound.ts`, `content/vi.ts`, `runner/art/materials.ts`.
- Chưa làm: cảnh 3D, điều khiển, UI (P07–P09).
