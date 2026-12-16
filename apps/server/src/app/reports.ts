// SPDX-License-Identifier: GPL-3.0-or-later
// Báo cáo theo khoảng ngày (ngày, tuần, tháng) và xuất Excel cho báo cáo, bảng tiền công.
import ExcelJS from 'exceljs';
import { addDays, daysBetween, ORDER_KINDS, ORDER_KIND_LABELS, PAY_METHODS, PAY_METHOD_LABELS, STATUS_LABELS, translate, type Lang, type OrderDto, type OrderKind, type PayMethod, type ReportDto } from '@petcare/shared';
import type { Actor, AppContext } from '../core/context.ts';
import type { Row } from '../db/database.ts';
import { requirePerm } from './perm.ts';
import { payroll } from './payroll.ts';
import { getShop, shopDay } from './shop.ts';

export function report(ctx: AppContext, actor: Actor, from: string, to: string): ReportDto {
  requirePerm(actor, 'report.view');
  const q = (sql: string, ...p: (string | number)[]) => ctx.db.all<Row>(sql, ...p);
  const one = (sql: string, ...p: (string | number)[]) => ctx.db.get<Row>(sql, ...p)!;
  // BR-60: doanh thu ghi nhận theo ngày chốt phiếu; cọc giữ lại khi hủy tính vào ngày hủy; điều chỉnh trừ vào ngày điều chỉnh
  const done = "o.status = 'done' AND o.closed_day >= ? AND o.closed_day <= ?";
  const tot = one(`SELECT COUNT(*) AS n, COALESCE(SUM(subtotal),0) AS subtotal, COALESCE(SUM(discount),0) AS discount, COALESCE(SUM(total),0) AS total FROM orders o WHERE ${done}`, from, to);
  const cancelled = one("SELECT COUNT(*) AS n FROM orders WHERE status IN ('cancelled','no_show') AND day >= ? AND day <= ?", from, to).n as number;
  const forfeit = one("SELECT COALESCE(SUM(forfeit),0) AS s FROM orders WHERE status IN ('cancelled','no_show') AND closed_day >= ? AND closed_day <= ?", from, to).s as number;
  const adjusted = one('SELECT COALESCE(SUM(amount),0) AS s FROM adjustments WHERE day >= ? AND day <= ?', from, to).s as number;
  const byKind = Object.fromEntries(ORDER_KINDS.map((k) => [k, { orders: 0, revenue: 0 }])) as ReportDto['byKind'];
  for (const r of q(`SELECT kind, COUNT(*) AS n, SUM(total) AS s FROM orders o WHERE ${done} GROUP BY kind`, from, to)) byKind[r.kind as OrderKind] = { orders: r.n, revenue: r.s };
  const byMethod = Object.fromEntries(PAY_METHODS.map((m) => [m, 0])) as Record<PayMethod, number>;
  for (const r of q("SELECT method, SUM(CASE WHEN kind = 'refund' THEN -amount ELSE amount END) AS s FROM payments WHERE day >= ? AND day <= ? GROUP BY method", from, to))
    byMethod[r.method as PayMethod] = r.s;
  const dayMap = new Map<string, { day: string; orders: number; revenue: number }>();
  for (const r of q(`SELECT o.closed_day AS day, COUNT(*) AS n, SUM(o.total) AS s FROM orders o WHERE ${done} GROUP BY o.closed_day`, from, to))
    dayMap.set(r.day, { day: r.day, orders: r.n, revenue: r.s });
  for (const r of q("SELECT closed_day AS day, SUM(forfeit) AS s FROM orders WHERE forfeit > 0 AND closed_day >= ? AND closed_day <= ? GROUP BY closed_day", from, to)) {
    const d = dayMap.get(r.day) ?? { day: r.day, orders: 0, revenue: 0 };
    d.revenue += r.s;
    dayMap.set(r.day, d);
  }
  for (const r of q('SELECT day, SUM(amount) AS s FROM adjustments WHERE day >= ? AND day <= ? GROUP BY day', from, to)) {
    const d = dayMap.get(r.day) ?? { day: r.day, orders: 0, revenue: 0 };
    d.revenue -= r.s;
    dayMap.set(r.day, d);
  }
  const byDay = [...dayMap.values()].sort((a, b) => a.day.localeCompare(b.day));
  const pay = payroll(ctx, actor, from, to);
  const byStaff = pay.rows
    .filter((r) => r.jobs || r.revenue)
    .map((r) => ({ staffId: r.staffId, name: r.name, jobs: r.jobs, revenue: r.revenue, commission: r.commission }))
    .sort((a, b) => b.revenue - a.revenue);
  const linesBy = (kind: string) =>
    q(
      `SELECT l.name, SUM(l.qty) AS qty, SUM(l.amount - l.discount_share) AS amount FROM order_lines l JOIN orders o ON o.id = l.order_id
       WHERE ${done} AND l.kind = ? AND l.approval IN ('none','approved') GROUP BY l.name ORDER BY amount DESC LIMIT 30`,
      from,
      to,
      kind,
    ).map((r) => ({ name: r.name as string, qty: r.qty as number, amount: r.amount as number }));
  // BR-61: công suất chuồng
  const kennels = one('SELECT COUNT(*) AS n FROM kennels WHERE active = 1').n as number;
  const nDays = daysBetween(from, to) + 1;
  let usedNights = 0;
  for (const r of q(
    "SELECT st.start_day AS s, CASE WHEN o.status = 'done' THEN st.end_day WHEN st.end_day > ? THEN st.end_day ELSE ? END AS e FROM stays st JOIN orders o ON o.id = st.order_id WHERE o.status IN ('done','checked_in')",
    addDays(shopDay(ctx), 1),
    addDays(shopDay(ctx), 1),
  )) {
    const a = r.s > from ? r.s : from;
    const b = r.e < addDays(to, 1) ? r.e : addDays(to, 1);
    if (a < b) usedNights += daysBetween(a, b);
  }
  const capacityNights = kennels * nDays;
  const cash = q('SELECT kind, category, SUM(amount) AS amount FROM cash_entries WHERE deleted_at IS NULL AND day >= ? AND day <= ? GROUP BY kind, category ORDER BY kind, amount DESC', from, to).map((r) => ({
    kind: r.kind as 'in' | 'out',
    category: r.category as string,
    amount: r.amount as number,
  }));
  const cashIn = cash.filter((c) => c.kind === 'in').reduce((a, c) => a + c.amount, 0);
  const cashOut = cash.filter((c) => c.kind === 'out').reduce((a, c) => a + c.amount, 0);
  const newCustomers = one(`SELECT COUNT(*) AS n FROM customers c WHERE (SELECT MIN(o.closed_day) FROM orders o WHERE o.customer_id = c.id AND o.status = 'done') BETWEEN ? AND ?`, from, to)
    .n as number;
  const revenue = (tot.total as number) + forfeit - adjusted;
  return {
    from,
    to,
    orders: tot.n,
    cancelled,
    subtotal: tot.subtotal,
    discount: tot.discount,
    revenue,
    forfeit,
    adjusted,
    byKind,
    byMethod,
    byDay,
    byStaff,
    services: linesBy('service'),
    products: linesBy('product'),
    kennel: { usedNights, capacityNights, rate: capacityNights ? Math.round((usedNights * 1000) / capacityNights) / 10 : 0 },
    cash,
    cashIn,
    cashOut,
    commission: pay.total.commission,
    profit: revenue + cashIn - cashOut,
    newCustomers,
  };
}

// ---------- Excel
const MONEY = '#,##0';

function sheet(wb: ExcelJS.Workbook, name: string, title: string, head: string[], rows: (string | number)[][], moneyCols: number[]) {
  const ws = wb.addWorksheet(name.slice(0, 31));
  ws.addRow([title]).font = { bold: true, size: 13 };
  ws.addRow([]);
  const h = ws.addRow(head);
  h.font = { bold: true };
  h.eachCell((c) => {
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
  });
  for (const r of rows) ws.addRow(r);
  ws.columns.forEach((c, i) => {
    c.width = i === 0 ? 24 : 15;
    if (moneyCols.includes(i)) c.numFmt = MONEY;
  });
  return ws;
}

export async function reportXlsx(ctx: AppContext, actor: Actor, from: string, to: string, lang: Lang): Promise<Buffer> {
  const r = report(ctx, actor, from, to);
  const tr = (s: string) => translate(lang, s);
  const shop = getShop(ctx).name;
  const range = `${shop} · ${from} → ${to}`;
  const wb = new ExcelJS.Workbook();
  sheet(
    wb,
    tr('Tổng quan'),
    `${tr('Báo cáo')} ${range}`,
    [tr('Chỉ tiêu'), tr('Giá trị')],
    [
      [tr('Số phiếu'), r.orders],
      [tr('Phiếu đã hủy'), r.cancelled],
      [tr('Tiền hàng và dịch vụ'), r.subtotal],
      [tr('Giảm giá'), r.discount],
      [tr('Cọc giữ lại khi hủy'), r.forfeit],
      [tr('Điều chỉnh trả khách'), r.adjusted],
      [tr('Doanh thu'), r.revenue],
      ...ORDER_KINDS.map((k) => [tr(ORDER_KIND_LABELS[k]), r.byKind[k].revenue] as [string, number]),
      [tr('Công suất chuồng (%)'), r.kennel.rate],
      ...PAY_METHODS.map((m) => [tr(PAY_METHOD_LABELS[m]), r.byMethod[m]] as [string, number]),
      [tr('Thu khác'), r.cashIn],
      [tr('Chi'), r.cashOut],
      [tr('Lãi lỗ'), r.profit],
      [tr('Hoa hồng thợ'), r.commission],
      [tr('Chủ nuôi mới'), r.newCustomers],
    ],
    [1],
  );
  sheet(wb, tr('Theo ngày'), range, [tr('Ngày'), tr('Số phiếu'), tr('Doanh thu')], r.byDay.map((d) => [d.day, d.orders, d.revenue]), [2]);
  sheet(wb, tr('Theo thợ'), range, [tr('Thợ'), tr('Số phiếu'), tr('Doanh thu'), tr('Hoa hồng')], r.byStaff.map((s) => [s.name, s.jobs, s.revenue, s.commission]), [2, 3]);
  sheet(wb, tr('Dịch vụ'), range, [tr('Dịch vụ'), tr('Số lượng'), tr('Doanh thu')], r.services.map((s) => [s.name, s.qty, s.amount]), [2]);
  sheet(wb, tr('Hàng bán'), range, [tr('Hàng'), tr('Số lượng'), tr('Doanh thu')], r.products.map((s) => [s.name, s.qty, s.amount]), [2]);
  sheet(wb, tr('Thu chi'), range, [tr('Nhóm'), tr('Loại'), tr('Số tiền')], r.cash.map((c) => [c.category, tr(c.kind === 'in' ? 'Thu' : 'Chi'), c.amount]), [2]);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export async function payrollXlsx(ctx: AppContext, actor: Actor, from: string, to: string, lang: Lang): Promise<Buffer> {
  const p = payroll(ctx, actor, from, to);
  const tr = (s: string) => translate(lang, s);
  const wb = new ExcelJS.Workbook();
  const head = [tr('Nhân viên'), tr('Số phiếu'), tr('Doanh thu'), tr('Hoa hồng'), tr('Thưởng'), tr('Lương cứng'), tr('Phạt'), tr('Tạm ứng'), tr('Còn nhận')];
  const line = (n: string, r: Omit<(typeof p.rows)[number], 'staffId' | 'name'>) => [n, r.jobs, r.revenue, r.commission, r.bonus, r.salary, r.penalty, r.advance, r.net];
  const ws = sheet(wb, tr('Tiền công'), `${tr('Bảng tiền công')} ${getShop(ctx).name} · ${from} → ${to}`, head, [...p.rows.map((r) => line(r.name, r)), line(tr('Tổng'), p.total)], [2, 3, 4, 5, 6, 7, 8]);
  ws.lastRow!.font = { bold: true };
  sheet(
    wb,
    tr('Khoản điều chỉnh'),
    `${from} → ${to}`,
    [tr('Ngày'), tr('Nhân viên'), tr('Loại'), tr('Số tiền'), tr('Ghi chú')],
    p.items.map((i) => [i.day, i.staffName, tr({ bonus: 'Thưởng', penalty: 'Phạt', advance: 'Tạm ứng', salary: 'Lương cứng' }[i.kind]), i.amount, i.note]),
    [3],
  );
  return Buffer.from(await wb.xlsx.writeBuffer());
}

/** BR-42: xuất danh sách phiếu đang lọc ra Excel. */
export async function ordersXlsx(ctx: AppContext, orders: OrderDto[], lang: Lang): Promise<Buffer> {
  const tr = (s: string) => translate(lang, s);
  const wb = new ExcelJS.Workbook();
  sheet(
    wb,
    tr('Phiếu'),
    `${tr('Danh sách phiếu')} · ${getShop(ctx).name}`,
    [tr('Mã phiếu'), tr('Loại'), tr('Trạng thái'), tr('Ngày tạo'), tr('Thú cưng'), tr('Chủ nuôi'), tr('Số điện thoại'), tr('Tổng tiền'), tr('Giảm giá'), tr('Đã thu'), tr('Còn phải thu')],
    orders.map((o) => [
      o.code,
      tr(ORDER_KIND_LABELS[o.kind]),
      tr(STATUS_LABELS[o.status]),
      o.day,
      o.petName ?? '',
      o.customerName ?? '',
      o.customerPhone ?? '',
      o.total,
      o.discount,
      o.paid,
      o.due,
    ]),
    [7, 8, 9, 10],
  );
  return Buffer.from(await wb.xlsx.writeBuffer());
}
