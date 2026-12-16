// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { countWords, normalizeSearch, permissionsOf, roleCan, translate } from './index.ts';

describe('shared', () => {
  it('chuẩn hóa tìm kiếm và đếm chữ tiếng Việt', () => {
    expect(normalizeSearch('  Đường  Phố Hà Nội ')).toBe('duong pho ha noi');
    expect(countWords('Tắm sấy, cắt tỉa lông')).toBe(5);
  });

  it('quyền theo vai trò (đặc tả mục 6)', () => {
    expect(roleCan('owner', 'settings.manage')).toBe(true);
    expect(roleCan('manager', 'order.cancel')).toBe(true);
    expect(roleCan('manager', 'settings.manage')).toBe(false);
    expect(roleCan('cashier', 'groom.book')).toBe(true);
    expect(roleCan('cashier', 'order.cancel')).toBe(false);
    expect(roleCan('groomer', 'order.pay')).toBe(false);
    expect(permissionsOf('caretaker')).toEqual(['pet.view', 'stay.care']);
  });

  it('dịch câu có tham số', () => {
    expect(translate('vi', 'Xin chào {name}', { name: 'An' })).toBe('Xin chào An');
  });
});
