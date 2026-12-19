// SPDX-License-Identifier: GPL-3.0-or-later
// Dữ kiện cho checklist người mới, đọc từ API có sẵn (chỉ GET, không sửa server).
// Mỗi dữ kiện đọc riêng: lỗi/thiếu quyền => undefined (coi như chưa biết, việc đó chưa đánh dấu).
import { apiGet } from './adapter.ts';
import type { Facts, Viewer } from './types.ts';

async function safe<T>(fn: () => Promise<T>): Promise<T | undefined> {
  try {
    return await fn();
  } catch {
    return undefined;
  }
}

const isList = (v: unknown): v is unknown[] => Array.isArray(v);

export async function loadFacts(v: Viewer): Promise<Facts> {
  const has = (p: string) => v.permissions.includes(p);
  const canOrders = has('order.pay');
  const [shop, services, kennels, staff, all, done] = await Promise.all([
    safe(() => apiGet<{ phone?: string | null; address?: string | null }>('/shop')),
    safe(() => apiGet<unknown[]>('/services')),
    safe(() => apiGet<unknown[]>('/kennels')),
    safe(() => apiGet<unknown[]>('/staff')),
    canOrders ? safe(() => apiGet<{ kind: string }[]>('/orders')) : undefined,
    canOrders ? safe(() => apiGet<{ kind: string }[]>('/orders?status=done')) : undefined,
  ]);
  return {
    shopInfo: shop ? !!(shop.phone?.trim() || shop.address?.trim()) : undefined,
    hasCatalog: isList(services) && isList(kennels) ? services.length > 0 && kennels.length > 0 : undefined,
    hasStaff: isList(staff) ? staff.length > 0 : undefined,
    // Lịch grooming hoặc đặt chuồng (phiếu bán hàng không tính)
    hasBooking: isList(all) ? all.some((o) => o.kind === 'groom' || o.kind === 'stay') : undefined,
    hasClosed: isList(done) ? done.some((o) => o.kind === 'groom' || o.kind === 'stay') : undefined,
  };
}
