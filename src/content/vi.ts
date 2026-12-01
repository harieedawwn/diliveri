/**
 * Nguồn chữ duy nhất cho toàn bộ giao diện người chơi.
 * Mọi chuỗi chuẩn được chép nguyên văn từ docs/bible.md.
 */

export const VI = {
  brand: 'Diliveri',

  buttons: {
    startShift: 'Vào ca',
    acceptOrder: 'Nhận đơn',
    loadCargo: 'Xếp lên khoang',
    depart: 'Xuất phát',
    vent: 'Xả áp',
    patBox: 'Vỗ thùng',
    deliver: 'Bàn giao',
    upgrade: 'Nâng cấp',
    endShift: 'Nghỉ ca',
    nextTrip: 'Nhận chuyến tiếp',
    pickupParcel: 'Lấy hàng',
    resume: 'Tiếp tục',
    close: 'Đóng',
    orders: 'Bảng đơn',
    fullscreen: 'Toàn màn hình',
    exitFullscreen: 'Thu nhỏ',
    pause: 'Tạm dừng',
    soundOn: 'Âm thanh: Bật',
    soundOff: 'Âm thanh: Tắt',
    run: 'Chạy',
    jump: 'Nhảy',
    dive: 'Bổ nhào',
    flap: 'Đập cánh',
    interact: 'Xử lý',
    back: 'Quay lại',
    clearSlot: 'Bỏ ra',
    autoPack: 'Xếp gọn',
  },

  warnings: {
    cargoShaking: 'Thùng sau đang rung',
    thrusterOverheat: 'Quá nhiệt bộ đẩy',
    crosswind: 'Gió ngang mạnh',
    gripLoss: 'Mất độ bám',
    parcelCracked: 'Kiện hàng nứt nhẹ',
    parcelIntact: 'Hàng nguyên vẹn',
  },

  result: {
    title: 'Đã bàn giao',
    multiTitle: 'Hoàn tất chuyến ghép',
    basePay: 'Tiền công',
    intactBonus: 'Thưởng giữ nguyên',
    comboBonus: 'Thưởng ghép đơn',
    integrity: 'Độ nguyên vẹn',
    total: 'Thực nhận',
    stopsCompleted: 'điểm giao',
  },

  hud: {
    depotName: 'Trạm nhận hàng',
    goToDepot: 'Về trạm lấy kiện hàng',
    deliverTo: 'Giao tới',
    noOrder: 'Chưa có đơn. Mở bảng đơn để nhận.',
    distanceUnit: 'm',
    weightUnit: 'kg',
    currencySuffix: 'đ',
    ordersDone: 'Chuyến',
    controlHint: 'WASD di chuyển · Giữ Shift chạy · Space nhảy · E xử lý · Kéo chuột xoay góc nhìn',
    startSubtitle: 'Khu phố chiều · Ca đi bộ',
    chooseCourier: 'Người giao hàng',
    genderMale: 'Nam',
    genderFemale: 'Nữ',
    pauseTitle: 'Tạm dừng',
    orderAppTitle: 'Đơn quanh đây',
    orderAppSub: 'Chọn 1–4 đơn để ghép chuyến',
    activeOrderLocked: 'Đang chạy một chuyến khác',
    selectedCount: 'Đã chọn',
    maxSlotsNote: 'Tối đa 4 ô ba lô',
    comboPreview: 'Ghép đơn',
    pickupHint: 'Nhấn E hoặc chạm Lấy hàng',
    deliverHint: 'Nhấn E hoặc chạm Bàn giao',
    handleHint: 'Nhấn E hoặc chạm để xử lý',
    depotMarker: 'Trạm',
    destinationMarker: 'Khách',
    youMarker: 'Bạn',
    qualityLabel: 'Đồ họa',
    qualityAuto: 'Tự động',
    qualityLow: 'Thấp',
    qualityMedium: 'Vừa',
    qualityHigh: 'Cao',
    remainingStops: 'Còn',
    deliveredStop: 'Đã giao',
  },

  packing: {
    title: 'Xếp lên khoang',
    subtitle: 'Kéo thả hoặc chạm để xếp vào 4 ô ba lô. Ô sát cạnh sẽ ảnh hưởng nhau.',
    gridTitle: 'Khoang ba lô (4 ô)',
    trayTitle: 'Kiện hàng cần xếp',
    gearTitle: 'Đồ nghề mang kèm (tốn 1 ô)',
    slotLeft: 'Trái',
    slotRight: 'Phải',
    emptySlot: 'Ô trống',
    allPackedHint: 'Xếp đủ các kiện đã chọn để xuất phát.',
    heatWarning: 'Tỏa nhiệt sát kiện dễ ảnh hưởng',
    heatShielded: 'Tấm tản nhiệt đang cách nhiệt',
    tiltWarning: 'Rò lực nổi lệch bên, dễ kéo nghiêng',
    floatAnchored: 'Dây níu nặng đang ghìm lực nổi',
    foamReady: 'Đệm mút khí sẵn sàng đỡ 1 cú va',
    sprayReady: 'Bình xịt êm giữ yên 10 giây khi xử lý',
    slotOccupied: 'Đổi chỗ',
    selected: 'Đã chọn',
    tapToPlace: 'Chạm ô trống để đặt',
  },

  tiers: {
    tier_0_foot: {
      name: 'Đi bộ',
      desc: 'Giày vải mòn đế. Chậm nhưng lách được mọi con hẻm.',
    },
    tier_1_bike: {
      name: 'Xe đạp khung thép',
      desc: 'Sên hơi khô dầu. Đạp dốc mệt nhưng đổ dốc rất thoáng.',
    },
    tier_2_moto: {
      name: 'Xe máy giao hàng',
      desc: 'Máy nổ giòn, bốc nhanh. Vào cua gắt rất dễ văng thùng.',
    },
    tier_3_van: {
      name: 'Xe tải thùng kín',
      desc: 'Khoang sau có chốt sắt. Bắt đầu chở được hàng nặng và hàng hay cựa quậy.',
    },
    tier_4_gravboots: {
      name: 'Giày trọng lực',
      desc: 'Lướt sát mặt đường như trượt băng. Giữ đà càng lâu tốc độ càng tăng, nhưng khó dừng đột ngột.',
    },
    tier_5_mech: {
      name: 'Khung cơ khí và cánh phản lực',
      desc: 'Giáp khớp cứng và bộ đẩy nhiệt. Bốc tốc thẳng rất gắt, chịu tải nặng, nhưng đổi hướng bị trễ và nhanh nóng máy.',
    },
    tier_6_bio: {
      name: 'Thể sinh học và cánh thật',
      desc: 'Đôi cánh mọc liền từ vai, hòa vào tà khăn choàng. Phản xạ tức thì, nương theo gió để lượn êm hoặc khép cánh bổ nhào lấy tốc độ cực đại.',
    },
  },

  cargoTags: {
    weight_shift: {
      label: 'Lệch tâm',
      note: 'Trọng lượng tự trượt bên trong. Giữ tay lái thẳng.',
    },
    fragile: {
      label: 'Dễ vỡ',
      note: 'Không chịu va đập mạnh. Giảm tốc trước khi tiếp đất.',
    },
    keep_moving: {
      label: 'Cấm dừng',
      note: 'Đứng yên quá 3 giây sẽ mất ổn định.',
    },
    restless: {
      label: 'Hay quậy',
      note: 'Có thứ gì đó bên trong. Nghe tiếng cào thì xả áp hoặc gõ nắp ngay.',
    },
    float_leak: {
      label: 'Rò lực nổi',
      note: 'Thùng tự kéo bổng lên cao. Cẩn thận bay lệch hướng.',
    },
    temp_spike: {
      label: 'Tỏa nhiệt',
      note: 'Đừng xếp sát kiện sống hoặc hàng dễ nóng.',
    },
  },

  gear: {
    calming_spray: {
      name: 'Bình xịt êm',
      effect: 'Giữ yên thứ bên trong thùng khoảng 10 giây.',
    },
    anchor_strap: {
      name: 'Dây níu nặng',
      effect: 'Chặn hàng rò lực nổi không kéo bổng nhân vật.',
    },
    shock_foam: {
      name: 'Đệm mút khí',
      effect: 'Hấp thụ một cú va chạm mạnh cho kiện dễ vỡ.',
    },
    heat_sink: {
      name: 'Tấm tản nhiệt',
      effect: 'Cách nhiệt giữa các kiện xếp cạnh nhau.',
    },
  },

  destinations: {
    blue_gate: {
      name: 'Nhà cửa sắt xanh',
      address: 'Hẻm 12, cuối dãy Bắc',
    },
    corner_pottery: {
      name: 'Tiệm gốm góc ngã tư',
      address: 'Ngã tư Phố Chiều',
    },
    alley_grocery: {
      name: 'Tạp hóa cô Ba',
      address: 'Hẻm ngang phía Đông',
    },
    courtyard_cafe: {
      name: 'Quán cà phê sân gạch',
      address: 'Đầu đường Tây Nam',
    },
    tile_roof_house: {
      name: 'Nhà mái ngói số 8',
      address: 'Ngõ cụt phía Nam',
    },
    repair_shop: {
      name: 'Tiệm sửa quạt cũ',
      address: 'Góc phố Đông Bắc',
    },
    sky_pad: {
      name: 'Trạm gió đỉnh tháp',
      address: 'Bãi đáp đảo cao, tầng mây',
    },
  },

  /**
   * Bảng dữ liệu đơn hàng chia theo mốc uy tín (minStage: 0 = bình thường, 1 = bắt đầu kỳ lạ, 2 = siêu thực bình thản).
   * Mọi ghi chú giữ đúng văn phong ngắn, khô, đời thường, bình thản từ docs/bible.md.
   */
  orderTemplates: [
    // --- Giai đoạn 0: bình thường (chủ yếu không tag, Dễ vỡ, Cấm dừng) ---
    {
      id: 'lunch_box',
      itemName: 'Hộp cơm trưa',
      customerNote: 'Để trước cửa sắt màu xanh. Đừng bấm chuông, chó sủa.',
      destinationId: 'blue_gate',
      basePay: 28000,
      intactBonus: 8000,
      weightKg: 1.4,
      tags: ['keep_moving'],
      minStage: 0,
      handleAction: 'pat',
    },
    {
      id: 'white_ceramics',
      itemName: 'Thùng gốm trắng',
      customerNote: 'Đi né mấy chỗ đường lồi lõm ở ngã tư giùm.',
      destinationId: 'corner_pottery',
      basePay: 36000,
      intactBonus: 12000,
      weightKg: 3.2,
      tags: ['fragile'],
      minStage: 0,
      handleAction: 'pat',
    },
    {
      id: 'soy_sauce_pack',
      itemName: 'Lốc nước tương 6 chai',
      customerNote: 'Đưa thẳng vô quầy, để dưới bậc thềm kiến bò lên.',
      destinationId: 'alley_grocery',
      basePay: 26000,
      intactBonus: 8000,
      weightKg: 3.8,
      tags: ['fragile', 'weight_shift'],
      minStage: 0,
      handleAction: 'pat',
    },
    {
      id: 'iced_coffee_tray',
      itemName: 'Khay đá viên và phin lọc',
      customerNote: 'Đi đều bước thôi, đứng lâu tan hết đá.',
      destinationId: 'courtyard_cafe',
      basePay: 30000,
      intactBonus: 10000,
      weightKg: 2.1,
      tags: ['keep_moving'],
      minStage: 0,
      handleAction: 'vent',
    },
    {
      id: 'motor_coil',
      itemName: 'Hộp cuộn dây đồng',
      customerNote: 'Hơi nặng tay một chút. Tới nơi gọi một tiếng là tôi ra.',
      destinationId: 'repair_shop',
      basePay: 34000,
      intactBonus: 11000,
      weightKg: 4.5,
      tags: ['weight_shift'],
      minStage: 0,
      handleAction: 'pat',
    },

    // --- Giai đoạn 1: bắt đầu kỳ lạ (mở khóa Hay quậy, Tỏa nhiệt, Rò lực nổi) ---
    {
      id: 'crate_04',
      itemName: 'Kiện gỗ mã 04',
      customerNote: 'Nếu thấy thùng tự rung thì tấp lề, gõ hai cái lên nắp rồi đi tiếp. Đừng mở ra nhìn.',
      destinationId: 'tile_roof_house',
      basePay: 48000,
      intactBonus: 16000,
      weightKg: 4.2,
      tags: ['restless'],
      minStage: 1,
      handleAction: 'pat',
    },
    {
      id: 'industrial_cooler',
      itemName: 'Bình giữ lạnh công nghiệp',
      customerNote: 'Tuyệt đối không dừng quá lâu. Có người đứng chờ sẵn ở đầu hẻm.',
      destinationId: 'repair_shop',
      basePay: 46000,
      intactBonus: 15000,
      weightKg: 5.0,
      tags: ['keep_moving', 'temp_spike'],
      minStage: 1,
      handleAction: 'vent',
    },
    {
      id: 'hot_kiln_sample',
      itemName: 'Mẫu gạch nung chưa nguội',
      customerNote: 'Lò mới mở, hộp còn nóng. Đừng xếp sát kiện có tiếng động.',
      destinationId: 'corner_pottery',
      basePay: 44000,
      intactBonus: 14000,
      weightKg: 3.6,
      tags: ['temp_spike', 'fragile'],
      minStage: 1,
      handleAction: 'vent',
    },
    {
      id: 'helium_glass',
      itemName: 'Bình mẫu khí nhẹ',
      customerNote: 'Dây buộc hơi lỏng, nó hay kéo bổng lên lúc bước qua gờ.',
      destinationId: 'blue_gate',
      basePay: 52000,
      intactBonus: 16000,
      weightKg: 0.4,
      tags: ['float_leak'],
      minStage: 1,
      handleAction: 'vent',
    },

    // --- Giai đoạn 2: siêu thực nhưng bình thản (ghép thuộc tính lạ) ---
    {
      id: 'weightless_glass',
      itemName: 'Khối kính không trọng lượng',
      customerNote: 'Nhớ giữ thấp tay, đừng để nó kéo trượt chân rồi đập vào tường.',
      destinationId: 'courtyard_cafe',
      basePay: 64000,
      intactBonus: 20000,
      weightKg: 0.2,
      tags: ['float_leak', 'fragile'],
      minStage: 2,
      handleAction: 'vent',
    },
    {
      id: 'unclassified_live',
      itemName: 'Kiện sống chưa phân loại',
      customerNote: 'Nó thích đi đều. Nghe tiếng cào thì xả áp ngay, đừng để nóng.',
      destinationId: 'alley_grocery',
      basePay: 68000,
      intactBonus: 22000,
      weightKg: 3.9,
      tags: ['restless', 'keep_moving'],
      minStage: 2,
      handleAction: 'vent',
    },
    {
      id: 'mercury_drum',
      itemName: 'Ống lõi dịch chuyển',
      customerNote: 'Bên trong có lõi nặng tự lăn và ấm lên theo nhịp. Để thẳng trước hiên.',
      destinationId: 'tile_roof_house',
      basePay: 62000,
      intactBonus: 18000,
      weightKg: 5.4,
      tags: ['weight_shift', 'temp_spike'],
      minStage: 2,
      handleAction: 'vent',
    },
  ],

  flightTest: {
    zoneName: 'Bãi thử bay',
    returnCity: 'Về khu phố',
    testOrderItem: 'Hộp mẫu thủy tinh tầng cao',
    testOrderNote: 'Giao lên trạm gió ở đảo cao. Nương cột khí ấm, giảm tốc trước khi tiếp đất.',
    promptFlight: 'Nhảy + giữ Space mở cánh · Giữ Shift bổ nhào · Space đập cánh',
    resetRun: 'Bay lại',
  },

  debug: {
    title: 'Thông số',
    fps: 'Khung/giây',
    drawCalls: 'Lệnh vẽ',
    triangles: 'Tam giác',
    reset: 'Mặc định',
    flightZoneBtn: 'Bãi thử bay',
    cityZoneBtn: 'Về khu phố',
  },
} as const;

export function formatMoney(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')}${VI.hud.currencySuffix}`;
}
