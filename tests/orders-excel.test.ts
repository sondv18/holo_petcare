// SPDX-License-Identifier: GPL-3.0-or-later
// Excel phiếu (grooming, lưu trú, bán hàng) hằng ngày: tùy chọn trong Cài đặt, mặc định bật, giữ 5 bản gần nhất.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { randomBytes, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import type { FastifyInstance } from 'fastify';
import { Db } from '../apps/server/src/db/database.ts';
import { AppContext } from '../apps/server/src/core/context.ts';
import { buildApp } from '../apps/server/src/http/app.ts';
import { exportOrdersExcel, ordersExcelDir, runDailyOrdersExcel } from '../apps/server/src/app/ordersExcel.ts';
import { Client, setupOwner } from './helpers.ts';

// exceljs là phụ thuộc của apps/server, nạp từ đó để đọc lại file đã xuất.
const ExcelJS = createRequire(new URL('../apps/server/package.json', import.meta.url))('exceljs') as typeof import('exceljs');
const DAY = 86_400_000;
let dir: string;
let app: FastifyInstance;
let ctx: AppContext;
let owner: Client;
let clock = 0;
const key = () => randomUUID();

beforeEach(async () => {
  delete process.env.PC_BACKUP_DIR;
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pc-xl-'));
  clock = Date.UTC(2026, 11, 15, 2, 0, 0); // 9:00 sáng 15/12 giờ Việt Nam
  const db = new Db(':memory:');
  db.migrate();
  ctx = new AppContext(db, { dataDir: dir, version: 'test', masterKey: randomBytes(32), now: () => clock });
  app = await buildApp(ctx);
  owner = await setupOwner(app);
  await owner.ok('PUT', '/shop', { name: 'Pet Spa Thử', timezone: 'Asia/Ho_Chi_Minh' });
});
afterEach(async () => {
  await app.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

/** Một phiếu bán 2 túi hạt (500.000, trả tiền mặt); một lịch grooming đặt cọc 50.000 rồi khách không đến (giữ cọc). */
async function dayWork() {
  const food = (await owner.ok('POST', '/products', { name: 'Hạt Royal 1kg', price: 250000, cost: 180000 })).id;
  await owner.ok('POST', '/stock', { productId: food, kind: 'in', qty: 5 });
  const a = await owner.ok('POST', '/retail', { clientKey: key(), lines: [{ productId: food, qty: 2 }], payments: [{ method: 'cash', amount: 500000 }] });
  const bath = (await owner.ok('POST', '/services', { name: 'Tắm sấy', kind: 'groom', price: 150000, minutes: 45, commissionKind: 'percent', commissionValue: 20 })).id;
  const c = await owner.ok('POST', '/customers', { name: 'Chị Lan', phone: '0901234567' });
  const pet = await owner.ok('POST', '/pets', { customerId: c.id, name: 'Lucky', species: 'dog', weightG: 8000 });
  await owner.ok('POST', `/pets/${pet.id}/vaccinations`, { vaccine: 'Dại', givenDay: '2026-06-01', expiresDay: '2027-06-01' });
  await owner.ok('POST', `/pets/${pet.id}/vaccinations`, { vaccine: 'Đa giá', givenDay: '2026-06-01', expiresDay: '2027-06-01' });
  const b = await owner.ok('POST', '/groom', { clientKey: key(), petId: pet.id, scheduledAt: clock + 3 * 3_600_000, serviceIds: [bath] });
  await owner.ok('POST', `/orders/${b.id}/pay`, { clientKey: key(), kind: 'deposit', method: 'transfer', amount: 50000 });
  await owner.ok('POST', `/orders/${b.id}/cancel`, { reason: 'Khách không đến', refund: false, noShow: true });
  return { a, b };
}

describe('Excel đơn hàng hằng ngày', () => {
  it('mặc định bật; hôm nay chưa xuất, qua ngày thì xuất đúng 1 file có phiếu, dòng hàng, thu tiền; chạy lại không trùng', async () => {
    expect((await owner.ok('GET', '/admin/orders-excel')).enabled).toBe(true);
    const { a } = await dayWork();
    expect(await runDailyOrdersExcel(ctx)).toEqual([]); // ngày đang làm chưa xuất
    clock += DAY;
    expect(await runDailyOrdersExcel(ctx)).toEqual(['DonHang_2026-12-15.xlsx']);
    expect(await runDailyOrdersExcel(ctx)).toEqual([]);

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(path.join(ordersExcelDir(ctx), 'DonHang_2026-12-15.xlsx'));
    const orders = wb.getWorksheet('Phiếu')!;
    expect(orders.rowCount).toBe(3);
    const r1 = orders.getRow(2);
    expect(r1.getCell(1).value).toBe(a.code);
    expect(r1.getCell(2).value).toBe('09:00 15/12/2026');
    expect(r1.getCell(3).value).toBe('Tạo phiếu, Hoàn tất, Thu/hoàn tiền');
    expect(r1.getCell(4).value).toBe('Bán hàng');
    expect(r1.getCell(11).value).toBe(500000); // Tổng tiền
    expect(r1.getCell(11).numFmt).toBe('#,##0');
    expect(r1.getCell(12).value).toBe(500000); // Thu trong ngày
    const r2 = orders.getRow(3);
    expect(r2.getCell(3).value).toBe('Tạo phiếu, Không đến, Thu/hoàn tiền');
    expect(r2.getCell(5).value).toBe('Không đến');
    expect(r2.getCell(14).value).toBe(50000); // Giữ cọc
    expect(r2.getCell(16).value).toBe('Lý do hủy: Khách không đến');
    const lines = wb.getWorksheet('Dịch vụ & hàng')!;
    expect(lines.rowCount).toBe(3);
    expect(lines.getRow(2).getCell(3).value).toBe('Hạt Royal 1kg');
    expect(lines.getRow(2).getCell(4).value).toBe(2);
    const pays = wb.getWorksheet('Thu tiền')!;
    expect(pays.rowCount).toBe(3);
    expect(pays.getRow(2).getCell(4).value).toBe('Tiền mặt');
    expect(pays.getRow(2).getCell(5).value).toBe(500000);
    expect(pays.getRow(3).getCell(3).value).toBe('Đặt cọc');
    expect(pays.getRow(3).getCell(4).value).toBe('Chuyển khoản');
  });

  it('API liệt kê và tải về; thu ngân không có quyền; tên file lạ bị chặn', async () => {
    await dayWork();
    clock += DAY;
    await runDailyOrdersExcel(ctx);
    owner = new Client(app);
    await owner.login('owner', 'owner12345');
    const list = await owner.ok('GET', '/admin/orders-excel');
    expect(list.keep).toBe(5);
    expect(list.items.map((f: any) => f.name)).toEqual(['DonHang_2026-12-15.xlsx']);
    const dl = await owner.req('GET', '/admin/orders-excel/DonHang_2026-12-15.xlsx/download');
    expect(dl.statusCode).toBe(200);
    expect(dl.headers['content-type']).toContain('spreadsheetml');
    expect((await owner.req('GET', '/admin/orders-excel/..%2Fpetcare.db/download')).statusCode).toBe(422);
    expect((await owner.req('GET', '/admin/orders-excel/DonHang_2026-12-01.xlsx/download')).statusCode).toBe(404);
    await owner.ok('POST', '/users', { username: 'thungan', fullName: 'Thu Ngân', role: 'cashier', password: 'matkhau123' });
    const cashier = new Client(app);
    await cashier.login('thungan', 'matkhau123');
    expect((await cashier.req('GET', '/admin/orders-excel')).statusCode).toBe(403);
    expect((await cashier.req('GET', '/admin/orders-excel/DonHang_2026-12-15.xlsx/download')).statusCode).toBe(403);
    expect((await cashier.req('PUT', '/admin/orders-excel', { enabled: false })).statusCode).toBe(403);
  });

  it('giữ 5 bản gần nhất, không xóa file khác; máy tắt nhiều ngày thì xuất bù tối đa 5 ngày', async () => {
    await dayWork();
    const xl = ordersExcelDir(ctx);
    for (let d = 1; d <= 6; d++) fs.writeFileSync(path.join(xl, `DonHang_2026-12-0${d}.xlsx`), 'x');
    fs.writeFileSync(path.join(xl, 'ghi-chu.txt'), 'không phải file Excel đơn, không được xóa');
    expect(await exportOrdersExcel(ctx, '2026-12-15')).toBe('DonHang_2026-12-15.xlsx');
    const kept = fs.readdirSync(xl).filter((f) => f.startsWith('DonHang_')).sort();
    expect(kept).toEqual(['DonHang_2026-12-03.xlsx', 'DonHang_2026-12-04.xlsx', 'DonHang_2026-12-05.xlsx', 'DonHang_2026-12-06.xlsx', 'DonHang_2026-12-15.xlsx']);
    expect(fs.existsSync(path.join(xl, 'ghi-chu.txt'))).toBe(true);
    // Tắt máy 10 ngày: chỉ xét 5 ngày gần nhất (đều không có phiếu nên không tạo file), không xuất trùng lần sau
    clock += 10 * DAY;
    expect(await runDailyOrdersExcel(ctx)).toEqual([]);
    expect(ctx.getMeta('orders_excel_last_day')).toBe('2026-12-24');
  });

  it('ngày không có phiếu không tạo file; tắt tùy chọn thì không xuất', async () => {
    expect(await exportOrdersExcel(ctx, '2026-12-15')).toBeNull();
    expect((await owner.ok('PUT', '/admin/orders-excel', { enabled: false })).enabled).toBe(false);
    expect((await owner.ok('GET', '/admin/orders-excel')).enabled).toBe(false);
    await dayWork();
    clock += DAY;
    expect(await runDailyOrdersExcel(ctx)).toEqual([]);
    expect(fs.readdirSync(ordersExcelDir(ctx))).toEqual([]);
  });
});
