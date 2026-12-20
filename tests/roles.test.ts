// SPDX-License-Identifier: GPL-3.0-or-later
// Phân quyền theo vai trò (BR-43, docs/02-dac-ta.md mục 8): bảng quyền trong mã khớp đặc tả,
// máy chủ chặn đúng từng quyền cho từng vai trò, thợ grooming chỉ làm phiếu của mình.
import fs from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { permissionsOf, SYSTEM_ROLES, type OrderDto, type Permission, type SystemRole } from '@petcare/shared';
import { Client, makeApp, setupOwner, type TestApp } from './helpers.ts';

const clock = Date.parse('2026-12-16T03:00:00Z');
let n = 0;
const key = () => `role-key-${++n}-${Math.random().toString(36).slice(2)}`;
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

/** Đọc bảng mục 8 của đặc tả: vai trò → các quyền có dấu ✓. */
function specMatrix(): Record<SystemRole, Set<Permission>> {
  const md = fs.readFileSync(new URL('../docs/02-dac-ta.md', import.meta.url), 'utf8');
  const sec = md.split(/^## 8\./m)[1]!.split(/^## /m)[0]!;
  const cols: SystemRole[] = ['owner', 'manager', 'cashier', 'groomer', 'caretaker'];
  const out = Object.fromEntries(cols.map((r) => [r, new Set<Permission>()])) as Record<SystemRole, Set<Permission>>;
  for (const line of sec.split(/\r?\n/)) {
    if (!line.startsWith('|') || line.includes('---') || line.includes('| Quyền |')) continue;
    const cells = line.split('|').slice(1, -1).map((c) => c.trim());
    const perms = [...cells[0]!.matchAll(/`([a-z_.]+)`/g)].map((m) => m[1] as Permission);
    if (cells[0]!.includes('cài đặt')) perms.push('settings.manage');
    if (cells[0]!.includes('tài khoản')) perms.push('users.manage');
    cols.forEach((r, i) => {
      if (cells[i + 1]!.startsWith('✓')) for (const p of perms) out[r].add(p);
    });
  }
  return out;
}

describe('Phân quyền theo vai trò (đặc tả mục 8)', () => {
  let t: TestApp;
  const as = {} as Record<SystemRole, Client>;
  let groomer2: Client;
  let staffA: string;
  let staffB: string;
  let petId: string;
  let bath: string;

  beforeAll(async () => {
    t = await makeApp(() => clock);
    as.owner = await setupOwner(t.app);
    await as.owner.ok('PUT', '/shop', { name: 'Pet Spa 68', timezone: 'Asia/Ho_Chi_Minh' });
    const accounts: [string, SystemRole][] = [
      ['quanly', 'manager'],
      ['letan', 'cashier'],
      ['thoan', 'groomer'],
      ['thobinh', 'groomer'],
      ['chamsoc', 'caretaker'],
    ];
    for (const [username, role] of accounts) await as.owner.ok('POST', '/users', { username, fullName: username, role, password: 'matkhau123' });
    for (const [username, role] of accounts.filter(([u]) => u !== 'thobinh')) {
      as[role] = new Client(t.app);
      await as[role].login(username, 'matkhau123');
    }
    groomer2 = new Client(t.app);
    await groomer2.login('thobinh', 'matkhau123');
    const users = await as.owner.ok<{ id: string; username: string }[]>('GET', '/users');
    staffA = (await as.owner.ok('POST', '/staff', { name: 'Thợ An', userId: users.find((u) => u.username === 'thoan')!.id })).id;
    staffB = (await as.owner.ok('POST', '/staff', { name: 'Thợ Bình', userId: users.find((u) => u.username === 'thobinh')!.id })).id;
    bath = (await as.owner.ok('POST', '/services', { name: 'Tắm sấy', kind: 'groom', price: 150000, minutes: 45, commissionKind: 'percent', commissionValue: 20 })).id;
    const c = await as.cashier.ok('POST', '/customers', { name: 'Chị Lan', phone: '0901234567' });
    petId = (await as.cashier.ok('POST', '/pets', { customerId: c.id, name: 'Lucky', species: 'dog', weightG: 8000 })).id;
    await as.cashier.ok('POST', `/pets/${petId}/vaccinations`, { vaccine: 'Dại', givenDay: '2026-06-01', expiresDay: '2027-06-01' });
    await as.cashier.ok('POST', `/pets/${petId}/vaccinations`, { vaccine: 'Đa giá', givenDay: '2026-06-01', expiresDay: '2027-06-01' });
  });
  afterAll(async () => {
    await t.app.close();
  });

  it('BR-43: bảng quyền trong mã (roles.ts) đúng bảng mục 8 của đặc tả', () => {
    const spec = specMatrix();
    for (const r of SYSTEM_ROLES) expect([...permissionsOf(r)].sort(), r).toEqual([...spec[r]].sort());
  });

  it('BR-43: máy chủ cho/chặn từng quyền đúng từng vai trò', async () => {
    const spec = specMatrix();
    const date = '2026-12-16';
    // Mỗi quyền một thao tác đại diện; mã giả "khong-co" để thao tác không đổi dữ liệu (được phép → 200/404, bị chặn → 403).
    const probes: Record<Permission, (c: Client) => Promise<{ statusCode: number }>> = {
      'pet.view': (c) => c.req('GET', '/customers'),
      'pet.manage': (c) => c.req('PUT', '/customers/khong-co', { name: 'X', phone: '' }),
      'groom.book': (c) => c.req('POST', '/groom/khong-co/checkin', {}),
      'groom.work': (c) => c.req('POST', '/groom/khong-co/advance', { from: 'checked_in' }),
      'stay.manage': (c) => c.req('POST', '/stays/khong-co/checkin'),
      'stay.care': (c) => c.req('POST', '/stays/khong-co/logs', { clientKey: key(), kind: 'note', note: 'Ăn tốt' }),
      'order.pay': (c) => c.req('POST', '/orders/khong-co/pay', { clientKey: key(), kind: 'payment', amount: 1000 }),
      'order.price': (c) => c.req('POST', '/orders/khong-co/discount', { discount: 0 }),
      'order.cancel': (c) => c.req('POST', '/orders/khong-co/adjust', { clientKey: key(), amount: 1000, reason: 'Thử' }),
      'product.manage': (c) => c.req('GET', '/products/khong-co/moves'),
      'cash.manage': (c) => c.req('GET', `/cash?day=${date}`),
      'payroll.view_all': (c) => c.req('GET', '/payroll/periods'),
      'payroll.manage': (c) => c.req('GET', '/staff-salaries'),
      'payroll.close': (c) => c.req('POST', '/payroll/periods/khong-co/reopen', { reason: 'Thử' }),
      'report.view': (c) => c.req('GET', `/reports?from=${date}&to=${date}`),
      'catalog.manage': (c) => c.req('GET', `/staff/${staffA}/rates`),
      'settings.manage': async (c) => c.req('PUT', '/policy', (await as.owner.ok('GET', '/policy')) as object),
      'users.manage': (c) => c.req('GET', '/users'),
    };
    const wrong: string[] = [];
    for (const role of SYSTEM_ROLES)
      for (const [perm, probe] of Object.entries(probes) as [Permission, (c: Client) => Promise<{ statusCode: number }>][]) {
        const code = (await probe(as[role])).statusCode;
        const allowed = spec[role].has(perm);
        if (allowed ? code === 403 || code >= 500 || code === 422 : code !== 403) wrong.push(`${role} ${perm}: ${code}`);
      }
    expect(wrong).toEqual([]);
  });

  it('Màn Hôm nay: số tiền chỉ gửi cho vai trò có màn Phiếu (order.pay) / Thu chi (cash.manage)', async () => {
    const spec = specMatrix();
    for (const role of SYSTEM_ROLES) {
      const d = await as[role].ok('GET', '/today');
      expect(d.revenue === null, `${role} revenue`).toBe(!spec[role].has('order.pay'));
      expect(d.collected === null, `${role} collected`).toBe(!spec[role].has('cash.manage'));
      expect(typeof d.groomOpen).toBe('number');
    }
  });

  it('Đặc tả mục 8: thợ grooming chỉ làm phiếu của mình (công đoạn, phát sinh, sự cố, ảnh)', async () => {
    expect((await as.groomer.ok('GET', '/auth/me')).staffId).toBe(staffA);
    expect((await as.caretaker.ok('GET', '/auth/me')).staffId).toBeNull();
    const book = async (groomerId: string | null) => {
      const o = await as.cashier.ok<OrderDto>('POST', '/groom', { clientKey: key(), petId, scheduledAt: clock + n * 3_600_000, serviceIds: [bath], groomerId });
      return as.cashier.ok<OrderDto>('POST', `/groom/${o.id}/checkin`, {});
    };
    const work = (c: Client, id: string) => ({
      line: () => c.req('POST', `/orders/${id}/lines`, { clientKey: key(), kind: 'surcharge', name: 'Gỡ rối lông', price: 20000 }),
      incident: () => c.req('POST', `/orders/${id}/incidents`, { clientKey: key(), note: 'Trầy nhẹ ở chân' }),
      photo: () => c.req('POST', `/orders/${id}/photos`, { kind: 'in', data: PNG }),
      advance: (from: string) => c.req('POST', `/groom/${id}/advance`, { from }),
    });

    const mine = await book(staffA);
    // thợ khác: mọi thao tác trên phiếu của thợ An bị chặn
    const other = work(groomer2, mine.id);
    for (const r of [await other.line(), await other.incident(), await other.photo(), await other.advance('checked_in')]) expect(r.statusCode).toBe(403);
    // thợ An làm được phiếu của mình
    const me = work(as.groomer, mine.id);
    for (const r of [await me.line(), await me.incident(), await me.photo(), await me.advance('checked_in')]) expect(r.statusCode).toBe(200);

    // phiếu chưa phân thợ: thợ không tự ghi; lễ tân, quản lý ghi được
    const free = await book(null);
    expect((await work(as.groomer, free.id).incident()).statusCode).toBe(403);
    expect((await work(as.cashier, free.id).incident()).statusCode).toBe(200);
    expect((await work(as.manager, free.id).line()).statusCode).toBe(200);

    // phiếu của thợ Bình: thợ Bình làm được, thợ An thì không
    const b = await book(staffB);
    expect((await work(groomer2, b.id).photo()).statusCode).toBe(200);
    expect((await work(as.groomer, b.id).line()).statusCode).toBe(403);
    // nhân viên chăm sóc không có groom.work
    expect((await work(as.caretaker, b.id).incident()).statusCode).toBe(403);
  });
});
