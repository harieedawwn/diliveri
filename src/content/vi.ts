/**
 * Nguồn chữ duy nhất cho giao diện người chơi. Giọng: ngắn, khô, bình thản (docs/bible.md).
 * Chuỗi của game thế giới mở cũ nằm ở legacy/ và nhánh legacy-openworld.
 */

export const VI = {
  brand: 'Diliveri',

  platform: {
    rotate: 'Xoay dọc để chơi',
    reload: 'Chạm để tải lại',
    inApp: 'Mở bằng Chrome/Safari (bấm ••• góc trên) để toàn màn hình và mượt hơn',
    iosHint: 'Thêm vào màn hình chính để chơi toàn màn hình',
    dismiss: 'Đóng',
    fullscreenOn: 'Toàn màn hình',
    fullscreenOff: 'Thoát toàn màn hình',
  },

  hud: { currencySuffix: 'đ' },

  runner: {
    loading: 'Đang tải',
    // Main screen
    cash: 'Tiền',
    start: 'Bắt đầu',
    chooseOrder: 'Chọn đơn',
    shop: 'Cửa hàng',
    tabs: { orders: 'Đơn', picker: 'Nhân vật', main: 'Chạy', shop: 'Nâng cấp', settings: 'Cài đặt' },
    ordersTitle: 'Đơn gần đây',
    lastRunLine: (amount: number, n: number) => `Chuyến trước · ${n} đơn · +${Math.round(amount).toLocaleString('vi-VN')}đ`,
    receipt: { title: 'Chuyến trước', delivered: 'Đơn đã giao', orders: 'Tiền đơn', coins: 'Xu tip', chain: 'Chuỗi cao nhất', total: 'Tổng cộng', none: 'Chưa có chuyến nào.', close: 'Đóng' },
    ticket: { standard: 'Đơn thường', hard: 'Đơn khó' },
    blocksN: (n: number) => `${n} khối`,
    base: 'Cước',
    tip: 'Tiền boa',
    tipShort: 'Boa',
    noTicket: 'Chưa có đơn gần đây.',
    courierPick: 'Chọn người giao',
    courier: { female: 'Navy', male: 'Evan' },
    confirm: 'Xác nhận',
    trait: { standard: '', hot: 'Đồ nóng', fragile: 'Dễ vỡ' },
    traitNote: { standard: '', hot: 'Boa tụt nhanh gấp đôi.', fragile: 'Quệt xe là mất boa.' },
    // HUD
    speed: 'Tốc độ',
    blocks: 'Còn',
    blockUnit: 'khối',
    uturn: 'Quay đầu',
    pause: 'Tạm dừng',
    chainLabel: 'Chuỗi',
    pickup: { shield: 'Khiên', flash: 'Flash', slowmo: 'Slowmo' },
    // Stamps
    delivered: 'Đã giao',
    deliveredLine: (amount: number, mult: number) => `+${Math.round(amount).toLocaleString('vi-VN')}đ${mult > 1 ? ` · x${mult}` : ''}`,
    // Pause
    pauseTitle: 'Tạm dừng',
    resume: 'Tiếp tục',
    toMain: 'Về màn hình chính',
    soundOn: 'Âm thanh: bật',
    soundOff: 'Âm thanh: tắt',
    // Shop
    shopTitle: 'Nâng cấp',
    back: 'Quay lại',
    buy: 'Mua',
    maxed: 'Tối đa',
    owned: 'Đã có',
    pick: 'Chọn',
    picked: 'Đã chọn',
    tier: (n: number) => `Bậc ${n}/3`,
    seconds: (s: number) => `${s} giây`,
    upgrade: {
      shield: { name: 'Khiên', note: 'Chặn một cú va.' },
      flash: { name: 'Flash', note: 'Lao nhanh, xuyên mọi thứ.' },
      slowmo: { name: 'Slowmo', note: 'Boa đứng yên, đường vẫn chạy.' },
    },
    // Navigation (v2 §6)
    nav: {
      left: 'Rẽ trái', right: 'Rẽ phải', straight: 'Đi thẳng', uturn: 'Quay đầu',
      meters: (m: number) => `${m} m`, far: '…',
      map: 'Bản đồ', mapHold: 'Giữ để xem rộng',
    },
    settings: { title: 'Cài đặt', sound: 'Âm thanh', on: 'Bật', off: 'Tắt', minimap: 'Bản đồ', mapTop: 'Góc trên', mapBottom: 'Góc dưới' },
    courierSub: { female: 'Chị shipper', male: 'Anh shipper' },
    hint: 'Vuốt trái/phải đổi làn · lên nhảy · xuống trượt · chạm đúp quay đầu',
  },
} as const;

export function formatMoney(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')}${VI.hud.currencySuffix}`;
}
