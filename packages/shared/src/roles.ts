// SPDX-License-Identifier: GPL-3.0-or-later
// Vai trò và quyền của cửa hàng thú cưng (docs/02-dac-ta.md mục 6). Máy chủ luôn kiểm lại quyền.

export type SystemRole = 'owner' | 'manager' | 'cashier' | 'groomer' | 'caretaker';
export const SYSTEM_ROLES: SystemRole[] = ['owner', 'manager', 'cashier', 'groomer', 'caretaker'];

export const ROLE_LABELS: Record<SystemRole, string> = {
  owner: 'Chủ cửa hàng',
  manager: 'Quản lý',
  cashier: 'Lễ tân thu ngân',
  groomer: 'Thợ grooming',
  caretaker: 'Nhân viên chăm sóc',
};

export type Permission =
  | 'pet.view' // xem chủ nuôi, hồ sơ thú cưng, lịch
  | 'pet.manage' // thêm sửa chủ nuôi, thú cưng, tiêm phòng
  | 'groom.book' // đặt lịch, nhận thú, sửa dịch vụ trên phiếu grooming
  | 'groom.work' // chuyển công đoạn, ghi tình trạng, ảnh, phát sinh, sự cố
  | 'stay.manage' // đặt chuồng, nhận, đổi chuồng, trả
  | 'stay.care' // nhật ký chăm sóc hằng ngày, thuốc
  | 'order.pay' // thu cọc, thu tiền, giao, trả, bán hàng
  | 'order.price' // sửa giá, giảm giá
  | 'order.cancel' // hủy phiếu, điều chỉnh phiếu đã chốt
  | 'product.manage' // hàng hóa, nhập kho, kiểm kho
  | 'cash.manage' // thu chi, kiểm két
  | 'payroll.view_all'
  | 'payroll.manage'
  | 'payroll.close'
  | 'report.view'
  | 'catalog.manage' // bảng giá, chuồng, nhân viên
  | 'settings.manage'
  | 'users.manage';

const MATRIX: Record<SystemRole, Permission[]> = {
  owner: [
    'pet.view',
    'pet.manage',
    'groom.book',
    'groom.work',
    'stay.manage',
    'stay.care',
    'order.pay',
    'order.price',
    'order.cancel',
    'product.manage',
    'cash.manage',
    'payroll.view_all',
    'payroll.manage',
    'payroll.close',
    'report.view',
    'catalog.manage',
    'settings.manage',
    'users.manage',
  ],
  manager: [
    'pet.view',
    'pet.manage',
    'groom.book',
    'groom.work',
    'stay.manage',
    'stay.care',
    'order.pay',
    'order.price',
    'order.cancel',
    'product.manage',
    'cash.manage',
    'payroll.view_all',
    'payroll.manage',
    'report.view',
  ],
  cashier: ['pet.view', 'pet.manage', 'groom.book', 'groom.work', 'stay.manage', 'stay.care', 'order.pay'],
  groomer: ['pet.view', 'groom.work', 'stay.care'],
  caretaker: ['pet.view', 'stay.care'],
};

export function roleCan(role: SystemRole, p: Permission): boolean {
  return MATRIX[role]?.includes(p) ?? false;
}

export function permissionsOf(role: SystemRole): Permission[] {
  return [...(MATRIX[role] ?? [])];
}

export const isOwner = (r: SystemRole) => r === 'owner';
