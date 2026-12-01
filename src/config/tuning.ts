/**
 * Mọi thông số cảm giác điều khiển, vật lý, camera, ánh sáng và hậu kỳ nằm tại đây.
 * Bảng ?debug ràng buộc trực tiếp vào đối tượng này.
 */

export const VISUAL_PALETTE = {
  // Bầu trời & sương mù chiều muộn (late afternoon)
  skyZenith: '#7baed1',
  skyMid: '#e6d0ba',
  horizonFog: '#ebd1b4',
  sunDisc: '#fff7e6',
  sunHalo: '#ffd094',

  // Nguồn sáng chính
  sunColor: '#ffd199',
  hemiSkyColor: '#a6cce8',
  hemiGroundColor: '#b98c6e',
  rimColor: '#ffe8c8',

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
  walkSpeed: number; // Tốc độ đi bộ tối đa (m/s)
  runSpeed: number; // Tốc độ chạy tối đa khi giữ Shift/Chạy (m/s)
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
  walkSpeed: 4.1,
  runSpeed: 7.4,
  groundAccel: 26,
  groundDecel: 22,
  airControl: 0.42,
  turnSpeedSlow: 13.5,
  turnSpeedFast: 8.5,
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

  cameraDistance: 5.8,
  cameraHeight: 1.55,
  cameraPitchDefault: 0.28,
  cameraFollowLambda: 9.5,
  cameraLookAhead: 1.15,
  cameraRecenterRate: 1.45,
  cameraBaseFov: 52,
  cameraRunFovBoost: 7.5,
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
  sunElevation: 0.5,
  sunIntensity: 2.32,
  hemiIntensity: 0.96,
  rimIntensity: 0.5,
  envIntensity: 0.42,
  fogNear: 38,
  fogFar: 132,
  toneMappingExposure: 1.06,
  shadowHalfExtent: 24,
  shadowBias: -0.0004,
  shadowNormalBias: 0.028,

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
  { key: 'walkSpeed', label: 'Tốc độ đi bộ', min: 2, max: 8, step: 0.1 },
  { key: 'runSpeed', label: 'Tốc độ chạy', min: 4, max: 12, step: 0.1 },
  { key: 'groundAccel', label: 'Gia tốc mặt đất', min: 8, max: 45, step: 1 },
  { key: 'groundDecel', label: 'Độ hãm dừng', min: 8, max: 45, step: 1 },
  { key: 'jumpVelocity', label: 'Lực bật nhảy', min: 4, max: 10, step: 0.1 },
  { key: 'flightCruiseSpeed', label: 'Tốc độ lượn êm', min: 8, max: 22, step: 0.5 },
  { key: 'flightMaxDiveSpeed', label: 'Tốc độ bổ nhào', min: 18, max: 45, step: 1 },
  { key: 'flightGlideSink', label: 'Độ rơi khi lượn', min: 0.5, max: 3.5, step: 0.05 },
  { key: 'flightThermalLift', label: 'Lực nâng cột khí ấm', min: 4, max: 14, step: 0.2 },
  { key: 'flightTurnRate', label: 'Độ nhạy rẽ trên không', min: 1.0, max: 3.6, step: 0.05 },
  { key: 'flightPullOutConversion', label: 'Đổi đà bổ nhào', min: 0.5, max: 0.98, step: 0.02 },
  { key: 'flightFlapImpulseY', label: 'Lực đập cánh', min: 3, max: 9, step: 0.2 },
  { key: 'flightSkimBoost', label: 'Đà bay sát địa hình', min: 0, max: 12, step: 0.4 },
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
