/**
 * Mọi thông số cảm giác điều khiển, vật lý và camera nằm tại đây.
 * Bảng ?debug ràng buộc trực tiếp vào đối tượng này.
 */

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
  { key: 'gravity', label: 'Trọng lực', min: 10, max: 30, step: 0.5 },
  { key: 'cameraDistance', label: 'Khoảng cách camera', min: 3.5, max: 9.5, step: 0.1 },
  { key: 'cameraFollowLambda', label: 'Độ mượt camera', min: 3, max: 18, step: 0.5 },
  { key: 'cameraRunFovBoost', label: 'Mở FOV khi chạy', min: 0, max: 16, step: 0.5 },
  { key: 'scarfWindStrength', label: 'Gió thổi khăn', min: 0, max: 8, step: 0.2 },
];

export function resetTuning(): void {
  Object.assign(TUNING, DEFAULT_TUNING);
}
