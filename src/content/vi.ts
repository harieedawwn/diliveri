/**
 * Nguồn chữ duy nhất cho giao diện người chơi. Giọng: ngắn, khô, bình thản (docs/bible.md).
 * Chuỗi của game thế giới mở cũ nằm ở legacy/ và nhánh legacy-openworld.
 */

export const VI = {
  brand: 'Diliveri',

  hud: { currencySuffix: 'đ' },

  runner: {
    // Main screen
    cash: 'Tiền',
    run: 'Chạy',
    shop: 'Cửa hàng',
    continueOrder: 'Tiếp tục đơn',
    newOrder: 'Đơn mới',
    continuesLeft: (n: number) => (n > 0 ? `Còn ${n} lượt` : 'Hết lượt'),
    pendingTitle: 'Đơn đang dở',
    tabs: { orders: 'Đơn', picker: 'Nhân vật', main: 'Chạy', shop: 'Nâng cấp', settings: 'Cài đặt' },
    ordersTitle: 'Đơn gần đây',
    lastRunLine: (amount: number, n: number) => `Chuyến trước · ${n} đơn · +${Math.round(amount).toLocaleString('vi-VN')}đ`,
    receipt: { title: 'Chuyến trước', delivered: 'Đơn đã giao', orders: 'Tiền đơn', coins: 'Xu tip', chain: 'Chuỗi cao nhất', total: 'Tổng cộng', none: 'Chưa có chuyến nào.', close: 'Đóng' },
    ticket: { standard: 'Đơn thường', hard: 'Đơn khó' },
    dropSide: { left: 'Giao bên trái', right: 'Giao bên phải' } as const,
    blocksN: (n: number) => `${n} khối`,
    base: 'Cước',
    tip: 'Tiền boa',
    tipShort: 'Boa',
    noTicket: 'Chưa có đơn gần đây.',
    courierPick: 'Chọn người giao',
    courier: { female: 'Linh', male: 'Minh' },
    confirm: 'Xác nhận',
    trait: { standard: '', hot: 'Đồ nóng', fragile: 'Dễ vỡ' },
    traitNote: { standard: '', hot: 'Boa tụt nhanh gấp đôi.', fragile: 'Quệt xe là mất boa.' },
    // HUD
    speed: 'Tốc độ',
    blocks: 'Còn',
    blockUnit: 'khối',
    uturn: 'Quay đầu',
    uturnHint: 'Quay đầu đi',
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
      slowmo: { name: 'Slowmo', note: 'Mọi thứ chậm lại, boa đứng yên.' },
    },
    // Navigation (v2 §6)
    nav: {
      left: 'Rẽ trái', right: 'Rẽ phải', straight: 'Đi thẳng', uturn: 'Quay đầu',
      then: { left: 'rồi rẽ trái', right: 'rồi rẽ phải', uturn: 'rồi quay đầu' },
      meters: (m: number) => `${m} m`,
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
