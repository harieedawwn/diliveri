# DILIVERI — Trạng thái dự án (STATE)

## Giao diện (P03)
- Toàn bộ UI theo phong cách đồ nghề giao hàng: giấy kraft, vé xé lỗ, tem cao su, hóa đơn răng cưa, bảng kim loại, phím keycap, minimap la bàn giấy. Token khóa trong `src/styles/tokens.css` + lớp `dl-*` (`src/styles/components.css`), mô tả ở `docs/DESIGN.md`. Font: Barlow Condensed (tiêu đề), Be Vietnam Pro (thân), JetBrains Mono (số tiền, vé) — đều có subset tiếng Việt. Ảnh: `docs/preview/ui-*.png`.

## Hiện có (Chế độ Dev · `tier_5_mech` Khung cơ khí & Trạm gió · `tier_4_gravboots` · `tier_3_van` · Tiến trình · Phương tiện 1 · Nguyên mẫu bay)
- **Chế độ Dev / Sandbox (`src/game/devMode.ts`, `src/ui/DevModePanel.tsx`, `src/game/store.ts`, `src/game/GameScene.tsx`, `src/ui/MapModal.tsx`, `src/ui/PauseModal.tsx`)**:
  - Bật/tắt bất kỳ lúc nào qua phím `F9` (hoặc phím `` ` ``), nút trong **Cài đặt** (`PauseModal`), hoặc tham số URL `?dev=1`. Mặc định tắt hoàn toàn khi chơi thường.
  - **Bảo vệ bản lưu thật**: tự chụp trạng thái tiến trình hiện tại (`tiền`, `uy tín`, `bậc mở khóa`, `nâng cấp`, `đơn hoàn tất`, `bậc đang mặc`) khi bật, ngừng ghi đè `localStorage` trong lúc bật, và khôi phục nguyên vẹn khi tắt.
  - **Mở khóa toàn bộ tức thì**: mở sẵn đủ **7 bậc** (`tier_0_foot` → `tier_6_bio`), đủ **13 nâng cấp** (8 ô khoang tối đa), `99.999.000đ`, `9.999 Uy tín`, toàn bộ 8 phân vùng bản đồ và bảng đơn đầy đủ (gồm đơn đặc biệt và đơn nặng của khung cơ khí).
  - **Bảng điều khiển thu gọn (`DevModePanel`)**: chuyển nhanh 1 chạm sang bất kỳ phương tiện/cơ thể nào ngay tại chỗ (gồm cả bay `tier_6_bio` ngay trong thành phố chính), 4 quyền năng (`Hàng bất tử`, `Vô hạn NL & nhiệt`, `Tốc độ x2`, `Bay tự do` xuyên tường `WASD + Space + Shift + C`), 8 điểm dịch chuyển nhanh + `Bãi thử bay` + `Tới điểm giao`, chạm trực tiếp vào phân vùng/điểm đến trên **Bản đồ khu vực** để dịch chuyển, cùng tác vụ tức thì (`Giao ngay chuyến`, `+10tr · +500 UT`, `Đổi bảng đơn`, `Gây sự cố tải`).
- **Khung cơ khí và cánh phản lực (`tier_5_mech` — `src/locomotion/mech.ts`, `src/fx/MechJetFX.ts`, `src/character/MechExoFrame.ts`, `src/audio/sound.ts`)**:
  - Triết lý bay máy móc nặng đối lập rõ với bay sinh học: lực đẩy phản lực bứt tốc mạnh theo đường thẳng, đổi hướng có độ trễ quán tính rõ rệt, kiện nặng/bất ổn hầu như không làm lệch khung, bước chân nặng trên mặt đất và tiếng thủy lực mạnh khi tiếp đất.
  - **Nhiệt bộ đẩy & Quá nhiệt (`Quá nhiệt bộ đẩy`)**: mỗi nhịp đẩy tích nhiệt, thể hiện trực tiếp qua sắc nóng lan dần dọc khăn choàng và độ rực ở cặp vòi phản lực; quá nhiệt buộc hạ lực sang lướt làm nguội kèm hơi xả.
  - **Dãy núi cao & Trạm gió (`mountain_peaks` — `src/world/mountainZoneData.ts`, `src/world/MountainWindZone.tsx`)**: vách núi đá tầng bậc, khe **Gió ngang mạnh** có hạt bụi gió bay ngang và **Trạm gió đỉnh tháp** (`+44 m`), cùng 3 điểm giao mới (`Trạm tiếp sóng sườn đá`, `Hầm neo cáp vách Bắc`, `Trạm gió đỉnh tháp`) và đơn đặc biệt #5 (**Kiện sống chưa phân loại** nguyên văn `docs/bible.md`) + các đơn nặng chỉ khung cơ khí mới chở được.
- **Giày trọng lực (`tier_4_gravboots`) & Tầng mái & Cầu vượt (`elevated_rooftops`)**:
  - Trượt nổi không trọng lực tích đà dần, đạp nhịp lấy đà, phanh ngang văng tia lửa, trượt ray (`SKATE_RAILS`), chạy tường cong (`CURVED_SKATE_WALLS`), dốc phóng 14m lên khu tầng mái (`+17,5m`) và Đơn đặc biệt #4 (**Khối kính không trọng lượng**).
- **Xe tải thùng kín (`tier_3_van`), Sự cố ven đường & Tuyến Đèo Đông / Cao tốc / Khu công nghiệp**:
  - Lái 4 bánh arcade có độ nghiêng thân xe, nhún giảm xóc, tự lật lại sau `3,0s`, khoang hàng 8 ô (`4×2`) + chốt sắt, 3 sự cố ven đường trực quan sau cửa thùng (`creature_stall`, `pressure_pull`, `float_rollback`) và 4 điểm giao tuyến xa.
- **Đợt tinh chỉnh cảm giác & hình ảnh (Polish Pass)**:
  - Loại bỏ lỗi bung cánh lông vũ `tier_6_bio` ngoài ý muốn khi nhảy đi bộ thường (`CourierRig.ts`).
  - Neo bóng tiếp đất (`contactShadow`) bám đúng cao độ mặt đường `groundY` và mờ/thu nhỏ mượt theo độ cao khi nhảy; bổ sung vùng đẩy tránh xuyên ba lô + gió đứng yên tự nhiên + bỏ ghi đệm màu GPU thừa cho khăn choàng (`ScarfRibbon.ts`, `GameScene.tsx`).
  - Chuyển khóa texel bóng mặt trời sang không gian ánh sáng (hết rung răng cưa bóng khi chạy chéo), cân chỉnh tương phản nắng chiều ấm / bầu trời xanh nhạt và làm mượt vòng quay camera từ màn hình tiêu đề vào ca (`SkyAndLights.tsx`, `tuning.ts`, `CameraRig.tsx`).
  - Chuyển cần chạm ảo sang cập nhật DOM ref trực tiếp (0 re-render React khi kéo), ẩn dòng gợi ý phím WASD/chuột trên màn hình điện thoại ngang và thu gọn thanh HUD trên cùng (`TouchControls.tsx`, `StartScreen.tsx`, `HUD.tsx`).
  - Chuyển di chuyển đi bộ sang gia tốc/hãm mũ có quán tính đổi hướng, nâng cấp nhún nhảy/tiếp đất sang lò xo bậc 2 có hồi bước nghỉ, và tách cao độ `4 mm` các đoạn đường giao nhau chống Z-fighting (`foot.ts`, `CourierRig.ts`, `Neighbourhood.tsx`).
- **Nâng cấp đồ họa toàn bản đồ liên khu vực (`WorldBackdrop.tsx`, `materials.ts`, `WorldZoneManager.tsx`, `SkyAndLights.tsx`, `RiversideDistrict.tsx`, `VanZones.tsx`, `ElevatedSkateZone.tsx`, `MountainWindZone.tsx`, `CameraRig.tsx`)**:
  - **Phông nền thung lũng, Sông Chiều & đường chân trời liên tục (`WorldBackdrop.tsx`)**: nền thung lũng ấm áp, dòng **Sông Chiều** phản nắng liên tục chạy suốt từ Quận Ven Sông qua gầm cầu cạn tới Khu công nghiệp, và vành đai núi hoàng hôn bao quanh để lên tầng mái/núi cao không còn thấy mép cắt bản đồ; tầm nhìn `camera.far`, sương mù, bầu trời và vùng bóng mặt trời tự mở rộng mượt theo độ cao (`SkyAndLights.tsx`, `CameraRig.tsx`).
  - **Thư viện vân bề mặt cách điệu dùng chung (`materials.ts`)**: bổ sung vân đất mịn (`terrainVertex`), bê tông khuôn tấm (`concrete`), đá tầng sa thạch (`rockStrata`), và tôn sóng (`corrugatedMetal`) đồng bộ bảng màu chiều muộn.
  - **Quận Ven Sông (`RiversideDistrict.tsx`)**: nâng cấp nhà phố đủ chân móng, cửa chính, cửa sổ chớp gỗ, mái ngói chóp, mái hiên sọc, bồn nước và bóng tiếp đất; dựng đủ 4 trụ gỗ đỡ mái cho mọi sạp **Chợ Nhỏ** kèm dây đèn lồng ấm treo ngang phố; nâng tán cây 3 tầng, ghế đá ven bờ và thuyền gỗ neo cạnh **Bến đò cuối phố**; gỡ bỏ tường cũ chắn đầu Đèo Đông và dịch chuyển cây vướng dốc phóng Bắc (`districtData.ts`).
  - **Đèo Đông, Đường cao tốc, Hầm tối & Khu công nghiệp (`VanZones.tsx`)**: thay vách hộp vuông bằng khối vách đá sa thạch tầng có thông núi, nền kè dốc liền mạch ôm theo mặt đường đèo, cầu cạn bê tông có mũ trụ loe, gân vòm + đinh phản quang ấm dẫn vào **Cửa sáng cuối hầm tối**, **Trạm gác Đèo Đông** có mái vươn & barie, container tôn sóng dập gân, cầu ống nối đôi xi-lô và bến cảng có cọc neo/pallet; giữ nguyên **Kho không biển hiệu** kín hoàn toàn không cửa sổ, không bảng hiệu.
  - **Tầng mái & Cầu vượt (`ElevatedSkateZone.tsx`)**: bọc bê tông có vân cho toàn bộ sàn/dốc/tường cong trượt, nâng cấp khối nhà đỡ thành cao ốc có phào tầng và lưới cửa sổ nắng chiều, mái phố tầng thấp nối xuống thành phố, **Vườn kính sân thượng** mái chóp có cây xanh & đèn ấm bên trong, và **Trạm gió đỉnh tháp** giằng thép chéo.
  - **Dãy núi cao & Trạm gió (`MountainWindZone.tsx`)**: thay các tầng khối vuông xếp chồng bằng địa hình đỉnh núi đá tầng vát loe chạm đáy thung lũng, bổ sung thông núi nghiêng gió, dây cáp treo thép, ống đo gió phất phơ, cánh tuabin khí động học vát nhọn, vạch vòng đáp trực thăng và tầng mây thung lũng trôi chậm bên dưới.
  - **Chuyển góc nhìn khi dịch chuyển (`CameraRig.tsx`)**: tự khóa góc nhìn ngay khi dịch chuyển xa (`> 40m`) để không bay xuyên vách đá hay nhà.
- **Hệ thống hiện hữu giữ nguyên**:
  - Tiến trình Uy tín, 7 bậc trong **Nâng cấp**, đồ nghề, 6 thuộc tính kiện hàng, `tier_0_foot` / `tier_1_bike` / `tier_2_moto`, Quận Ven Sông (Mương Đông 6,2m), Bãi thử bay `tier_6_bio` (`?debug` hoặc Chế độ Dev), bản đồ nhỏ + **Bản đồ khu vực** (`MapModal`), lưu `SaveDataV2` và 3 mức đồ họa.
  - Kiểm thử đơn vị: **69/69** bài test đạt, không còn test bị skip (`devMode`, `mech`, `gravboots`, `van`, `twoWheeler`, `flight`, `cargo`, `progression`, `rules`, `collision`, `physicsFeel`, `animController`).
  - Hiệu năng & ổn định: `43–94` lệnh vẽ qua các khu vực (Quận Ven Sông `81`, Đèo Đông `43`, Khu công nghiệp `62`, Tầng mái `78`, Dãy núi cao `94` — toàn bộ dưới ngưỡng `150` trên điện thoại) và `0` lỗi console qua kiểm thử trình duyệt thực.

## Pipeline nhân vật 3D (P02 — xong)
- `tools/blender/build_courier.py --variant female|male` (bpy headless) dựng từ code → `public/assets/characters/courier_{female,male}.glb` (< 2 MB, meshopt + WebP, 1 atlas 2048) + `clips.json` (10 clip, stride cho khóa chân).
- Mesh `Courier` + mesh cánh riêng `Wings` (ẩn, bật khi lướt). Spec: `docs/spec/character.md`; preview: `docs/preview/char-*.png`.

## Nhân vật GLB trong game (P04 — xong)
- Game dùng GLB mới qua `src/character/models.ts` (thêm bộ đồ = 1 file GLB + 1 dòng) và `GltfCourierRig`; chọn **NỮ / NAM** ở màn hình đầu đổi mô hình ngay, rig cũ được dispose. `CourierRig` cũ đã xoá.
- Blend tốc độ idle → đi → chạy chậm → chạy nhanh khóa chân theo stride trong `clips.json`; nhảy/trên không/tiếp đất, tay bê kiện, lướt bung cánh (khăn thu vào cổ và biến mất khi cánh mở).
- Cảm giác chạy chỉnh lại: đi 1,6 · chạy chậm 3,2 · chạy 5,0 m/s, ~0,35s tới tốc độ tối đa, quay có giới hạn, nghiêng khi rẽ, ngả khi tăng tốc, nhún tiếp đất theo tốc độ rơi.
- Mắt nhân vật không phát sáng, tay không còn chìm vào áo; nhân vật dựng lại trong Blender cho sát `docs/ref/char-*-sheet.png`.

## Bảng cân bằng Tiến trình & Kinh tế (`src/config/progression.ts`)

### Quy tắc cộng Uy tín
| Hành động | Uy tín nhận |
| --- | --- |
| Mỗi kiện giao đạt độ nguyên vẹn `>= 60%` | `+8` |
| Mỗi kiện giao bị nứt `< 60%` | `+3` |
| Thưởng giữ nguyên (`>= 90%`) | `+6` |
| Giao đúng giờ (đơn có giới hạn thời gian) | `+5` |
| Ghép đơn (mỗi điểm giao thêm từ kiện thứ 2) | `+3` |
| Hoàn tất đơn đặc biệt mốc giai đoạn | `+18` |

### Hạng Uy tín
| Hạng | Mốc Uy tín | Nội dung mở khóa |
| --- | --- | --- |
| Hạng 1 · Khu phố | `0` | Đơn thường ngày quanh Khu phố cũ |
| Hạng 2 · Tuyến quận | `45` | Kiện hàng bắt đầu kỳ lạ (`Hay quậy`, `Tỏa nhiệt`, `Rò lực nổi`), Đơn đặc biệt #1 **Kiện gỗ mã 04**, mở mua **Xe đạp khung thép** |
| Hạng 3 · Chạy chiều muộn | `150` | Đơn siêu thực bình thản, Đơn đặc biệt #2 **Bình giữ lạnh công nghiệp**, mở mua **Xe máy giao hàng** |
| Hạng 4 · Ngoài bản đồ | `280` | Mở tuyến **Xe tải thùng kín**, Đèo Đông, Đường cao tốc & Hầm tối, Khu công nghiệp |
| Hạng 5 · Tầng cao | `520` | Mở **Giày trọng lực**, khu vực **Tầng mái & Cầu vượt** và Đơn đặc biệt #4 **Khối kính không trọng lượng** |
| Hạng 6 · Đỉnh gió | `850` | Mở **Khung cơ khí và cánh phản lực**, khu vực **Dãy núi cao & Trạm gió**, các đơn nặng và Đơn đặc biệt #5 **Kiện sống chưa phân loại** |

### Bậc Phương tiện & Cơ thể (đúng thứ tự `docs/bible.md`)
| Bậc | Tên | Giá | Uy tín tối thiểu | Vùng mở thêm | Trạng thái |
| --- | --- | --- | --- | --- | --- |
| `tier_0_foot` | Đi bộ | `0đ` | `0` | Khu phố cũ | Hoạt động đầy đủ |
| `tier_1_bike` | Xe đạp khung thép | `260.000đ` | `45` | Quận Ven Sông (nhảy Mương Đông) | Hoạt động đầy đủ |
| `tier_2_moto` | Xe máy giao hàng | `620.000đ` | `150` | Chân đèo Đông | Hoạt động đầy đủ |
| `tier_3_van` | Xe tải thùng kín | `1.650.000đ` | `280` | Đèo Đông · Đường cao tốc · Khu công nghiệp | Hoạt động đầy đủ |
| `tier_4_gravboots` | Giày trọng lực | `3.400.000đ` | `520` | Tầng mái & Cầu vượt | Hoạt động đầy đủ |
| `tier_5_mech` | Khung cơ khí và cánh phản lực | `6.800.000đ` | `850` | Dãy núi cao & Trạm gió | Hoạt động đầy đủ |
| `tier_6_bio` | Thể sinh học và cánh thật | `12.500.000đ` | `1.300` | Tầng mây *(mở sẵn trong Chế độ Dev / `?debug`)* | Nguyên mẫu bay & bay tự do thành phố sẵn sàng |

### Nâng cấp nhỏ theo bậc
| Mã | Tên | Thuộc bậc | Tác dụng | Giá | Uy tín |
| --- | --- | --- | --- | --- | --- |
| `foot_grip` | Đế cao su bám đường | Đi bộ | `+18% độ bám` | `95.000đ` | `15` |
| `foot_slots` | Ngăn phụ ba lô | Đi bộ | `+1 ô khoang` (4 → 5 ô) | `120.000đ` | `25` |
| `bike_grip` | Lốp gai bám dốc | Xe đạp | `+18% độ bám` | `160.000đ` | `65` |
| `bike_scarf` | Khăn dệt sợi dày | Xe đạp | `+25% sức khăn` | `170.000đ` | `75` |
| `bike_slots` | Baga mở rộng | Xe đạp | `+1 ô khoang` (5 → 6 ô) | `185.000đ` | `90` |
| `moto_grip` | Lốp bám cua | Xe máy | `+18% độ bám` | `320.000đ` | `165` |
| `moto_scarf` | Tà khăn chịu gió | Xe máy | `+30% sức khăn` | `340.000đ` | `195` |
| `van_grip` | Lốp tải bám đèo | Xe tải | `+18% độ bám` | `520.000đ` | `300` |
| `van_scarf` | Tà khăn lọc hơi lạnh | Xe tải | `+30% sức khăn` | `560.000đ` | `340` |
| `grav_edges` | Đế trượt cắt gió | Giày trọng lực | `+18% độ bám cua` | `780.000đ` | `560` |
| `grav_scarf` | Khăn dẫn xung lực | Giày trọng lực | `+30% sức khăn` | `840.000đ` | `610` |
| `mech_cooling` | Khe tản nhiệt đồng | Khung cơ khí | `+25% tản nhiệt` | `1.250.000đ` | `900` |
| `mech_gyro` | Con quay giữ thăng bằng | Khung cơ khí | `+20% ổn định cua` | `1.380.000đ` | `960` |

## Bước tiếp theo
- Kết nối tuyến tiến trình tự nhiên từ **Trạm gió đỉnh tháp** lên **Tầng mây** và mở khóa chính thức `tier_6_bio` (Thể sinh học và cánh thật) trong chế độ chơi thường.
- Hoàn thiện đơn đặc biệt cuối cùng và phân đoạn kết thúc ca giai đoạn siêu thực.
- Thay âm thanh tổng hợp WebAudio bằng tệp âm thanh thu sẵn khi chốt bộ tiếng, và đóng gói PWA / Capacitor Android APK.

## Vấn đề đã biết
- Trong chế độ chơi thường, `tier_6_bio` vẫn giữ nhãn `Chưa mở tuyến khu vực` cho tới khi tuyến tiến trình cuối lên Tầng mây hoàn tất (đã chơi thử ngay được trong cả thành phố lẫn Bãi thử bay bằng **Chế độ Dev** `F9` hoặc `?debug`).
- Âm thanh hiện tổng hợp bằng WebAudio chưa có tệp thu sẵn; trên trình duyệt không có GPU phần cứng (software WebGL), hậu kỳ bloom tự tắt để giữ khung hình ổn định.
