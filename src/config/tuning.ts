/**
 * Mọi thông số cảm giác điều khiển, vật lý, camera, ánh sáng và hậu kỳ nằm tại đây.
 * Bảng ?debug ràng buộc trực tiếp vào đối tượng này.
 */

export const VISUAL_PALETTE = {
  // Bầu trời & sương mù chiều muộn (late afternoon: pale sky blue -> sunset gold)
  skyZenith: '#6aa4d4',
  skyMid: '#d9d3cb',
  horizonFog: '#edd3b4',
  sunDisc: '#fff8ea',
  sunHalo: '#ffca82',

  // Nguồn sáng chính (warm low sun + cool pale-sky shadow fill)
  sunColor: '#ffc884',
  hemiSkyColor: '#8ebee8',
  hemiGroundColor: '#ad8064',
  rimColor: '#ffe7c4',

  // Đám mây & đường chân trời xa
  cloudTop: '#fffaf0',
  cloudBottom: '#dec9bb',
  distantTown: '#bfa694',
  distantHill: '#c7ae98',

  // UI giấy ngà đục (opaque warm-ivory) & chữ xám đá
  uiSurface: '#f7f1e6',
  uiCard: '#fdf9f2',
  uiSubtle: '#ece2d2',
  uiBorder: '#d6c8b6',
  uiInk: '#2c2a2e',
  uiMuted: '#635b55',
  uiCoral: '#df6b4e',
} as const;

export interface TuningConfig {
  // Di chuyển đi bộ (tier_0_foot)
  walkSpeed: number; // Tốc độ đi bộ chậm (m/s)
  jogSpeed: number; // Tốc độ chạy nhẹ mặc định (m/s)
  runSpeed: number; // Tốc độ chạy nhanh khi giữ Shift/Chạy (m/s)
  groundAccel: number; // Gia tốc tăng tốc trên mặt đất (m/s²)
  groundDecel: number; // Gia tốc hãm khi thả phím (m/s²)
  airControl: number; // Tỉ lệ điều khiển khi đang trên không (0..1)
  turnSpeedSlow: number; // Tốc độ xoay hướng khi đi chậm (1/s)
  turnSpeedFast: number; // Tốc độ xoay hướng khi chạy nhanh (1/s)
  jumpVelocity: number; // Vận tốc bật nhảy ban đầu (m/s)
  gravity: number; // Trọng lực rơi (m/s²)
  coyoteTime: number; // Thời gian trễ vẫn nhảy được sau khi rời mép (s)
  jumpBufferTime: number; // Bộ đệm nhận phím nhảy trước khi chạm đất (s)
  curbStepHeight: number; // Độ cao vỉa hè tự bước lên được (m)

  // Va chạm và độ nguyên vẹn kiện hàng
  hardFallSpeed: number; // Ngưỡng vận tốc rơi gây nứt hàng (m/s)
  wallSlamSpeed: number; // Ngưỡng tốc độ đâm tường gây nứt hàng (m/s)
  impactCooldown: number; // Khoảng nghỉ giữa hai lần mất độ nguyên vẹn (s)
  fallDamageScale: number; // Điểm trừ mỗi m/s vượt ngưỡng rơi
  wallDamageScale: number; // Điểm trừ mỗi m/s vượt ngưỡng đâm tường
  intactThreshold: number; // Mức tối thiểu (%) để nhận thưởng giữ nguyên

  // Camera góc nhìn thứ ba
  cameraDistance: number; // Khoảng cách bám lưng mặc định (m)
  cameraHeight: number; // Độ cao điểm nhìn trên vai nhân vật (m)
  cameraPitchDefault: number; // Góc cúi mặc định của camera (rad)
  cameraFollowLambda: number; // Độ mượt bám theo vị trí nhân vật
  cameraLookAhead: number; // Khoảng nhìn trước theo hướng di chuyển (m)
  cameraRecenterRate: number; // Tốc độ tự xoay về sau lưng khi di chuyển
  cameraBaseFov: number; // Góc nhìn cơ bản (độ)
  cameraRunFovBoost: number; // Độ mở rộng góc nhìn thêm khi chạy (độ)
  cameraTraumaDecay: number; // Tốc độ tắt rung chấn camera (1/s)

  // Hoạt ảnh nhân vật và khăn choàng
  leanFactor: number; // Độ nghiêng người vào cua
  scarfWindStrength: number; // Cường độ gió thổi ngang vào khăn choàng
  scarfGravity: number; // Trọng lực kéo tà khăn
  interactRadius: number; // Bán kính nhận/bàn giao hàng (m)

  // Thuộc tính kiện hàng, đồ nghề và ghép đơn
  weightShiftForce: number; // Lực kéo ngang khi hàng lệch tâm trượt trong cua (m/s²)
  weightShiftSlideRate: number; // Tốc độ trượt khối lượng bên trong thùng
  fragileDamageMult: number; // Hệ số sát thương va đập với hàng dễ vỡ
  keepMovingGraceSec: number; // Thời gian đứng yên tối đa trước khi hàng cấm dừng rung (s)
  keepMovingDamagePerSec: number; // Mức giảm độ nguyên vẹn mỗi giây khi đứng yên quá lâu
  restlessBaseRate: number; // Tốc độ tăng kích động tự nhiên của hàng hay quậy (1/s)
  restlessHeatMult: number; // Hệ số kích động nhanh hơn khi xếp sát hàng tỏa nhiệt
  restlessShoveSpeed: number; // Lực húc ngang khi hàng hay quậy bùng phát (m/s)
  calmingSpraySec: number; // Thời gian bình xịt êm giữ yên thùng (s)
  floatLeakLift: number; // Tỉ lệ giảm trọng lực mỗi kiện rò lực nổi (0..1)
  floatLeakGripMult: number; // Hệ số giảm độ bám đường khi mang hàng rò lực nổi
  floatLeakTiltForce: number; // Lực kéo lệch ngang khi xếp hàng nổi lệch một bên (m/s²)
  tempSpikeDamagePerSec: number; // Sát thương nhiệt nhẹ lên hàng xếp sát không cách nhiệt
  comboBonusPerExtraOrder: number; // Thưởng ghép đơn cho mỗi đơn ghép thêm (đ)

  // Xe đạp khung thép (tier_1_bike)
  bikeMaxSpeed: number; // Tốc độ đạp tối đa đường bằng (m/s)
  bikeDownhillMaxSpeed: number; // Tốc độ thả trôi tối đa khi đổ dốc (m/s)
  bikeAccel: number; // Gia tốc đạp tiến (m/s²)
  bikeBrakeDecel: number; // Lực phanh khi giữ Shift/Phanh (m/s²)
  bikeCoastDrag: number; // Lực cản lăn nhẹ khi thả trôi (m/s²)
  bikeSteerLow: number; // Tốc độ bẻ lái ở tốc độ thấp - lách hẻm gọn (rad/s)
  bikeSteerHigh: number; // Tốc độ bẻ lái ở tốc độ cao - ổn định (rad/s)
  bikeLeanMax: number; // Góc nghiêng thân xe tối đa khi vào cua (rad)
  bikeUphillDrag: number; // Độ nặng khi đạp lên dốc (m/s² theo độ dốc)
  bikeDownhillBoost: number; // Lực trôi thoáng khi đổ dốc (m/s² theo độ dốc)
  bikeBumpHopScale: number; // Độ nảy nhỏ qua gờ giảm tốc
  bikeCrashRebound: number; // Tỉ lệ bật lùi nhẹ khi đâm tường
  bikeWeightShiftMult: number; // Hệ số ảnh hưởng hàng lệch tâm trên xe đạp
  bikeCameraDistance: number; // Khoảng cách camera xe đạp (m)
  bikeCameraHeight: number; // Độ cao điểm nhìn camera xe đạp (m)
  bikeCameraLookAhead: number; // Khoảng nhìn trước theo tốc độ xe đạp (m)
  bikeCameraFovBoost: number; // Mở rộng FOV khi đổ dốc/chạy nhanh (độ)

  // Xe máy giao hàng (tier_2_moto)
  motoMaxSpeed: number; // Tốc độ tối đa xe máy (m/s)
  motoDownhillMaxSpeed: number; // Tốc độ tối đa khi đổ dốc xe máy (m/s)
  motoAccel: number; // Gia tốc kéo ga bốc nhanh (m/s²)
  motoBrakeDecel: number; // Lực phanh xe máy (m/s²)
  motoCoastDrag: number; // Lực cản động cơ khi nhả ga (m/s²)
  motoSteerLow: number; // Tốc độ bẻ lái tốc độ thấp (rad/s)
  motoSteerHigh: number; // Tốc độ bẻ lái tốc độ cao (rad/s)
  motoLeanMax: number; // Góc nghiêng khi ôm cua (rad)
  motoUphillDrag: number; // Suy giảm nhẹ khi leo dốc (máy khỏe hơn xe đạp nhiều)
  motoDownhillBoost: number; // Gia tốc đổ dốc (m/s² theo độ dốc)
  motoBumpHopScale: number; // Độ nảy nhẹ qua gờ giảm tốc ở tốc độ cao
  motoCrashRebound: number; // Tỉ lệ bật lùi khi đâm tường
  motoWeightShiftMult: number; // Hệ số văng thùng mạnh khi cua gắt trên xe máy
  motoCameraDistance: number; // Khoảng cách camera xe máy (m)
  motoCameraHeight: number; // Độ cao điểm nhìn camera xe máy (m)
  motoCameraLookAhead: number; // Khoảng nhìn trước khi chạy xe máy (m)
  motoCameraFovBoost: number; // Mở rộng FOV khi kéo ga cao (độ)

  // Xe tải thùng kín (tier_3_van)
  vanMaxSpeed: number; // Tốc độ tối đa đường bằng/cao tốc (m/s)
  vanReverseSpeed: number; // Tốc độ lùi xe tải (m/s)
  vanAccel: number; // Gia tốc đầm nặng của xe tải (m/s²)
  vanBrakeDecel: number; // Lực phanh tải nặng (m/s²)
  vanCoastDrag: number; // Lực cản lăn và hãm động cơ khi nhả ga (m/s²)
  vanSteerLow: number; // Tốc độ đánh lái ở tốc độ thấp — nặng tay hơn xe máy (rad/s)
  vanSteerHigh: number; // Tốc độ đánh lái tốc độ cao — ổn định trên cao tốc (rad/s)
  vanSteerInertia: number; // Độ mượt vô-lăng (1/s)
  vanBodyRollMax: number; // Góc nghiêng thùng xe tối đa khi ôm cua (rad)
  vanSuspStiffness: number; // Độ cứng nhíp/giảm xóc 4 bánh
  vanSuspDamping: number; // Độ giảm chấn giảm xóc 4 bánh
  vanUphillDrag: number; // Sức ì nhẹ khi leo đèo dốc (máy tải khỏe nên leo đèo tốt)
  vanDownhillBoost: number; // Gia tốc trôi nặng khi đổ đèo
  vanCrashRebound: number; // Tỉ lệ bật lại nhẹ khi chạm tường
  vanAutoRightSec: number; // Thời gian tự lật thẳng xe nếu bị lật úp (s)
  vanCameraDistance: number; // Khoảng cách camera xe tải — xa hơn xe máy (m)
  vanCameraHeight: number; // Độ cao điểm nhìn camera xe tải — cao hơn xe máy (m)
  vanCameraLookAhead: number; // Khoảng nhìn trước theo tốc độ xe tải (m)
  vanCameraFovBoost: number; // Mở rộng FOV khi chạy nhanh trên cao tốc (độ)

  // Giày trọng lực (tier_4_gravboots)
  gravHoverHeight: number; // Độ cao lơ lửng sát mặt đường (m)
  gravBaseSpeed: number; // Tốc độ lướt cơ bản khi mới đẩy chân (m/s)
  gravTopSpeed: number; // Tốc độ tối đa khi giữ thẳng tuyến đường dài (m/s)
  gravLineBuildAccel: number; // Gia tốc tích đà dần khi giữ tuyến mượt (m/s²)
  gravTurnBleed: number; // Tỉ lệ mất đà nhẹ khi cua gắt (1/rad)
  gravCoastDrag: number; // Lực cản lướt rất nhỏ khi thả trôi (m/s²)
  gravBrakeDecel: number; // Lực phanh gắt khi giữ nút phanh/đà (m/s²)
  gravTurnRateLow: number; // Tốc độ rẽ khi lướt chậm (rad/s)
  gravTurnRateHigh: number; // Tốc độ rẽ khi lướt nhanh — mượt, rộng vòng cua (rad/s)
  gravKickBoost: number; // Lực đẩy nhỏ mỗi nhịp đạp trượt băng (m/s)
  gravKickCooldown: number; // Khoảng nghỉ tối thiểu giữa hai nhịp đạp (s)
  gravJumpVelocity: number; // Lực bật nhảy khi đang mang giày trọng lực (m/s)
  gravRampLiftScale: number; // Tỉ lệ chuyển vận tốc lên dốc thành lực bật nhảy cao
  gravSlopeLandBoost: number; // Tỉ lệ đổi vận tốc rơi thành đà tiến khi tiếp đất thuận dốc
  gravRailSpeedMin: number; // Tốc độ tối thiểu khi trượt trên thanh ray (m/s)
  gravRailAccel: number; // Gia tốc nhẹ khi giữ thăng bằng trên ray (m/s²)
  gravWallRideMinSpeed: number; // Tốc độ tối thiểu để bám tường cong (m/s)
  gravCameraDistance: number; // Khoảng cách camera khi lướt giày trọng lực (m)
  gravCameraHeight: number; // Độ cao điểm nhìn camera khi lướt (m)
  gravCameraLookAhead: number; // Khoảng nhìn trước theo vận tốc lướt (m)
  gravCameraFovBoost: number; // Mở rộng FOV theo đà lướt (độ)

  // Khung cơ khí và cánh phản lực (tier_5_mech)
  mechWalkSpeed: number; // Tốc độ bước nặng mặt đất của khung cơ khí (m/s)
  mechStepStride: number; // Quãng đường giữa hai bước giậm kim loại (m)
  mechJumpVelocity: number; // Lực bật khởi động cất cánh từ mặt đất (m/s)
  mechBurstAccel: number; // Gia tốc bốc thẳng rất gắt mỗi cú bật đẩy nhiệt (m/s²)
  mechBurstLift: number; // Lực đẩy nâng lên khi bật đẩy nhiệt (m/s²)
  mechBurstImpulse: number; // Cú hích tức thời khi nhấn bật đẩy (m/s)
  mechMaxSpeed: number; // Tốc độ bay thẳng tối đa khi bốc đẩy (m/s)
  mechGlideSink: number; // Tốc độ hạ độ cao khi thả trôi trên không (m/s)
  mechOverheatGlideSink: number; // Tốc độ chìm nặng khi quá nhiệt buộc phải lượn nguội (m/s)
  mechAirDrag: number; // Lực cản khí động khi không bật đẩy (1/s)
  mechYawLagRate: number; // Tốc độ xoay thân có độ trễ rõ khi đổi hướng (rad/s)
  mechVelTurnRate: number; // Tốc độ kéo hướng vận tốc theo mũi — quán tính lớn (1/s)
  mechBankMax: number; // Góc nghiêng cánh cơ khí tối đa khi đổi hướng (rad)
  mechHeatPerBurst: number; // Lượng nhiệt tăng thêm cho mỗi cú bật đẩy (0..1)
  mechHeatPerThrustSec: number; // Tốc độ nóng máy mỗi giây khi giữ đẩy liên tục (1/s)
  mechCoolRateGlide: number; // Tốc độ nguội máy khi đang lượn thả trôi (1/s)
  mechCoolRateGround: number; // Tốc độ nguội máy nhanh hơn khi đứng trên mặt đất (1/s)
  mechOverheatRecover: number; // Ngưỡng nhiệt phải hạ xuống mới cho bật đẩy lại (0..1)
  mechCargoForceScale: number; // Hệ số suy giảm lực hàng nặng/lệch tâm — khung nặng ít bị ảnh hưởng
  mechWindResist: number; // Tỉ lệ gió ngang tác động lên khung cơ khí (rất thấp so với đi bộ)
  mechBurstWindResist: number; // Tỉ lệ gió ngang khi đang bật đẩy xuyên gió
  mechCameraDistance: number; // Khoảng cách camera khung cơ khí (m)
  mechCameraHeight: number; // Độ cao điểm nhìn camera khung cơ khí (m)
  mechCameraLookAhead: number; // Khoảng nhìn trước theo vận tốc đẩy (m)
  mechCameraFovBoost: number; // Mở rộng FOV khi bốc tốc đẩy phản lực (độ)

  // Chuyến bay sinh học (tier_6_bio) & Bãi thử bay
  flightWingUnfoldTime: number; // Thời gian mở/khép cánh từ khăn choàng (s)
  flightWingSpringStiffness: number; // Độ cứng lò xo bung cánh (tạo độ vút nhẹ)
  flightWingSpringDamping: number; // Độ giảm chấn lò xo bung cánh
  flightCruiseSpeed: number; // Tốc độ lượn êm cơ bản (m/s)
  flightMinSpeed: number; // Tốc độ tối thiểu giữ lực nâng khi lượn (m/s)
  flightMaxDiveSpeed: number; // Tốc độ bổ nhào tối đa khi khép cánh (m/s)
  flightGlideSink: number; // Tốc độ hạ độ cao chậm khi đang lượn êm (m/s)
  flightGlideDrag: number; // Lực cản khí động nhẹ khi lượn (1/s)
  flightTurnRate: number; // Tốc độ rẽ mượt theo cần điều hướng (rad/s)
  flightBankMax: number; // Góc nghiêng cánh tối đa khi rẽ (rad)
  flightDiveAccel: number; // Gia tốc rơi lấy đà khi giữ nút bổ nhào (m/s²)
  flightDiveMaxPitch: number; // Góc chúi mũi tối đa khi bổ nhào (rad)
  flightPullOutConversion: number; // Tỉ lệ đổi tốc độ bổ nhào thành đà bay lên/tới (0..1)
  flightThermalLift: number; // Vận tốc nâng êm trong cột khí ấm (m/s)
  flightThermalEnergyRate: number; // Tốc độ hồi sức khăn trong cột khí ấm (1/s)
  flightGlideEnergyRate: number; // Tốc độ hồi sức khăn khi lượn chậm (1/s)
  flightFlapImpulseY: number; // Lực đẩy lên mỗi cú đập cánh (m/s)
  flightFlapForwardBoost: number; // Đà đẩy tới mỗi cú đập cánh (m/s)
  flightFlapEnergyCost: number; // Lượng sức khăn tiêu hao mỗi cú đập cánh (0..1)
  flightFlapCooldown: number; // Khoảng nghỉ giữa hai cú đập cánh (s)
  flightSkimBoost: number; // Gia tốc cộng thêm khi bay sát vách đá hoặc cắt mây (m/s²)
  flightSkimRadius: number; // Khoảng cách tính bay sát địa hình / biển mây (m)
  flightFlareDrag: number; // Lực hãm hạ cánh êm khi ngẩng mũi (1/s)
  flightCameraDistance: number; // Khoảng cách camera khi bay (m)
  flightCameraLookAhead: number; // Khoảng nhìn trước theo vận tốc bay (m)
  flightMaxFovBoost: number; // Độ mở rộng FOV tối đa ở tốc độ bổ nhào (độ)

  // Hệ thống ánh sáng chiều muộn & khí quyển
  sunAzimuth: number; // Góc phương vị mặt trời chiều (rad)
  sunElevation: number; // Góc cao mặt trời chiều thấp (rad)
  sunIntensity: number; // Cường độ ánh nắng chính
  hemiIntensity: number; // Cường độ ánh sáng bầu trời / phản xạ mặt đất
  rimIntensity: number; // Cường độ đèn viền tách nhân vật khỏi nền
  envIntensity: number; // Cường độ phản xạ môi trường PMREM
  fogNear: number; // Khoảng cách bắt đầu sương mù chân trời (m)
  fogFar: number; // Khoảng cách hòa hoàn toàn vào màu chân trời (m)
  toneMappingExposure: number; // Phơi sáng tổng thể ACES Filmic
  shadowHalfExtent: number; // Bán kính vùng phủ bóng mặt trời bám nhân vật (m)
  shadowBias: number; // Độ lệch bóng tránh sọc răng cưa
  shadowNormalBias: number; // Độ lệch pháp tuyến tránh bóng nổi

  // Hậu kỳ (chỉ kích hoạt ở mức đồ họa Cao trên GPU)
  bloomStrength: number; // Độ phát quang dịu cho vật thể tự phát sáng
  bloomRadius: number; // Bán kính tán sáng
  bloomThreshold: number; // Ngưỡng sáng (> 1.0 để vật thường không phát sáng)
}

export const DEFAULT_TUNING: TuningConfig = {
  walkSpeed: 1.6,
  jogSpeed: 3.2,
  runSpeed: 5.0,
  groundAccel: 18,
  groundDecel: 20,
  airControl: 0.42,
  turnSpeedSlow: 9.5,
  turnSpeedFast: 5.6,
  jumpVelocity: 6.4,
  gravity: 19.5,
  coyoteTime: 0.11,
  jumpBufferTime: 0.12,
  curbStepHeight: 0.24,

  hardFallSpeed: 7.2,
  wallSlamSpeed: 5.4,
  impactCooldown: 0.75,
  fallDamageScale: 4.2,
  wallDamageScale: 4.8,
  intactThreshold: 90,

  cameraDistance: 5.0,
  cameraHeight: 1.48,
  cameraPitchDefault: 0.26,
  cameraFollowLambda: 10.2,
  cameraLookAhead: 0.95,
  cameraRecenterRate: 1.55,
  cameraBaseFov: 52,
  cameraRunFovBoost: 8.0,
  cameraTraumaDecay: 1.85,

  leanFactor: 0.18,
  scarfWindStrength: 2.8,
  scarfGravity: 8.5,
  interactRadius: 2.9,

  weightShiftForce: 7.4,
  weightShiftSlideRate: 4.5,
  fragileDamageMult: 2.15,
  keepMovingGraceSec: 3.0,
  keepMovingDamagePerSec: 4.2,
  restlessBaseRate: 0.085,
  restlessHeatMult: 2.4,
  restlessShoveSpeed: 5.2,
  calmingSpraySec: 10.0,
  floatLeakLift: 0.44,
  floatLeakGripMult: 0.42,
  floatLeakTiltForce: 2.8,
  tempSpikeDamagePerSec: 1.8,
  comboBonusPerExtraOrder: 12000,

  bikeMaxSpeed: 12.2,
  bikeDownhillMaxSpeed: 18.6,
  bikeAccel: 7.2,
  bikeBrakeDecel: 16.5,
  bikeCoastDrag: 2.1,
  bikeSteerLow: 3.15,
  bikeSteerHigh: 1.55,
  bikeLeanMax: 0.42,
  bikeUphillDrag: 34.0,
  bikeDownhillBoost: 36.0,
  bikeBumpHopScale: 0.36,
  bikeCrashRebound: 0.34,
  bikeWeightShiftMult: 1.1,
  bikeCameraDistance: 6.7,
  bikeCameraHeight: 1.38,
  bikeCameraLookAhead: 2.25,
  bikeCameraFovBoost: 11.5,

  motoMaxSpeed: 20.5,
  motoDownhillMaxSpeed: 24.5,
  motoAccel: 17.5,
  motoBrakeDecel: 22.0,
  motoCoastDrag: 4.2,
  motoSteerLow: 2.55,
  motoSteerHigh: 1.12,
  motoLeanMax: 0.52,
  motoUphillDrag: 9.5,
  motoDownhillBoost: 18.0,
  motoBumpHopScale: 0.32,
  motoCrashRebound: 0.38,
  motoWeightShiftMult: 1.95,
  motoCameraDistance: 7.4,
  motoCameraHeight: 1.32,
  motoCameraLookAhead: 3.1,
  motoCameraFovBoost: 15.5,

  vanMaxSpeed: 19.2,
  vanReverseSpeed: 6.2,
  vanAccel: 9.8,
  vanBrakeDecel: 17.2,
  vanCoastDrag: 3.1,
  vanSteerLow: 1.58,
  vanSteerHigh: 0.72,
  vanSteerInertia: 5.4,
  vanBodyRollMax: 0.19,
  vanSuspStiffness: 42,
  vanSuspDamping: 8.6,
  vanUphillDrag: 4.8,
  vanDownhillBoost: 14.5,
  vanCrashRebound: 0.24,
  vanAutoRightSec: 3.0,
  vanCameraDistance: 9.4,
  vanCameraHeight: 2.35,
  vanCameraLookAhead: 3.6,
  vanCameraFovBoost: 12.5,

  gravHoverHeight: 0.14,
  gravBaseSpeed: 10.8,
  gravTopSpeed: 23.5,
  gravLineBuildAccel: 3.6,
  gravTurnBleed: 1.85,
  gravCoastDrag: 1.05,
  gravBrakeDecel: 14.2,
  gravTurnRateLow: 3.6,
  gravTurnRateHigh: 1.48,
  gravKickBoost: 2.35,
  gravKickCooldown: 0.44,
  gravJumpVelocity: 8.6,
  gravRampLiftScale: 0.78,
  gravSlopeLandBoost: 0.38,
  gravRailSpeedMin: 11.5,
  gravRailAccel: 2.8,
  gravWallRideMinSpeed: 7.2,
  gravCameraDistance: 6.4,
  gravCameraHeight: 1.42,
  gravCameraLookAhead: 2.75,
  gravCameraFovBoost: 15.0,

  mechWalkSpeed: 5.4,
  mechStepStride: 2.05,
  mechJumpVelocity: 7.4,
  mechBurstAccel: 28.5,
  mechBurstLift: 17.8,
  mechBurstImpulse: 4.8,
  mechMaxSpeed: 29.0,
  mechGlideSink: 3.1,
  mechOverheatGlideSink: 4.6,
  mechAirDrag: 0.42,
  mechYawLagRate: 1.55,
  mechVelTurnRate: 1.25,
  mechBankMax: 0.46,
  mechHeatPerBurst: 0.16,
  mechHeatPerThrustSec: 0.25,
  mechCoolRateGlide: 0.16,
  mechCoolRateGround: 0.34,
  mechOverheatRecover: 0.34,
  mechCargoForceScale: 0.18,
  mechWindResist: 0.26,
  mechBurstWindResist: 0.11,
  mechCameraDistance: 8.2,
  mechCameraHeight: 2.05,
  mechCameraLookAhead: 3.4,
  mechCameraFovBoost: 18.5,

  flightWingUnfoldTime: 0.4,
  flightWingSpringStiffness: 165,
  flightWingSpringDamping: 15.5,
  flightCruiseSpeed: 13.5,
  flightMinSpeed: 7.2,
  flightMaxDiveSpeed: 31.0,
  flightGlideSink: 1.35,
  flightGlideDrag: 0.28,
  flightTurnRate: 2.15,
  flightBankMax: 0.72,
  flightDiveAccel: 22.5,
  flightDiveMaxPitch: -1.02,
  flightPullOutConversion: 0.86,
  flightThermalLift: 7.8,
  flightThermalEnergyRate: 0.42,
  flightGlideEnergyRate: 0.08,
  flightFlapImpulseY: 5.6,
  flightFlapForwardBoost: 2.8,
  flightFlapEnergyCost: 0.16,
  flightFlapCooldown: 0.34,
  flightSkimBoost: 6.4,
  flightSkimRadius: 5.5,
  flightFlareDrag: 2.4,
  flightCameraDistance: 7.6,
  flightCameraLookAhead: 2.6,
  flightMaxFovBoost: 18.0,

  sunAzimuth: -0.74,
  sunElevation: 0.44,
  sunIntensity: 2.65,
  hemiIntensity: 0.78,
  rimIntensity: 0.56,
  envIntensity: 0.34,
  fogNear: 46,
  fogFar: 152,
  toneMappingExposure: 1.04,
  shadowHalfExtent: 24,
  shadowBias: -0.00035,
  shadowNormalBias: 0.026,

  bloomStrength: 0.26,
  bloomRadius: 0.35,
  bloomThreshold: 1.18,
};

// Mutable runtime tuning object read inside useFrame without React overhead
export const TUNING: TuningConfig = { ...DEFAULT_TUNING };

export interface TuningSliderDef {
  key: keyof TuningConfig;
  label: string;
  min: number;
  max: number;
  step: number;
}

export const TUNING_SLIDERS: TuningSliderDef[] = [
  { key: 'walkSpeed', label: 'Tốc độ đi bộ', min: 1.0, max: 4.0, step: 0.1 },
  { key: 'jogSpeed', label: 'Tốc độ chạy nhẹ', min: 2.0, max: 5.5, step: 0.1 },
  { key: 'runSpeed', label: 'Tốc độ chạy nhanh', min: 3.5, max: 8.5, step: 0.1 },
  { key: 'bikeMaxSpeed', label: 'Xe đạp: tốc độ đạp', min: 7, max: 18, step: 0.5 },
  { key: 'bikeDownhillBoost', label: 'Xe đạp: lực đổ dốc', min: 15, max: 60, step: 1 },
  { key: 'motoMaxSpeed', label: 'Xe máy: tốc độ tối đa', min: 14, max: 28, step: 0.5 },
  { key: 'motoAccel', label: 'Xe máy: độ bốc ga', min: 8, max: 28, step: 0.5 },
  { key: 'motoWeightShiftMult', label: 'Xe máy: độ văng thùng', min: 1, max: 3, step: 0.1 },
  { key: 'vanMaxSpeed', label: 'Xe tải: tốc độ tối đa', min: 12, max: 26, step: 0.5 },
  { key: 'vanAccel', label: 'Xe tải: độ đầm tăng tốc', min: 5, max: 16, step: 0.4 },
  { key: 'vanBodyRollMax', label: 'Xe tải: độ nghiêng cua', min: 0.06, max: 0.34, step: 0.01 },
  { key: 'vanSuspStiffness', label: 'Xe tải: độ cứng nhíp', min: 20, max: 70, step: 2 },
  { key: 'gravTopSpeed', label: 'Giày: tốc độ giữ đà', min: 15, max: 32, step: 0.5 },
  { key: 'gravLineBuildAccel', label: 'Giày: độ tích đà', min: 1.5, max: 8, step: 0.2 },
  { key: 'gravBrakeDecel', label: 'Giày: lực phanh trượt', min: 6, max: 24, step: 0.5 },
  { key: 'gravKickBoost', label: 'Giày: lực nhịp đẩy', min: 1, max: 5, step: 0.15 },
  { key: 'mechBurstAccel', label: 'Khung CK: lực đẩy thẳng', min: 16, max: 44, step: 1 },
  { key: 'mechYawLagRate', label: 'Khung CK: độ trễ rẽ', min: 0.8, max: 3.2, step: 0.05 },
  { key: 'mechHeatPerBurst', label: 'Khung CK: nhiệt mỗi cú đẩy', min: 0.08, max: 0.32, step: 0.01 },
  { key: 'mechCoolRateGlide', label: 'Khung CK: tốc độ nguội', min: 0.08, max: 0.35, step: 0.01 },
  { key: 'groundAccel', label: 'Gia tốc mặt đất', min: 8, max: 45, step: 1 },
  { key: 'groundDecel', label: 'Độ hãm dừng', min: 8, max: 45, step: 1 },
  { key: 'jumpVelocity', label: 'Lực bật nhảy', min: 4, max: 10, step: 0.1 },
  { key: 'flightCruiseSpeed', label: 'Tốc độ lượn êm', min: 8, max: 22, step: 0.5 },
  { key: 'flightMaxDiveSpeed', label: 'Tốc độ bổ nhào', min: 18, max: 45, step: 1 },
  { key: 'flightGlideSink', label: 'Độ rơi khi lượn', min: 0.5, max: 3.5, step: 0.05 },
  { key: 'flightThermalLift', label: 'Lực nâng cột khí ấm', min: 4, max: 14, step: 0.2 },
  { key: 'cameraDistance', label: 'Khoảng cách camera', min: 3.5, max: 9.5, step: 0.1 },
  { key: 'scarfWindStrength', label: 'Gió thổi khăn', min: 0, max: 8, step: 0.2 },
  { key: 'sunElevation', label: 'Độ cao nắng chiều', min: 0.22, max: 1.0, step: 0.02 },
  { key: 'sunIntensity', label: 'Cường độ nắng', min: 1.0, max: 3.5, step: 0.05 },
  { key: 'hemiIntensity', label: 'Ánh sáng bầu trời', min: 0.4, max: 1.6, step: 0.04 },
  { key: 'rimIntensity', label: 'Đèn viền nhân vật', min: 0.0, max: 1.5, step: 0.04 },
  { key: 'toneMappingExposure', label: 'Phơi sáng', min: 0.75, max: 1.4, step: 0.02 },
  { key: 'bloomStrength', label: 'Độ sáng vật phát quang', min: 0.0, max: 0.65, step: 0.02 },
];

export function resetTuning(): void {
  Object.assign(TUNING, DEFAULT_TUNING);
}
