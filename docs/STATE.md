# DILIVERI — Trạng thái dự án (STATE)

## Hiện có (Chế độ Dev · `tier_5_mech` Khung cơ khí & Trạm gió · `tier_4_gravboots` · `tier_3_van` · Tiến trình · Phương tiện 1 · Nguyên mẫu bay)
- **Chế độ Dev / Sandbox (`src/game/devMode.ts`, `src/ui/DevModePanel.tsx`, `src/game/store.ts`, `src/game/GameScene.tsx`, `src/ui/MapModal.tsx`, `src/ui/PauseModal.tsx`)**:
  - Bật/tắt bất kỳ lúc nào qua phím `F9` (hoặc phím `` ` ``), nút trong **Cài đặt** (`PauseModal`), hoặc tham số URL `?dev=1`. Mặc định tắt hoàn toàn khi chơi thường.
  - **Bảo vệ bản lưu thật**: tự chụp trạng thái tiến trình hiện tại (`tiền`, `uy tín`, `bậc mở khóa`, `nâng cấp`, `đơn hoàn tất`, `bậc đang mặc`) khi bật, ngừng ghi đè `localStorage` trong lúc bật, và khôi phục nguyên vẹn khi tắt.
  - **Mở khóa toàn bộ tức thì**: mở sẵn đủ **7 bậc** (`tier_0_foot` → `tier_6_bio`), đủ **13 nâng cấp** (8 ô khoang tối đa), `99.999.000đ`, `9.999 Uy tín`, toàn bộ 8 phân vùng bản đồ và bảng đơn đầy đủ (gồm đơn đặc biệt và đơn nặng của khung cơ khí).
  - **Bảng điều khiển thu gọn (`DevModePanel`)**: chuyển nhanh 1 chạm sang bất kỳ phương tiện/cơ thể nào ngay tại chỗ (gồm cả bay `tier_6_bio` ngay trong thành phố chính), 4 quyền năng (`Hàng bất tử`, `Vô hạn NL & nhiệt`, `Tốc độ x2`, `Bay tự do` xuyên tường `WASD + Space + Shift + C`), 8 điểm dịch chuyển nhanh + `Bãi thử bay` + `Tới điểm giao`, chạm trực tiếp vào phân vùng/điểm đến trên **Bản đồ khu vực** để dịch chuyển, cùng tác vụ tức thì (`Giao ngay chuyến`, `+10tr · +500 UT`, `Đổi bảng đơn`, `Gây sự cố tải`).
- **Khung cơ khí và cánh phản lực (`tier_5_mech` — `src/locomotion/mech.ts`, `src/fx/MechJetFX.ts`, `src/character/CourierRig.ts`, `src/audio/sound.ts`)**:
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
- **Nâng cấp chi tiết tối đa toàn bản đồ & hậu cảnh 360° (Max-Detail World Overhaul)**:
  - **Hậu cảnh chân trời & bầu trời (`SkyAndLights.tsx`, `materials.ts`, `geometryHelpers.ts`)**: dựng 3 lớp dãy núi xa — trung — đường chân trời ven biển (mái phố, tháp chùa/hải đăng mờ tan vào sương chiều) kết hợp đàn 14 chim lượn tầng cao (1 lệnh vẽ) và 5 bề mặt vật liệu thủ tục (`tôn sóng`, `bê tông tấm`, `mặt tiền chung cư`, `ván gỗ`, `đá tầng núi`) cùng hàm tạc khối đá/vách núi có phân tầng sắc độ.
  - **Khu phố cũ & Quận Ven Sông (`Neighbourhood.tsx`, `RiversideDistrict.tsx`)**: bỏ các vòm đồi đơn điệu, thêm cửa sổ hông nhà, đèn đường cổ ngỗng uốn cong, ghế gỗ nan, thùng thư san hô Diliveri, bảng hiệu tiệm gốm, dù che cà phê; riêng Quận Ven Sông nâng cấp toàn diện với mái ngói dốc, cửa chớp gỗ, ban công sắt, dây đèn lồng chéo qua Chợ Nhỏ, thuyền gỗ có mui tre + đèn mũi neo bên Bến đò Sông Chiều, 14 chậu hoa giấy, ~72 cụm lau sậy ven sông và mặt nước Sông Chiều nối dài qua cầu cạn cao tốc.
  - **Đèo Đông, Đường cao tốc, Hầm tối & Khu công nghiệp (`VanZones.tsx`)**: vách đá cát kết tạc khối kèm 17 cây thông 3 tầng & bụi xô thơm, lan can đá gắn phản quang, cột mốc km, biển báo khúc cua, Trạm gác Đèo Đông có mái ngói + cột phát sóng, cầu cạn bê tông trụ lục giác, khung cổng bảng chỉ dẫn xanh ngọc trước cửa hầm, hầm có sườn vòm + đèn dẫn hướng + vách đá mũi biển bám sâu xuống lòng sông (không xuyên trần hầm), container tôn sóng, xưởng mái răng cưa + ống thông gió, tháp silo nối cầu đi bộ, kiện gỗ/cuộn cáp, cần cẩu cảng bờ Tây san hô–xám, sà lan chở hàng và phao nổi.
  - **Tầng mái & Cầu vượt, Dãy núi cao & Trạm gió, Bãi thử bay (`ElevatedSkateZone.tsx`, `MountainWindZone.tsx`, `FlightTestZone.tsx`)**: bổ sung mặt tiền chung cư nắng chiều dưới tầng mái, nhà kính mái vòm xanh tươi, tháp gió có chong chóng quay, giàn pergola đèn dây, bồn nước inox, tấm pin mặt trời; vách núi phân tầng cỏ xanh + 20 cây thông núi, chòi ngắm gió mái san hô, 6 cờ báo gió phấp phới, trạm đỉnh gió có 2 vòm radar + tuabin 3 cánh khí động học; quần đảo nổi có bậc đá dẫn ra cầu gỗ lan can, 2 đèn lồng đá, thảm cỏ hoa dại, đền đá ngoài đảo và nhà trạm giao hàng mái ngói có chong chóng xoay.
  - **Sửa lỗi hiển thị tức thì khi dịch chuyển (`WorldZoneManager.tsx`, `CameraRig.tsx`)**: đọc thẳng tọa độ đích từ `gravWarpReq` ngay khung hình đầu khi dịch chuyển nên không còn cảnh hụt nền hay chậm hiển thị phân vùng mới.
- **Tinh chỉnh vật lý chân thật, mượt và dễ chơi hơn trên toàn bộ 7 bậc di chuyển (`src/config/tuning.ts`, `src/world/collision.ts`, `src/locomotion/foot.ts`, `twoWheeler.ts`, `van.ts`, `gravboots.ts`, `mech.ts`, `flight.ts`)**:
  - **Đi bộ (`tier_0_foot`)**: thêm cảm giác độ dốc (lên dốc đầm hơn, xuống dốc thoáng hơn), quỹ đạo nhảy bất đối xứng (nhấn giữ `Space` treo nhẹ ở đỉnh nhảy + rơi đầm chắc tay), tăng độ khoan dung `coyoteTime` / `jumpBufferTime` / `airControl` và bám dốc xuống mượt không nảy vụn.
  - **Xe đạp & Xe máy (`tier_1_bike`, `tier_2_moto`)**: bổ sung độ trượt ngang lốp theo lực ly tâm & rê đuôi kiểm soát khi vừa rẽ vừa giữ phanh (`Shift`), nhún phuộc thực tế (bốc đầu nhẹ khi vặn ga, chúi phuộc trước khi bóp phanh), bật nhảy qua gờ có `coyote`/`jumpBuffer`, và phân biệt va quẹt góc nông dọc hẻm (trượt êm không bật ngược) với đâm trực diện.
  - **Xe tải thùng kín (`tier_3_van`)**: kẹp chênh lệch cao độ 4 bánh chống giật thân xe khi qua mép vỉa/cầu, thêm trượt lốp sau nhẹ + hỗ trợ quay đầu cua gắt bằng phanh tay (`Shift` + rẽ), và trượt mượt khi quẹt nhẹ vách hẹp (giữ ổn định tuyệt đối 30 fps vs 60 fps).
  - **Giày trọng lực (`tier_4_gravboots`)**: mở rộng vùng hút bám ray trượt (`SKATE_RAILS`) và tường cong (`CURVED_SKATE_WALLS`) để nối combo mượt hơn, đồng thời giữ đà trượt khi sượt nhẹ lan can tầng mái.
  - **Khung cơ khí (`tier_5_mech`)**: thêm phanh gió khí động học khi kéo ngược hướng bay để căn hạ cánh xuống tháp Trạm gió dễ hơn, giữ `Space` khi chạm đất để giảm chấn thủy lực bảo vệ kiện nặng, và bám mặt đá mượt hơn khi bước bộ (giữ nguyên độ trễ rẽ nặng đối lập bay sinh học).
  - **Bay sinh học (`tier_6_bio`)**: sửa lỗi tự động nâng mũi giảm tốc hạ cánh trong thành phố chính, nâng cấp bước đi trên đảo sang gia tốc mũ, bổ sung độ nâng nhẹ khi nghiêng cánh lượn vòng và lách mượt khi sượt vách đá/tòa nhà.
- **Đợt rà soát trực tiếp, sửa lỗi chi tiết & tạo bản sắc riêng cho từng khu vực (`RiversideDistrict.tsx`, `VanZones.tsx`, `ElevatedSkateZone.tsx`, `MountainWindZone.tsx`, `FlightTestZone.tsx`)**:
  - **Quận Ven Sông (Chợ Nhỏ & Bến đò)**: đóng đủ 4 cột gỗ + xà đỡ cho toàn bộ mái sạp chợ (hết lỗi mái lơ lửng), chất đầy giỏ trái cây nhiều màu (cam, bưởi, thanh long, xoài), treo đèn lồng dưới từng mái sạp, kẻ vạch sang đường hai đầu chợ, bó vỉa đá quảng trường và neo thêm 2 thuyền thúng cùng thùng gỗ bên Bến đò Sông Chiều.
  - **Đèo Đông & Đường cao tốc**: sửa triệt để lỗi rách bậc cao độ tại mép chuyển tiếp đỉnh đèo `x = 194` và thay lan can chia đoạn phẳng bằng dầm/lan can bê tông viền san hô ôm mượt đúng độ dốc cầu cạn và nhánh rẽ xuống Khu công nghiệp.
  - **Hầm tối (Hầm cao tốc)**: phủ vân bê tông xám hầm, thêm lối đi kỹ thuật bó vỉa san hô hai bên, đèn mắt mèo chân tường, 4 cụm quạt phản lực thông gió treo trần, tủ chữa cháy + đường ống điện, và dựng lại **Cửa sáng cuối hầm tối** thành hốc cửa kỹ thuật bê tông âm tường có cột chắn, đèn chụp đỉnh và vỉ thoát sàn.
  - **Khu công nghiệp**: xóa cảm giác tường phẳng đơn điệu bằng bê tông tấm, chân tường xám, trụ cột thép dọc, mái che bốc hàng có thanh giằng trên từng cửa cuốn, vạch kẻ bãi đỗ/lối đi, xe nâng đậu cạnh kho, cụm thùng phuy dầu, chóp tiêu an toàn, cọc neo tàu bờ Tây và cột đèn pha bãi container.
  - **Tầng mái & Cầu vượt**: hoàn thiện quán trà tầng mái (chân tường gỗ, cửa sổ hông kèm chậu hoa, máy pha cà phê, bảng thực đơn, 3 ghế cao, thanh chống mái hiên), nâng cấp dàn pin mặt trời khung nhôm chia ô quang điện + hộp biến tần, thêm cụm điều hòa mái, chòi cầu thang thoát hiểm, bàn dù cà phê và mũi tên san hô dẫn tuyến trượt.
  - **Dãy núi cao & Đỉnh Trạm gió**: thay thế các chóp cỏ xanh sắc cạnh viền bục đá bằng đá tảng hoa cương tạc khối và bụi cỏ thấp, kẻ chữ **H** + vạch hướng trên bãi đáp `+44 m`, bổ sung phong kế 3 gáo xoay thực, ống gió sọc san hô–ngà bay ngang, thùng thiết bị khí tượng và biển chỉ đường núi cùng đèn góc bãi đáp.
  - **Bãi thử bay (Quần đảo nổi)**: thay cỏ gai nhọn và khối hoa đa diện thô bằng bụi cỏ tròn êm dịu và cụm hoa 5 cánh sát đất, bổ sung mảnh đá bay lơ lửng dưới đáy đảo, dãy cột đá đền cổ, 4 đài lửa phát sáng dọc lối bậc đá, ghế đá nghỉ và đá khóa vòm cổng bay.
- **Sửa lỗi 3D, phủ kín hitbox chống noclip toàn bản đồ & làm đầy mật độ Quận Ven Sông (`RiversideDistrict.tsx`, `districtData.ts`, `ElevatedSkateZone.tsx`, `skateZoneData.ts`, `neighbourhoodData.ts`, `vanZonesData.ts`, `mountainZoneData.ts`, `flightZoneData.ts`, `collision.ts`, `GameScene.tsx`)**:
  - **Sửa lỗi 3D Quận Ven Sông & Cầu vượt**: di dời cây xuyên dốc phóng `north_gate_launch_ramp`, đắp chân móng bê tông liền đất + bó vỉa san hô cho dốc (hết hở chân dốc), đẩy lùi căn nhà góc `mkt_e_n` tránh giao cắt mép dốc, chỉnh lại cao độ cửa sổ tầng trên / ban công / diềm mái ngói nhà phố (hết ban công đè cửa sổ và mép mái thò góc), dựng lại cửa sổ hông quán trà cầu vượt (hết triệt để Z-fighting), chỉnh thanh chống mái hiên không xuyên mặt trên và chỉnh vị trí bảng thực đơn.
  - **Lấp đầy Quận Ven Sông**: tăng gấp đôi mật độ phố với 29 căn nhà ống / nhà phố / biệt thự sườn dốc, 12 sạp chợ 2 dãy, 44 cây xanh, 58 bụi cây hàng rào ven đường/sườn đồi, 12 cột điện gỗ kéo dây võng, thêm 4 dây đèn lồng chéo đại lộ & bờ sông, 8 xe tay ga đậu sát vỉa hè (bánh áp sát mặt vỉa), 8 ghế công viên, 8 bàn dù cà phê, 22 chậu hoa, chòi trà gỗ ven sông và thêm thuyền gỗ thứ hai trên Sông Chiều.
  - **Phủ kín hitbox chống noclip toàn bản đồ & chống xuyên tường tốc độ cao**: bổ sung `minY` cho hộp va chạm tầng cao (chắn người đi trên tầng mái/đỉnh núi mà không cản đường bên dưới), thêm chia bước quét (`substep`) chống xuyên tường tốc độ cao trong `moveAndSlideHorizontal`, gia cố lan can bờ sông, sửa lỗi tráo tham số ở chế độ `Tốc độ x2` (`devSuperSpeed`), và đóng đủ hitbox rắn cho tháp nước/cột đèn Khu phố cũ, toàn bộ nhà/sạp/cây/xe/chòi Quận Ven Sông, thân chung cư dưới tầng mái & trụ cầu vượt & quán trà/bồn nước/pin mặt trời/chậu cây, cần cẩu/xe nâng/pallet/phuy dầu Khu công nghiệp, vòm radar/tuabin/chòi gió/20 cây thông Dãy núi cao, cùng nhà trạm giao hàng/cột đền/đài lửa Bãi thử bay.
- **Hệ thống hiện hữu giữ nguyên**:
  - Tiến trình Uy tín, 7 bậc trong **Nâng cấp**, đồ nghề, 6 thuộc tính kiện hàng, `tier_0_foot` / `tier_1_bike` / `tier_2_moto`, Quận Ven Sông (Mương Đông 6,2m), Bãi thử bay `tier_6_bio` (`?debug` hoặc Chế độ Dev), bản đồ nhỏ + **Bản đồ khu vực** (`MapModal`), lưu `SaveDataV2` và 3 mức đồ họa.
  - Kiểm thử đơn vị: **68/68** bài test đạt (`physicsFeel`, `devMode`, `mech`, `gravboots`, `van`, `twoWheeler`, `flight`, `cargo`, `progression`, `rules`, `collision`).
  - Hiệu năng & ổn định: giữ gọn dưới ngưỡng `150` lệnh vẽ nhờ gộp hình học & `InstancedMesh`, đã kiểm tra trực tiếp trong trình duyệt thực với `0` lỗi console.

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
