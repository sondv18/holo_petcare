// SPDX-License-Identifier: GPL-3.0-or-later
// Phiếu chung cho grooming, lưu trú, bán hàng: tính tiền, giảm giá, thu cọc/thu/hoàn, chốt, hủy, điều chỉnh,
// phát sinh chờ chủ đồng ý, sự cố, ảnh, tìm kiếm (docs/02-dac-ta.md mục 3–4).
import type { z } from 'zod';
import {
  lineCommission,
  PAY_METHODS,
  roleCan,
  splitDiscount,
  stayDays,
  type AckInput,
  type AdjustInput,
  type ApproveInput,
  type CancelInput,
  type CloseInput,
  type DiscountInput,
  type ExtraInput,
  type IncidentInput,
  type OrderDto,
  type OrderKind,
  type OrderStatus,
  type PayInput,
  type RetailInput,
} from '@petcare/shared';
import type { Actor, AppContext } from '../core/context.ts';
import type { Row } from '../db/database.ts';
import { badRequest, conflict, forbidden, notFound } from '../core/errors.ts';
import { uuidv7 } from '../core/ids.ts';
import { assertOwnGroomJob, requirePerm } from './perm.ts';
import { shopDay } from './shop.ts';
import { assertOpen } from './payroll.ts';
import { moveStock } from './catalog.ts';
import { addPhoto } from './customers.ts';

export const OPEN = ['booked', 'checked_in', 'bathing', 'drying', 'trimming', 'checking', 'ready'];
const PREFIX: Record<OrderKind, string> = { groom: 'GR', stay: 'LT', retail: 'BH' };

/** Mã phiếu tăng theo ngày: GR-261216-001 (grooming), LT- (lưu trú), BH- (bán hàng). */
export function nextCode(ctx: AppContext, kind: OrderKind, day: string): string {
  const prefix = `${PREFIX[kind]}-${day.slice(2, 4)}${day.slice(5, 7)}${day.slice(8, 10)}-`;
  const last = ctx.db.get<Row>('SELECT code FROM orders WHERE code LIKE ? ORDER BY code DESC LIMIT 1', prefix + '%');
  const n = last ? Number(String(last.code).slice(prefix.length)) + 1 : 1;
  return prefix + String(n).padStart(3, '0');
}

export function orderRow(ctx: AppContext, id: string): Row {
  const r = ctx.db.get<Row>('SELECT * FROM orders WHERE id = ?', id);
  if (!r) throw notFound('Phiếu');
  return r;
}

export function event(ctx: AppContext, actor: Actor, orderId: string, kind: string, from: string | null, to: string | null, note = ''): void {
  ctx.db.run(
    'INSERT INTO order_events(id, order_id, kind, from_status, to_status, note, created_by, created_at) VALUES (?,?,?,?,?,?,?,?)',
    uuidv7(),
    orderId,
    kind,
    from,
    to,
    note,
    actor.userId,
    ctx.now(),
  );
}

/** BR-35: phiếu đã chốt hoặc đã hủy thì không sửa; điều chỉnh bằng chứng từ liên kết. */
export function assertEditable(o: Row): void {
  if (o.status === 'done') throw conflict('CLOSED', 'Phiếu đã chốt, chỉ điều chỉnh bằng chứng từ trả lại');
  if (o.status === 'cancelled' || o.status === 'no_show') throw conflict('CANCELLED', 'Phiếu đã hủy');
}

/** Đã thu = cọc + thu − hoàn. */
export function paidOf(ctx: AppContext, orderId: string): number {
  return ctx.db.get<Row>("SELECT COALESCE(SUM(CASE WHEN kind = 'refund' THEN -amount ELSE amount END), 0) AS s FROM payments WHERE order_id = ?", orderId)!.s as number;
}

/** Tính lại tiền phiếu: chỉ dòng tính tiền (không phải phát sinh chờ/từ chối), chia giảm giá, hoa hồng (BR-13, BR-30, BR-50). */
export function recalc(ctx: AppContext, orderId: string): void {
  const o = orderRow(ctx, orderId);
  const lines = ctx.db.all<Row>("SELECT * FROM order_lines WHERE order_id = ? ORDER BY sort, created_at", orderId);
  const bill = lines.filter((l) => l.approval === 'none' || l.approval === 'approved');
  const subtotal = bill.reduce((a, l) => a + (l.amount as number), 0);
  let discount = o.discount as number;
  if (discount > subtotal) discount = subtotal;
  const shares = splitDiscount(
    bill.map((l) => l.amount as number),
    discount,
  );
  bill.forEach((l, i) => {
    let commission = 0;
    if (l.staff_id && l.kind === 'service' && l.ref_id) {
      const sv = ctx.db.get<Row>('SELECT commission_kind, commission_value FROM services WHERE id = ?', l.ref_id);
      const rate = ctx.db.get<Row>('SELECT kind, value FROM staff_service_rates WHERE staff_id = ? AND service_id = ?', l.staff_id, l.ref_id) ?? (sv ? { kind: sv.commission_kind, value: sv.commission_value } : null);
      if (rate) commission = lineCommission(rate.kind, rate.value, (l.amount as number) - shares[i]!, l.qty as number);
    }
    ctx.db.run('UPDATE order_lines SET discount_share = ?, commission = ? WHERE id = ?', shares[i]!, commission, l.id);
  });
  for (const l of lines.filter((x) => !bill.includes(x))) ctx.db.run('UPDATE order_lines SET discount_share = 0, commission = 0 WHERE id = ?', l.id);
  ctx.db.run('UPDATE orders SET subtotal = ?, discount = ?, total = ?, updated_at = ? WHERE id = ?', subtotal, discount, subtotal - discount, ctx.now(), orderId);
}

export function insertLine(
  ctx: AppContext,
  actor: Actor,
  orderId: string,
  l: { kind: string; refId: string | null; name: string; price: number; qty: number; minutes?: number; staffId?: string | null; approval?: string; clientKey?: string | null },
): string {
  const id = uuidv7();
  const sort = (ctx.db.get<Row>('SELECT COALESCE(MAX(sort), -1) + 1 AS n FROM order_lines WHERE order_id = ?', orderId)!.n as number) ?? 0;
  ctx.db.run(
    'INSERT INTO order_lines(id, order_id, kind, ref_id, name, price, qty, amount, minutes, staff_id, approval, client_key, created_by, created_at, sort) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
    id,
    orderId,
    l.kind,
    l.refId,
    l.name,
    l.price,
    l.qty,
    l.price * l.qty,
    l.minutes ?? 0,
    l.staffId ?? null,
    l.approval ?? 'none',
    l.clientKey ?? null,
    actor.userId,
    ctx.now(),
    sort,
  );
  return id;
}

// ---------- đọc
export function toDtos(ctx: AppContext, rows: Row[]): OrderDto[] {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id as string);
  const ph = ids.map(() => '?').join(',');
  const users = new Map(ctx.db.all<Row>('SELECT id, full_name FROM users').map((u) => [u.id as string, u.full_name as string]));
  const staff = new Map(ctx.db.all<Row>('SELECT id, name FROM staff').map((s) => [s.id as string, s.name as string]));
  const uname = (id: unknown) => (id ? (users.get(id as string) ?? null) : null);
  const lines = ctx.db.all<Row>(`SELECT * FROM order_lines WHERE order_id IN (${ph}) ORDER BY sort, created_at`, ...ids);
  const pays = ctx.db.all<Row>(`SELECT * FROM payments WHERE order_id IN (${ph}) ORDER BY created_at`, ...ids);
  const incs = ctx.db.all<Row>(`SELECT * FROM incidents WHERE order_id IN (${ph}) ORDER BY created_at`, ...ids);
  const evs = ctx.db.all<Row>(`SELECT * FROM order_events WHERE order_id IN (${ph}) ORDER BY created_at`, ...ids);
  const adjs = ctx.db.all<Row>(`SELECT * FROM adjustments WHERE order_id IN (${ph}) ORDER BY created_at`, ...ids);
  const photos = ctx.db.all<Row>(`SELECT id, owner_id, kind, created_at FROM photos WHERE owner_type = 'order' AND owner_id IN (${ph}) ORDER BY created_at`, ...ids);
  const grooms = new Map(ctx.db.all<Row>(`SELECT * FROM groom_jobs WHERE order_id IN (${ph})`, ...ids).map((g) => [g.order_id as string, g]));
  const stays = new Map(
    ctx.db.all<Row>(`SELECT s.*, k.name AS kennel_name FROM stays s JOIN kennels k ON k.id = s.kennel_id WHERE s.order_id IN (${ph})`, ...ids).map((s) => [s.order_id as string, s]),
  );
  const pets = new Map<string, Row>();
  const custs = new Map<string, Row>();
  for (const r of rows) {
    if (r.pet_id && !pets.has(r.pet_id)) pets.set(r.pet_id, ctx.db.get<Row>('SELECT * FROM pets WHERE id = ?', r.pet_id)!);
    if (r.customer_id && !custs.has(r.customer_id)) custs.set(r.customer_id, ctx.db.get<Row>('SELECT * FROM customers WHERE id = ?', r.customer_id)!);
  }
  return rows.map((r) => {
    const pet = r.pet_id ? pets.get(r.pet_id) : null;
    const cust = r.customer_id ? custs.get(r.customer_id) : null;
    const pp = pays.filter((p) => p.order_id === r.id);
    const paid = pp.reduce((a, p) => a + (p.kind === 'refund' ? -p.amount : p.amount), 0);
    const adjusted = adjs.filter((a) => a.order_id === r.id).reduce((a, x) => a + (x.amount as number), 0);
    const g = grooms.get(r.id);
    const s = stays.get(r.id);
    const isCancelled = r.status === 'cancelled' || r.status === 'no_show';
    return {
      id: r.id,
      code: r.code,
      kind: r.kind,
      status: r.status,
      day: r.day,
      customerId: r.customer_id,
      customerName: cust?.name ?? null,
      customerPhone: cust?.phone ?? null,
      petId: r.pet_id,
      petName: pet?.name ?? null,
      petSpecies: pet?.species ?? null,
      petBreed: pet?.breed ?? null,
      biteWarning: !!pet?.bite_warning,
      allergies: pet?.allergies ?? '',
      subtotal: r.subtotal,
      discount: r.discount,
      discountReason: r.discount_reason,
      total: r.total,
      paid,
      due: isCancelled ? 0 : r.total - adjusted - paid,
      forfeit: r.forfeit,
      adjusted,
      note: r.note,
      lines: lines
        .filter((l) => l.order_id === r.id)
        .map((l) => ({
          id: l.id,
          kind: l.kind,
          refId: l.ref_id,
          name: l.name,
          price: l.price,
          qty: l.qty,
          amount: l.amount,
          minutes: l.minutes,
          staffId: l.staff_id,
          staffName: l.staff_id ? (staff.get(l.staff_id) ?? null) : null,
          commission: l.commission,
          approval: l.approval,
          approvalNote: l.approval_note,
          billable: l.approval === 'none' || l.approval === 'approved',
        })),
      payments: pp.map((p) => ({ id: p.id, kind: p.kind, method: p.method, amount: p.amount, day: p.day, note: p.note, createdBy: uname(p.created_by), createdAt: p.created_at })),
      incidents: incs
        .filter((x) => x.order_id === r.id)
        .map((x) => ({ id: x.id, note: x.note, createdBy: uname(x.created_by), createdAt: x.created_at, ackAt: x.ack_at, ackNote: x.ack_note, ackBy: uname(x.ack_by) })),
      events: evs.filter((e) => e.order_id === r.id).map((e) => ({ kind: e.kind, fromStatus: e.from_status, toStatus: e.to_status, note: e.note, by: uname(e.created_by), at: e.created_at })),
      adjustments: adjs
        .filter((a) => a.order_id === r.id)
        .map((a) => ({ id: a.id, amount: a.amount, reason: a.reason, method: a.method, day: a.day, by: uname(a.created_by), at: a.created_at })),
      photos: photos.filter((p) => p.owner_id === r.id).map((p) => ({ id: p.id, kind: p.kind, createdAt: p.created_at })),
      groom: g
        ? {
            scheduledAt: g.scheduled_at,
            minutes: g.minutes,
            groomerId: g.groomer_id,
            groomerName: g.groomer_id ? (staff.get(g.groomer_id) ?? null) : null,
            weightG: g.weight_g,
            size: g.size,
            longCoat: !!g.long_coat,
            intakeNote: g.intake_note,
          }
        : null,
      stay: s
        ? {
            kennelId: s.kennel_id,
            kennelName: s.kennel_name,
            startDay: s.start_day,
            endDay: s.end_day,
            checkinAt: s.checkin_at,
            checkoutAt: s.checkout_at,
            dailyRate: s.daily_rate,
            feeding: s.feeding,
            days: stayDays(s.start_day, s.end_day),
          }
        : null,
      closedDay: r.closed_day,
      createdBy: uname(r.created_by),
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      cancelReason: r.cancel_reason,
    };
  });
}

export function getOrder(ctx: AppContext, actor: Actor, id: string): OrderDto {
  requirePerm(actor, 'pet.view');
  return toDtos(ctx, [orderRow(ctx, id)])[0]!;
}

export interface OrderFilter {
  q: string;
  kind: OrderKind | '';
  status: 'open' | 'done' | 'cancelled' | '';
  from: string;
  to: string;
}
/** BR-42: tìm theo mã phiếu, tên thú cưng, tên/số điện thoại chủ; lọc loại, trạng thái, khoảng ngày tạo. */
export function listOrders(ctx: AppContext, actor: Actor, f: OrderFilter, limit = 300): OrderDto[] {
  requirePerm(actor, 'pet.view');
  const where: string[] = ['1=1'];
  const params: (string | number)[] = [];
  if (f.kind) {
    where.push('o.kind = ?');
    params.push(f.kind);
  }
  if (f.status === 'open') where.push(`o.status IN (${OPEN.map((s) => `'${s}'`).join(',')})`);
  if (f.status === 'done') where.push("o.status = 'done'");
  if (f.status === 'cancelled') where.push("o.status IN ('cancelled','no_show')");
  if (f.from) {
    where.push('o.day >= ?');
    params.push(f.from);
  }
  if (f.to) {
    where.push('o.day <= ?');
    params.push(f.to);
  }
  const s = f.q.trim();
  if (s) {
    const digits = s.replace(/\D/g, '');
    where.push(`(o.code LIKE ? COLLATE NOCASE OR p.name LIKE ? COLLATE NOCASE OR c.name LIKE ? COLLATE NOCASE${digits.length >= 3 ? ' OR c.phone LIKE ?' : ''})`);
    params.push(`%${s}%`, `%${s}%`, `%${s}%`, ...(digits.length >= 3 ? [`%${digits}%`] : []));
  }
  const rows = ctx.db.all<Row>(
    `SELECT o.* FROM orders o LEFT JOIN pets p ON p.id = o.pet_id LEFT JOIN customers c ON c.id = o.customer_id WHERE ${where.join(' AND ')} ORDER BY o.created_at DESC LIMIT ${limit}`,
    ...params,
  );
  return toDtos(ctx, rows);
}

// ---------- tiền
function dedupPayment(ctx: AppContext, key: string): boolean {
  return !!ctx.db.get('SELECT 1 FROM payments WHERE client_key = ?', key);
}

export function insertPayment(ctx: AppContext, actor: Actor, orderId: string, kind: 'deposit' | 'payment' | 'refund', method: string, amount: number, note: string, key: string | null): void {
  ctx.db.run(
    'INSERT INTO payments(id, order_id, kind, method, amount, day, note, client_key, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
    uuidv7(),
    orderId,
    kind,
    method,
    amount,
    shopDay(ctx),
    note,
    key,
    actor.userId,
    ctx.now(),
  );
}

/** BR-31: thu cọc (trước khi chốt), thu tiền, hoàn tiền (không quá số đã thu). Bấm hai lần không ghi hai lần (BR-41). */
export function pay(ctx: AppContext, actor: Actor, id: string, i: z.infer<typeof PayInput>): OrderDto {
  requirePerm(actor, 'order.pay');
  if (dedupPayment(ctx, i.clientKey)) return getOrder(ctx, actor, id);
  ctx.db.tx(() => {
    const o = orderRow(ctx, id);
    assertEditable(o);
    const paid = paidOf(ctx, id);
    if (i.kind === 'refund' && i.amount > paid) throw badRequest('Số hoàn lớn hơn số đã thu');
    if (i.kind === 'payment' && paid + i.amount > (o.total as number)) throw badRequest('Thu vượt tổng phiếu, ghi phần dư là tiền cọc hoặc bớt số tiền');
    insertPayment(ctx, actor, id, i.kind, i.method, i.amount, i.note, i.clientKey);
    event(ctx, actor, id, i.kind, null, null, `${i.amount}`);
    ctx.audit(actor, 'order.' + i.kind, 'order', id, i);
  });
  ctx.notify('orders');
  return getOrder(ctx, actor, id);
}

/** BR-30: giảm giá cần quyền sửa giá và lý do; lưu người, thời điểm. */
export function setDiscount(ctx: AppContext, actor: Actor, id: string, i: z.infer<typeof DiscountInput>): OrderDto {
  requirePerm(actor, 'order.price');
  ctx.db.tx(() => {
    const o = orderRow(ctx, id);
    assertEditable(o);
    if (i.discount > 0 && !i.reason) throw badRequest('Nhập lý do giảm giá');
    if (i.discount > (o.subtotal as number)) throw badRequest('Giảm giá lớn hơn tiền phiếu');
    ctx.db.run('UPDATE orders SET discount = ?, discount_reason = ?, updated_by = ?, updated_at = ? WHERE id = ?', i.discount, i.reason, actor.userId, ctx.now(), id);
    recalc(ctx, id);
    event(ctx, actor, id, 'discount', null, null, `${o.discount} → ${i.discount}: ${i.reason}`);
    ctx.audit(actor, 'order.discount', 'order', id, { before: o.discount, ...i });
  });
  ctx.notify('orders');
  return getOrder(ctx, actor, id);
}

// ---------- phát sinh, sự cố, ảnh
/** BR-13: thêm dòng sau khi đã nhận thú là phát sinh, chờ chủ đồng ý mới tính tiền. Dòng thêm khi còn đặt lịch tính ngay. */
export function addExtra(ctx: AppContext, actor: Actor, id: string, i: z.infer<typeof ExtraInput>, quote: (o: Row, serviceId: string) => { name: string; price: number; minutes: number }): OrderDto {
  const o0 = orderRow(ctx, id);
  requirePerm(actor, o0.kind === 'stay' ? 'stay.care' : 'groom.work');
  assertOwnGroomJob(ctx, actor, id);
  if (ctx.db.get('SELECT 1 FROM order_lines WHERE client_key = ?', i.clientKey)) return getOrder(ctx, actor, id);
  ctx.db.tx(() => {
    const o = orderRow(ctx, id);
    assertEditable(o);
    let name = i.name;
    let base = 0;
    let minutes = 0;
    if (i.kind === 'service') {
      if (!i.refId) throw badRequest('Chọn dịch vụ');
      const q = quote(o, i.refId);
      name = q.name;
      base = q.price;
      minutes = q.minutes;
    } else if (i.kind === 'product') {
      const p = ctx.db.get<Row>('SELECT * FROM products WHERE id = ?', i.refId ?? '');
      if (!p) throw notFound('Hàng');
      if (!p.active) throw badRequest(`${p.name} đã ngừng bán`);
      if ((p.stock as number) < i.qty) throw conflict('OUT_OF_STOCK', `${p.name} chỉ còn ${p.stock}`);
      name = p.name;
      base = p.price;
    } else {
      if (!name) throw badRequest('Nhập tên phụ thu');
      if (i.price === undefined) throw badRequest('Nhập số tiền phụ thu');
      base = i.price;
    }
    const price = i.price ?? base;
    if (i.kind !== 'surcharge' && price !== base && !roleCan(actor.role, 'order.price')) throw forbidden('Bạn không có quyền sửa giá');
    let staffId = i.staffId ?? null;
    if (i.kind === 'service' && !staffId && o.kind === 'groom') staffId = (ctx.db.get<Row>('SELECT groomer_id FROM groom_jobs WHERE order_id = ?', id)?.groomer_id as string) ?? null;
    const approval = o.status === 'booked' ? 'none' : 'pending';
    insertLine(ctx, actor, id, { kind: i.kind, refId: i.refId ?? null, name, price, qty: i.qty, minutes, staffId, approval, clientKey: i.clientKey });
    recalc(ctx, id);
    event(ctx, actor, id, 'extra', null, null, `${name} × ${i.qty}`);
    ctx.audit(actor, 'order.extra', 'order', id, { ...i, name, price, approval });
  });
  ctx.notify('orders');
  return getOrder(ctx, actor, id);
}

export function approveLine(ctx: AppContext, actor: Actor, id: string, lineId: string, i: z.infer<typeof ApproveInput>): OrderDto {
  const o0 = orderRow(ctx, id);
  requirePerm(actor, o0.kind === 'stay' ? 'stay.manage' : 'groom.book');
  ctx.db.tx(() => {
    assertEditable(orderRow(ctx, id));
    const l = ctx.db.get<Row>('SELECT * FROM order_lines WHERE id = ? AND order_id = ?', lineId, id);
    if (!l) throw notFound('Dòng phiếu');
    if (l.approval !== 'pending') throw conflict('NOT_PENDING', 'Dòng này không chờ chủ xác nhận');
    ctx.db.run('UPDATE order_lines SET approval = ?, approval_note = ? WHERE id = ?', i.approve ? 'approved' : 'declined', i.note, lineId);
    recalc(ctx, id);
    event(ctx, actor, id, i.approve ? 'extra_approved' : 'extra_declined', null, null, `${l.name}: ${i.note}`);
    ctx.audit(actor, 'order.extra_approval', 'order', id, { lineId, ...i });
  });
  ctx.notify('orders');
  return getOrder(ctx, actor, id);
}

/** Bỏ một dòng khỏi phiếu chưa chốt (ghi lý do vào nhật ký). Dòng lưu trú không bỏ được. */
export function removeLine(ctx: AppContext, actor: Actor, id: string, lineId: string, reason: string): OrderDto {
  const o0 = orderRow(ctx, id);
  requirePerm(actor, o0.kind === 'stay' ? 'stay.manage' : 'groom.book');
  ctx.db.tx(() => {
    assertEditable(orderRow(ctx, id));
    const l = ctx.db.get<Row>('SELECT * FROM order_lines WHERE id = ? AND order_id = ?', lineId, id);
    if (!l) throw notFound('Dòng phiếu');
    if (l.kind === 'boarding') throw badRequest('Tiền chuồng tính theo ngày, đổi ngày trả để thay đổi');
    if (!reason) throw badRequest('Nhập lý do bỏ dòng');
    ctx.db.run('DELETE FROM order_lines WHERE id = ?', lineId);
    recalc(ctx, id);
    if (o0.kind === 'groom') refreshMinutes(ctx, id);
    event(ctx, actor, id, 'line_removed', null, null, `${l.name}: ${reason}`);
    ctx.audit(actor, 'order.line_remove', 'order', id, { line: l, reason });
  });
  ctx.notify('orders');
  return getOrder(ctx, actor, id);
}

export function refreshMinutes(ctx: AppContext, id: string): void {
  const m = ctx.db.get<Row>("SELECT COALESCE(SUM(minutes * qty), 0) AS m FROM order_lines WHERE order_id = ? AND kind = 'service' AND approval IN ('none','approved','pending')", id)!.m as number;
  ctx.db.run('UPDATE groom_jobs SET minutes = ? WHERE order_id = ?', Math.max(m, 15), id);
}

/** BR-14: ghi sự cố trong lúc chăm sóc; phải báo chủ và ghi xác nhận trước khi giao/trả. */
export function addIncident(ctx: AppContext, actor: Actor, id: string, i: z.infer<typeof IncidentInput>): OrderDto {
  const o0 = orderRow(ctx, id);
  requirePerm(actor, o0.kind === 'stay' ? 'stay.care' : 'groom.work');
  assertOwnGroomJob(ctx, actor, id);
  if (ctx.db.get('SELECT 1 FROM incidents WHERE client_key = ?', i.clientKey)) return getOrder(ctx, actor, id);
  ctx.db.tx(() => {
    assertEditable(orderRow(ctx, id));
    ctx.db.run('INSERT INTO incidents(id, order_id, note, client_key, created_by, created_at) VALUES (?,?,?,?,?,?)', uuidv7(), id, i.note, i.clientKey, actor.userId, ctx.now());
    event(ctx, actor, id, 'incident', null, null, i.note);
    ctx.audit(actor, 'order.incident', 'order', id, i);
  });
  ctx.notify('orders');
  return getOrder(ctx, actor, id);
}

export function ackIncident(ctx: AppContext, actor: Actor, id: string, incidentId: string, i: z.infer<typeof AckInput>): OrderDto {
  const o0 = orderRow(ctx, id);
  requirePerm(actor, o0.kind === 'stay' ? 'stay.manage' : 'groom.book');
  ctx.db.tx(() => {
    const r = ctx.db.run('UPDATE incidents SET ack_at = ?, ack_note = ?, ack_by = ? WHERE id = ? AND order_id = ? AND ack_at IS NULL', ctx.now(), i.note, actor.userId, incidentId, id);
    if (!r.changes) throw notFound('Sự cố chưa xác nhận');
    event(ctx, actor, id, 'incident_ack', null, null, i.note);
    ctx.audit(actor, 'order.incident_ack', 'order', id, { incidentId, ...i });
  });
  ctx.notify('orders');
  return getOrder(ctx, actor, id);
}

export function addOrderPhoto(ctx: AppContext, actor: Actor, id: string, kind: 'in' | 'out', data: string): OrderDto {
  const o0 = orderRow(ctx, id);
  requirePerm(actor, o0.kind === 'stay' ? 'stay.care' : 'groom.work');
  assertOwnGroomJob(ctx, actor, id);
  ctx.db.tx(() => {
    if (o0.status === 'cancelled') throw conflict('CANCELLED', 'Phiếu đã hủy');
    addPhoto(ctx, actor, 'order', id, kind, data);
    event(ctx, actor, id, 'photo', null, null, kind);
  });
  ctx.notify('orders');
  return getOrder(ctx, actor, id);
}

// ---------- chốt (giao thú / trả chuồng), hủy, điều chỉnh
/**
 * BR-15, BR-32: chốt phiếu: không còn phát sinh chờ chủ, mọi sự cố đã báo chủ, thu nốt phần còn lại
 * (hoặc hoàn phần dư cọc), trừ kho hàng bán kèm, khóa hoa hồng. `before` chạy trong cùng transaction.
 */
export function closeOrder(ctx: AppContext, actor: Actor, id: string, i: z.infer<typeof CloseInput>, check: (o: Row) => void, before?: (o: Row) => void): OrderDto {
  requirePerm(actor, 'order.pay');
  if (dedupPayment(ctx, i.clientKey) || ctx.getMeta(`ck:close:${i.clientKey}`)) return getOrder(ctx, actor, id);
  ctx.db.tx(() => {
    const o = orderRow(ctx, id);
    if (o.status === 'done') return;
    assertEditable(o);
    check(o);
    if (ctx.db.get("SELECT 1 FROM order_lines WHERE order_id = ? AND approval = 'pending'", id)) throw conflict('PENDING_EXTRA', 'Còn phát sinh chờ chủ đồng ý');
    if (ctx.db.get('SELECT 1 FROM incidents WHERE order_id = ? AND ack_at IS NULL', id)) throw conflict('INCIDENT_OPEN', 'Còn sự cố chưa báo chủ');
    before?.(o);
    recalc(ctx, id);
    const day = shopDay(ctx);
    assertOpen(ctx, day);
    const total = orderRow(ctx, id).total as number;
    const due = total - paidOf(ctx, id);
    if (due > 0) insertPayment(ctx, actor, id, 'payment', i.method, due, '', i.clientKey);
    if (due < 0) insertPayment(ctx, actor, id, 'refund', i.method, -due, 'Hoàn phần dư cọc', i.clientKey);
    for (const l of ctx.db.all<Row>("SELECT * FROM order_lines WHERE order_id = ? AND kind = 'product' AND approval IN ('none','approved')", id))
      moveStock(ctx, actor, l.ref_id, 'sale', -(l.qty as number), id, '');
    ctx.db.run("UPDATE orders SET status = 'done', closed_day = ?, closed_at = ?, updated_by = ?, updated_at = ? WHERE id = ?", day, ctx.now(), actor.userId, ctx.now(), id);
    ctx.setMeta(`ck:close:${i.clientKey}`, id);
    event(ctx, actor, id, 'close', o.status, 'done', due ? `${due}` : '');
    ctx.audit(actor, 'order.close', 'order', id, { total, due });
  });
  ctx.notify('orders');
  return getOrder(ctx, actor, id);
}

/** BR-34: hủy phiếu chưa chốt cần lý do; cọc đã thu thì hoàn lại hoặc giữ cọc (tính doanh thu). */
export function cancelOrder(ctx: AppContext, actor: Actor, id: string, i: z.infer<typeof CancelInput>): OrderDto {
  const o0 = orderRow(ctx, id);
  // Lễ tân hủy được lịch hẹn chưa nhận thú; đã nhận thì cần quyền hủy
  if (o0.status !== 'booked') requirePerm(actor, 'order.cancel');
  else requirePerm(actor, o0.kind === 'stay' ? 'stay.manage' : 'groom.book');
  ctx.db.tx(() => {
    const o = orderRow(ctx, id);
    assertEditable(o);
    const paid = paidOf(ctx, id);
    let forfeit = 0;
    if (paid > 0) {
      if (i.refund) {
        requirePerm(actor, 'order.pay');
        insertPayment(ctx, actor, id, 'refund', i.method, paid, 'Hoàn cọc khi hủy', null);
      } else forfeit = paid;
    }
    const status: OrderStatus = i.noShow && o.status === 'booked' ? 'no_show' : 'cancelled';
    const day = shopDay(ctx);
    ctx.db.run(
      'UPDATE orders SET status = ?, forfeit = ?, closed_day = ?, cancelled_by = ?, cancelled_at = ?, cancel_reason = ?, updated_by = ?, updated_at = ? WHERE id = ?',
      status,
      forfeit,
      forfeit ? day : null,
      actor.userId,
      ctx.now(),
      i.reason,
      actor.userId,
      ctx.now(),
      id,
    );
    event(ctx, actor, id, 'cancel', o.status, status, i.reason);
    ctx.audit(actor, 'order.cancel', 'order', id, { ...i, paid, forfeit });
  });
  ctx.notify('orders');
  return getOrder(ctx, actor, id);
}

/** BR-36: phiếu đã chốt không sửa; trả lại khách bằng chứng từ điều chỉnh liên kết phiếu gốc (giảm doanh thu ngày điều chỉnh). */
export function adjustOrder(ctx: AppContext, actor: Actor, id: string, i: z.infer<typeof AdjustInput>): OrderDto {
  requirePerm(actor, 'order.cancel');
  if (ctx.db.get('SELECT 1 FROM adjustments WHERE client_key = ?', i.clientKey)) return getOrder(ctx, actor, id);
  ctx.db.tx(() => {
    const o = orderRow(ctx, id);
    if (o.status !== 'done') throw conflict('NOT_CLOSED', 'Chỉ điều chỉnh phiếu đã chốt; phiếu chưa chốt thì sửa trực tiếp');
    const done = ctx.db.get<Row>('SELECT COALESCE(SUM(amount), 0) AS s FROM adjustments WHERE order_id = ?', id)!.s as number;
    if (done + i.amount > (o.total as number)) throw badRequest('Tổng điều chỉnh vượt tiền phiếu');
    const day = shopDay(ctx);
    ctx.db.run(
      'INSERT INTO adjustments(id, order_id, amount, reason, method, day, client_key, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
      uuidv7(),
      id,
      i.amount,
      i.reason,
      i.method,
      day,
      i.clientKey,
      actor.userId,
      ctx.now(),
    );
    insertPayment(ctx, actor, id, 'refund', i.method, i.amount, `Điều chỉnh: ${i.reason}`, null);
    event(ctx, actor, id, 'adjust', null, null, `${i.amount}: ${i.reason}`);
    ctx.audit(actor, 'order.adjust', 'order', id, i);
  });
  ctx.notify('orders');
  return getOrder(ctx, actor, id);
}

// ---------- bán hàng tại quầy
/** BR-40, BR-41: bán thức ăn, phụ kiện: trừ kho ngay, thu đủ tiền, chốt luôn. */
export function createRetail(ctx: AppContext, actor: Actor, i: z.infer<typeof RetailInput>): OrderDto {
  requirePerm(actor, 'order.pay');
  const dup = ctx.db.get<Row>('SELECT id FROM orders WHERE client_key = ?', i.clientKey);
  if (dup) return getOrder(ctx, actor, dup.id as string);
  if (i.discount > 0) {
    requirePerm(actor, 'order.price');
    if (!i.discountReason) throw badRequest('Nhập lý do giảm giá');
  }
  if (i.customerId && !ctx.db.get('SELECT 1 FROM customers WHERE id = ?', i.customerId)) throw notFound('Chủ nuôi');
  const id = uuidv7();
  ctx.db.tx(() => {
    const day = shopDay(ctx);
    assertOpen(ctx, day);
    const now = ctx.now();
    ctx.db.run(
      "INSERT INTO orders(id, code, kind, status, day, customer_id, discount, discount_reason, note, client_key, created_by, created_at, updated_by, updated_at) VALUES (?,?,'retail','booked',?,?,?,?,?,?,?,?,?,?)",
      id,
      nextCode(ctx, 'retail', day),
      day,
      i.customerId ?? null,
      i.discount,
      i.discountReason,
      i.note,
      i.clientKey,
      actor.userId,
      now,
      actor.userId,
      now,
    );
    for (const l of i.lines) {
      const p = ctx.db.get<Row>('SELECT * FROM products WHERE id = ?', l.productId);
      if (!p) throw notFound('Hàng');
      if (!p.active) throw badRequest(`${p.name} đã ngừng bán`);
      const price = l.price ?? (p.price as number);
      if (price !== p.price) requirePerm(actor, 'order.price');
      insertLine(ctx, actor, id, { kind: 'product', refId: p.id, name: p.name, price, qty: l.qty });
      moveStock(ctx, actor, p.id, 'sale', -l.qty, id, '');
    }
    recalc(ctx, id);
    const o = orderRow(ctx, id);
    if (i.discount > (o.subtotal as number)) throw badRequest('Giảm giá lớn hơn tiền hàng');
    const paid = i.payments.reduce((a, p) => a + p.amount, 0);
    if (paid !== o.total) throw badRequest('Tiền thanh toán phải bằng tổng phiếu');
    for (const p of i.payments.filter((x) => x.amount > 0)) insertPayment(ctx, actor, id, 'payment', p.method, p.amount, '', null);
    ctx.db.run("UPDATE orders SET status = 'done', closed_day = ?, closed_at = ? WHERE id = ?", day, now, id);
    event(ctx, actor, id, 'close', null, 'done');
    ctx.audit(actor, 'retail.create', 'order', id, { total: o.total });
  });
  ctx.notify('orders', 'catalog');
  return getOrder(ctx, actor, id);
}

export const PAY_KEYS = PAY_METHODS;
