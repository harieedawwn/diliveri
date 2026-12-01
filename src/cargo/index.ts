import type { CargoTagId } from '../game/types';
import type { CargoTag } from './types';

/**
 * Danh bạ thuộc tính kiện hàng.
 * Bản chơi thử đầu tiên chỉ dùng kiện hàng thường nên danh bạ đang trống.
 * Thêm thuộc tính mới = 1 tệp trong src/cargo/ + 1 dòng đăng ký tại đây.
 */
export const CARGO_TAG_REGISTRY: Partial<Record<CargoTagId, CargoTag>> = {};

export function getCargoTag(id: CargoTagId): CargoTag | undefined {
  return CARGO_TAG_REGISTRY[id];
}
