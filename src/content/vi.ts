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
    interact: 'Xử lý',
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
    basePay: 'Tiền công',
    intactBonus: 'Thưởng giữ nguyên',
    comboBonus: 'Thưởng ghép đơn',
    integrity: 'Độ nguyên vẹn',
    total: 'Thực nhận',
  },

  hud: {
    depotName: 'Trạm nhận hàng',
    goToDepot: 'Về trạm lấy kiện hàng',
    deliverTo: 'Giao tới',
    noOrder: 'Chưa có đơn. Mở bảng đơn để nhận.',
    distanceUnit: 'm',
    currencySuffix: 'đ',
    ordersDone: 'Chuyến',
    controlHint: 'WASD di chuyển · Giữ Shift chạy · Space nhảy · E xử lý · Kéo chuột xoay góc nhìn',
    startSubtitle: 'Khu phố chiều · Ca đi bộ',
    pauseTitle: 'Tạm dừng',
    orderAppTitle: 'Đơn quanh đây',
    orderAppSub: 'Chọn một chuyến để chạy',
    activeOrderLocked: 'Đang giao một đơn khác',
    pickupHint: 'Nhấn E hoặc chạm Lấy hàng',
    deliverHint: 'Nhấn E hoặc chạm Bàn giao',
    depotMarker: 'Trạm',
    destinationMarker: 'Khách',
    youMarker: 'Bạn',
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
  },

  orderTemplates: [
    {
      id: 'lunch_box',
      itemName: 'Hộp cơm trưa',
      customerNote: 'Để trước cửa sắt màu xanh. Đừng bấm chuông, chó sủa.',
      destinationId: 'blue_gate',
      basePay: 28000,
      intactBonus: 8000,
    },
    {
      id: 'white_ceramics',
      itemName: 'Thùng gốm trắng',
      customerNote: 'Đi né mấy chỗ đường lồi lõm ở ngã tư giùm.',
      destinationId: 'corner_pottery',
      basePay: 36000,
      intactBonus: 12000,
    },
    {
      id: 'soy_sauce_pack',
      itemName: 'Lốc nước tương 6 chai',
      customerNote: 'Đưa thẳng vô quầy, để dưới bậc thềm kiến bò lên.',
      destinationId: 'alley_grocery',
      basePay: 25000,
      intactBonus: 7000,
    },
    {
      id: 'iced_coffee_tray',
      itemName: 'Khay đá viên và phin lọc',
      customerNote: 'Đi đều bước thôi, đổ ra bàn là khỏi pha kịp khách.',
      destinationId: 'courtyard_cafe',
      basePay: 30000,
      intactBonus: 10000,
    },
    {
      id: 'cloth_bundle',
      itemName: 'Cuộn vải bố đặt may',
      customerNote: 'Cửa khép hờ, cứ đặt gọn lên ghế gỗ ngoài hiên.',
      destinationId: 'tile_roof_house',
      basePay: 32000,
      intactBonus: 9000,
    },
    {
      id: 'motor_coil',
      itemName: 'Hộp cuộn dây đồng',
      customerNote: 'Hơi nặng tay một chút. Tới nơi gọi một tiếng là tôi ra.',
      destinationId: 'repair_shop',
      basePay: 34000,
      intactBonus: 11000,
    },
  ],

  debug: {
    title: 'Thông số',
    fps: 'Khung/giây',
    drawCalls: 'Lệnh vẽ',
    triangles: 'Tam giác',
    reset: 'Mặc định',
  },
} as const;

export function formatMoney(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')}${VI.hud.currencySuffix}`;
}
