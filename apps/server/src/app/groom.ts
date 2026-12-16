// SPDX-License-Identifier: GPL-3.0-or-later
// Grooming: đặt lịch (giá + thời lượng theo loài, hạng cân, lông), chống trùng lịch thợ, nhận thú (cân lại),
// công đoạn tắm → sấy → cắt tỉa → kiểm tra → chờ giao → giao (docs/02-dac-ta.md mục 3).
import type { z } from 'zod';
import {
  dayOf,
  nextGroomStatus,
  quoteService,
  sizeOf,
  STATUS_LABELS,
  type CheckInGroomInput,
  type CloseInput,
  type GroomBookInput,
  type GroomEditInput,
  type OrderDto,
  type OrderStatus,
  type Size,
  type Species,
} from '@petcare/shared';
import type { Actor, AppContext } from '../core/context.ts';
import type { Row } from '../db/database.ts';
import { badRequest, conflict, forbidden, notFound } from '../core/errors.ts';
import { uuidv7 } from '../core/ids.ts';
import { requirePerm } from './perm.ts';
import { getShop, shopDay } from './shop.ts';
import { getPolicy, getService } from './catalog.ts';
import { petRow } from './customers.ts';
import { assertEditable, closeOrder, event, getOrder, insertLine, nextCode, orderRow, recalc, refreshMinutes, toDtos } from './orders.ts';

const ACTIVE = "('booked','checked_in','bathing','drying','trimming','checking')";

function groomerRow(ctx: AppContext, id: string): Row {
  const s = ctx.db.get<Row>('SELECT * FROM staff WHERE id = ?', id);
  if (!s) throw notFound('Thợ');
  if (!s.active) throw badRequest(`${s.name} đã nghỉ việc`);
  if (!s.is_groomer) throw badRequest(`${s.name} không phải thợ grooming`);
  return s;
}

/** BR-08: một thợ không nhận hai lịch grooming trùng giờ. */
export function assertGroomerFree(ctx: AppContext, groomerId: string, start: number, minutes: number, excludeId: string | null): void {
  const end = start + minutes * 60_000;
  const hit = ctx.db.get<Row>(
    `SELECT o.code, g.scheduled_at FROM groom_jobs g JOIN orders o ON o.id = g.order_id
     WHERE g.groomer_id = ? AND o.status IN ${ACTIVE} AND o.id <> ? AND g.scheduled_at < ? AND g.scheduled_at + g.minutes * 60000 > ?`,
    groomerId,
    excludeId ?? '',
    end,
    start,
  );
  if (hit) throw conflict('GROOMER_BUSY', `Thợ đã có lịch trùng giờ (${hit.code})`, { code: hit.code });
}

interface PetInfo {
  species: Species;
  size: Size;
  longCoat: boolean;
}
function petInfo(ctx: AppContext, pet: Row, weightG?: number): PetInfo {
  const pol = getPolicy(ctx);
  return { species: pet.species, size: sizeOf(weightG ?? (pet.weight_g as number), pol.sizeLimits), longCoat: !!pet.long_coat };
}

/** BR-04, BR-05: báo giá dịch vụ cho thú cưng. */
export function quoteFor(ctx: AppContext, info: PetInfo, serviceId: string, allowInactive = false) {
  const sv = getService(ctx, serviceId);
  if (!sv.active && !allowInactive) throw badRequest(`Dịch vụ ${sv.name} đã ngừng`);
  const q = quoteService(sv, info.species, info.size, info.longCoat, getPolicy(ctx).longCoatPct);
  return { name: sv.name, ...q, kind: sv.kind };
}

function writeServiceLines(ctx: AppContext, actor: Actor, orderId: string, info: PetInfo, serviceIds: string[], groomerId: string | null): number {
  ctx.db.run("DELETE FROM order_lines WHERE order_id = ? AND kind = 'service' AND approval = 'none'", orderId);
  let minutes = 0;
  for (const sid of serviceIds) {
    const q = quoteFor(ctx, info, sid);
    if (q.kind === 'stay') throw badRequest(`${q.name} là phụ thu lưu trú`);
    insertLine(ctx, actor, orderId, { kind: 'service', refId: sid, name: q.name, price: q.price, qty: 1, minutes: q.minutes, staffId: groomerId });
    minutes += q.minutes;
  }
  return Math.max(minutes, 15);
}

export function bookGroom(ctx: AppContext, actor: Actor, i: z.infer<typeof GroomBookInput>): OrderDto {
  requirePerm(actor, 'groom.book');
  const dup = ctx.db.get<Row>('SELECT id FROM orders WHERE client_key = ?', i.clientKey);
  if (dup) return getOrder(ctx, actor, dup.id as string);
  const pet = petRow(ctx, i.petId);
  if (!pet.active) throw badRequest('Hồ sơ thú cưng đã ngừng');
  if (i.groomerId) groomerRow(ctx, i.groomerId);
  const info = petInfo(ctx, pet);
  const id = uuidv7();
  ctx.db.tx(() => {
    const now = ctx.now();
    const day = shopDay(ctx);
    const status = i.walkIn ? 'checked_in' : 'booked';
    ctx.db.run(
      'INSERT INTO orders(id, code, kind, status, day, customer_id, pet_id, note, client_key, created_by, created_at, updated_by, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
      id,
      nextCode(ctx, 'groom', day),
      'groom',
      status,
      day,
      pet.customer_id,
      pet.id,
      i.note,
      i.clientKey,
      actor.userId,
      now,
      actor.userId,
      now,
    );
    ctx.db.run(
      'INSERT INTO groom_jobs(order_id, scheduled_at, minutes, groomer_id, weight_g, size, long_coat) VALUES (?,?,?,?,?,?,?)',
      id,
      i.scheduledAt,
      15,
      i.groomerId ?? null,
      pet.weight_g,
      info.size,
      info.longCoat ? 1 : 0,
    );
    const minutes = writeServiceLines(ctx, actor, id, info, i.serviceIds, i.groomerId ?? null);
    ctx.db.run('UPDATE groom_jobs SET minutes = ? WHERE order_id = ?', minutes, id);
    if (i.groomerId) assertGroomerFree(ctx, i.groomerId, i.scheduledAt, minutes, id);
    recalc(ctx, id);
    event(ctx, actor, id, 'create', null, status);
    ctx.audit(actor, 'groom.book', 'order', id, i);
  });
  ctx.notify('orders');
  return getOrder(ctx, actor, id);
}

/** Đổi giờ, thợ, dịch vụ khi chưa bắt đầu làm (đã đặt hoặc đã nhận). */
export function editGroom(ctx: AppContext, actor: Actor, id: string, i: z.infer<typeof GroomEditInput>): OrderDto {
  requirePerm(actor, 'groom.book');
  ctx.db.tx(() => {
    const o = orderRow(ctx, id);
    assertEditable(o);
    if (o.kind !== 'groom') throw badRequest('Không phải phiếu grooming');
    if (!['booked', 'checked_in'].includes(o.status)) throw conflict('IN_PROGRESS', 'Thú đang được làm, chỉ thêm phát sinh');
    if (i.groomerId) groomerRow(ctx, i.groomerId);
    const g = ctx.db.get<Row>('SELECT * FROM groom_jobs WHERE order_id = ?', id)!;
    const pet = petRow(ctx, o.pet_id);
    const info = { species: pet.species as Species, size: g.size as Size, longCoat: !!g.long_coat };
    const minutes = writeServiceLines(ctx, actor, id, info, i.serviceIds, i.groomerId ?? null);
    ctx.db.run('UPDATE groom_jobs SET scheduled_at = ?, groomer_id = ?, minutes = ? WHERE order_id = ?', i.scheduledAt, i.groomerId ?? null, minutes, id);
    ctx.db.run("UPDATE order_lines SET staff_id = ? WHERE order_id = ? AND kind = 'service'", i.groomerId ?? null, id);
    refreshMinutes(ctx, id);
    if (i.groomerId) assertGroomerFree(ctx, i.groomerId, i.scheduledAt, ctx.db.get<Row>('SELECT minutes FROM groom_jobs WHERE order_id = ?', id)!.minutes as number, id);
    ctx.db.run('UPDATE orders SET note = ?, updated_by = ?, updated_at = ? WHERE id = ?', i.note, actor.userId, ctx.now(), id);
    recalc(ctx, id);
    event(ctx, actor, id, 'edit', null, null);
    ctx.audit(actor, 'groom.edit', 'order', id, { before: { scheduledAt: g.scheduled_at, groomerId: g.groomer_id }, after: i });
  });
  ctx.notify('orders');
  return getOrder(ctx, actor, id);
}

/** BR-11: nhận thú: cân lại, ghi tình trạng lúc nhận; giá dịch vụ tính lại theo hạng cân mới. */
export function checkInGroom(ctx: AppContext, actor: Actor, id: string, i: z.infer<typeof CheckInGroomInput>): OrderDto {
  requirePerm(actor, 'groom.book');
  ctx.db.tx(() => {
    const o = orderRow(ctx, id);
    assertEditable(o);
    if (o.kind !== 'groom') throw badRequest('Không phải phiếu grooming');
    if (o.status !== 'booked') throw conflict('BAD_STATUS', 'Thú đã được nhận');
    const pet = petRow(ctx, o.pet_id);
    const weight = i.weightG || (pet.weight_g as number);
    if (i.weightG && i.weightG !== pet.weight_g) {
      ctx.db.run('UPDATE pets SET weight_g = ?, updated_at = ? WHERE id = ?', i.weightG, ctx.now(), pet.id);
      ctx.audit(actor, 'pet.weight', 'pet', pet.id as string, { before: pet.weight_g, after: i.weightG, order: id });
    }
    const info = petInfo(ctx, pet, weight);
    const g = ctx.db.get<Row>('SELECT * FROM groom_jobs WHERE order_id = ?', id)!;
    // Báo giá lại các dịch vụ đã chọn theo cân lúc nhận (giữ giá đã sửa tay nếu hạng cân không đổi)
    if (info.size !== g.size) {
      for (const l of ctx.db.all<Row>("SELECT * FROM order_lines WHERE order_id = ? AND kind = 'service' AND approval = 'none'", id)) {
        const q = quoteFor(ctx, info, l.ref_id, true);
        ctx.db.run('UPDATE order_lines SET price = ?, amount = ? * qty, minutes = ? WHERE id = ?', q.price, q.price, q.minutes, l.id);
      }
    }
    ctx.db.run('UPDATE groom_jobs SET weight_g = ?, size = ?, intake_note = ? WHERE order_id = ?', weight, info.size, i.intakeNote, id);
    refreshMinutes(ctx, id);
    recalc(ctx, id);
    ctx.db.run("UPDATE orders SET status = 'checked_in', updated_by = ?, updated_at = ? WHERE id = ?", actor.userId, ctx.now(), id);
    event(ctx, actor, id, 'status', 'booked', 'checked_in', i.intakeNote);
    ctx.audit(actor, 'groom.checkin', 'order', id, i);
  });
  ctx.notify('orders');
  return getOrder(ctx, actor, id);
}

/** BR-10, BR-12: chuyển sang công đoạn kế tiếp; phải có thợ trước khi bắt đầu tắm; thợ chỉ chuyển phiếu của mình. */
export function advanceGroom(ctx: AppContext, actor: Actor, id: string, expect: OrderStatus): OrderDto {
  requirePerm(actor, 'groom.work');
  ctx.db.tx(() => {
    const o = orderRow(ctx, id);
    assertEditable(o);
    if (o.kind !== 'groom') throw badRequest('Không phải phiếu grooming');
    // Hai máy bấm cùng lúc: chỉ lần đầu có tác dụng
    if (o.status !== expect) throw conflict('STALE', `Phiếu đã ở bước ${STATUS_LABELS[o.status as OrderStatus]}`);
    const next = nextGroomStatus(o.status);
    if (!next) throw conflict('BAD_STATUS', o.status === 'ready' ? 'Thu tiền và giao để hoàn tất' : 'Không chuyển tiếp được');
    if (o.status === 'booked') throw conflict('NOT_CHECKED_IN', 'Nhận thú trước khi làm');
    const g = ctx.db.get<Row>('SELECT * FROM groom_jobs WHERE order_id = ?', id)!;
    if (!g.groomer_id) throw badRequest('Phân thợ trước khi bắt đầu');
    if (actor.role === 'groomer') {
      const me = ctx.db.get<Row>('SELECT id FROM staff WHERE user_id = ?', actor.userId);
      if (!me || me.id !== g.groomer_id) throw forbidden('Phiếu này của thợ khác');
    }
    ctx.db.run('UPDATE orders SET status = ?, updated_by = ?, updated_at = ? WHERE id = ?', next, actor.userId, ctx.now(), id);
    event(ctx, actor, id, 'status', o.status, next);
  });
  ctx.notify('orders');
  return getOrder(ctx, actor, id);
}

/** BR-15: giao thú: chỉ khi đã kiểm tra xong (chờ giao). */
export function deliverGroom(ctx: AppContext, actor: Actor, id: string, i: z.infer<typeof CloseInput>): OrderDto {
  return closeOrder(ctx, actor, id, i, (o) => {
    if (o.kind !== 'groom') throw badRequest('Không phải phiếu grooming');
    if (o.status !== 'ready') throw conflict('NOT_READY', 'Chưa kiểm tra xong, chưa giao được');
  });
}

/** Lịch grooming của một ngày (theo giờ hẹn) và các phiếu ngày trước chưa xong. */
export function groomDay(ctx: AppContext, actor: Actor, day: string): OrderDto[] {
  requirePerm(actor, 'pet.view');
  const tz = getShop(ctx).timezone || undefined;
  const rows = ctx.db.all<Row>(
    `SELECT o.* FROM orders o JOIN groom_jobs g ON g.order_id = o.id
     WHERE o.kind = 'groom' AND (g.scheduled_at BETWEEN ? AND ? OR (o.status IN ${ACTIVE} AND o.status <> 'booked') OR (o.status = 'ready'))
     ORDER BY g.scheduled_at`,
    Date.parse(`${day}T00:00:00Z`) - 86_400_000,
    Date.parse(`${day}T00:00:00Z`) + 2 * 86_400_000,
  );
  const out = toDtos(ctx, rows).filter((o) => {
    const d = dayOf(o.groom!.scheduledAt, tz);
    return d === day || (o.status !== 'booked' && o.status !== 'done' && o.status !== 'cancelled' && o.status !== 'no_show');
  });
  return out;
}
