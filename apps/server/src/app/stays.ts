// SPDX-License-Identifier: GPL-3.0-or-later
// Lưu trú: đặt chuồng theo ngày (chống trùng, vừa cỡ), nhận thú (chặn nếu thiếu/hết hạn tiêm), đổi chuồng,
// gia hạn, thuốc theo chỉ dẫn hợp lệ, nhật ký chăm sóc hằng ngày, trả chuồng (docs/02-dac-ta.md mục 4).
import type { z } from 'zod';
import {
  addDays,
  fitsKennel,
  roleCan,
  sizeOf,
  stayDays,
  vaccineProblems,
  CARE_KIND_LABELS,
  type CareKind,
  type CareLogDto,
  type CareLogInput,
  type ChangeKennelInput,
  type CloseInput,
  type KennelBoardDto,
  type MedDto,
  type MedInput,
  type OrderDto,
  type StayBookInput,
  type StayEditInput,
} from '@petcare/shared';
import type { Actor, AppContext } from '../core/context.ts';
import type { Row } from '../db/database.ts';
import { badRequest, conflict, forbidden, notFound } from '../core/errors.ts';
import { uuidv7 } from '../core/ids.ts';
import { requirePerm } from './perm.ts';
import { shopDay } from './shop.ts';
import { getPolicy } from './catalog.ts';
import { addPhoto, petDto, petRow } from './customers.ts';
import { assertEditable, closeOrder, event, getOrder, insertLine, nextCode, orderRow, recalc, toDtos } from './orders.ts';

// ---------- chống trùng (BR-20)
// Phiếu giữ chuồng: đã đặt hoặc đang ở. Khoảng chiếm chuồng [ngày nhận, ngày trả); đang ở quá ngày trả
// thì vẫn chiếm tới hết hôm nay.
interface Busy {
  id: string;
  code: string;
  s: string;
  e: string;
}
export function kennelBusy(ctx: AppContext, kennelId: string, s: string, e: string, excludeId: string | null): Busy[] {
  const today = shopDay(ctx);
  const tomorrow = addDays(today, 1);
  return ctx.db
    .all<Row>(
      `SELECT o.id, o.code, st.start_day AS s, CASE WHEN o.status = 'checked_in' AND st.end_day < ? THEN ? ELSE st.end_day END AS e
       FROM stays st JOIN orders o ON o.id = st.order_id
       WHERE st.kennel_id = ? AND o.status IN ('booked','checked_in') AND o.id <> ?`,
      tomorrow,
      tomorrow,
      kennelId,
      excludeId ?? '',
    )
    .filter((r) => r.s < e && s < r.e)
    .map((r) => ({ id: r.id, code: r.code, s: r.s, e: r.e }));
}

function assertKennelFree(ctx: AppContext, kennelId: string, s: string, e: string, excludeId: string | null): void {
  const hit = kennelBusy(ctx, kennelId, s, e, excludeId);
  if (hit.length) throw conflict('KENNEL_BOOKED', `Chuồng đã có phiếu trùng ngày (${hit[0]!.code})`, { code: hit[0]!.code });
}

/** BR-21: chuồng đang dùng, đúng loài, đủ cỡ cho hạng cân của thú. */
function kennelFor(ctx: AppContext, kennelId: string, pet: Row): Row {
  const k = ctx.db.get<Row>('SELECT * FROM kennels WHERE id = ?', kennelId);
  if (!k) throw notFound('Chuồng');
  if (!k.active) throw badRequest(`Chuồng ${k.name} đã ngừng dùng`);
  if (k.species !== 'any' && k.species !== pet.species) throw badRequest(`Chuồng ${k.name} không dành cho loài này`);
  const size = sizeOf(pet.weight_g as number, getPolicy(ctx).sizeLimits);
  if (!fitsKennel(size, k.size)) throw badRequest(`Chuồng ${k.name} cỡ ${k.size}, thú cưng hạng ${size} không vừa`);
  return k;
}

function setBoardingLine(ctx: AppContext, actor: Actor, orderId: string, kennelName: string, rate: number, days: number): void {
  const l = ctx.db.get<Row>("SELECT id FROM order_lines WHERE order_id = ? AND kind = 'boarding'", orderId);
  const name = `Lưu trú chuồng ${kennelName}`;
  if (l) ctx.db.run('UPDATE order_lines SET name = ?, price = ?, qty = ?, amount = ? WHERE id = ?', name, rate, days, rate * days, l.id);
  else insertLine(ctx, actor, orderId, { kind: 'boarding', refId: null, name, price: rate, qty: days });
}

export function bookStay(ctx: AppContext, actor: Actor, i: z.infer<typeof StayBookInput>): OrderDto {
  requirePerm(actor, 'stay.manage');
  const dup = ctx.db.get<Row>('SELECT id FROM orders WHERE client_key = ?', i.clientKey);
  if (dup) return getOrder(ctx, actor, dup.id as string);
  const pet = petRow(ctx, i.petId);
  if (!pet.active) throw badRequest('Hồ sơ thú cưng đã ngừng');
  const id = uuidv7();
  ctx.db.tx(() => {
    // Một thú không ở hai chuồng cùng lúc
    const same = ctx.db.get<Row>(
      "SELECT o.code FROM stays st JOIN orders o ON o.id = st.order_id WHERE o.pet_id = ? AND o.status IN ('booked','checked_in') AND st.start_day < ? AND st.end_day > ?",
      pet.id,
      i.endDay,
      i.startDay,
    );
    if (same) throw conflict('PET_BOOKED', `Thú cưng đã có phiếu lưu trú trùng ngày (${same.code})`);
    const k = kennelFor(ctx, i.kennelId, pet);
    const rate = i.dailyRate ?? (k.daily_rate as number);
    if (rate !== k.daily_rate && !roleCan(actor.role, 'order.price')) throw forbidden('Bạn không có quyền sửa giá');
    if (i.startDay < shopDay(ctx)) throw badRequest('Ngày nhận đã qua');
    assertKennelFree(ctx, k.id, i.startDay, i.endDay, null);
    const now = ctx.now();
    const day = shopDay(ctx);
    ctx.db.run(
      "INSERT INTO orders(id, code, kind, status, day, customer_id, pet_id, note, client_key, created_by, created_at, updated_by, updated_at) VALUES (?,?,'stay','booked',?,?,?,?,?,?,?,?,?)",
      id,
      nextCode(ctx, 'stay', day),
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
    ctx.db.run('INSERT INTO stays(order_id, kennel_id, start_day, end_day, daily_rate, feeding) VALUES (?,?,?,?,?,?)', id, k.id, i.startDay, i.endDay, rate, i.feeding || pet.care_note);
    setBoardingLine(ctx, actor, id, k.name, rate, stayDays(i.startDay, i.endDay));
    recalc(ctx, id);
    event(ctx, actor, id, 'create', null, 'booked');
    ctx.audit(actor, 'stay.book', 'order', id, i);
  });
  ctx.notify('orders');
  return getOrder(ctx, actor, id);
}

/** Sửa ngày, giá, lịch ăn. Đang ở thì không đổi ngày nhận (gia hạn = đổi ngày trả). */
export function editStay(ctx: AppContext, actor: Actor, id: string, i: z.infer<typeof StayEditInput>): OrderDto {
  requirePerm(actor, 'stay.manage');
  ctx.db.tx(() => {
    const o = orderRow(ctx, id);
    assertEditable(o);
    const st = ctx.db.get<Row>('SELECT * FROM stays WHERE order_id = ?', id);
    if (!st) throw badRequest('Không phải phiếu lưu trú');
    if (o.status === 'checked_in' && i.startDay !== st.start_day) throw badRequest('Thú đang ở, không đổi ngày nhận');
    if (o.status === 'checked_in' && i.kennelId !== st.kennel_id) throw badRequest('Dùng chức năng đổi chuồng');
    if (o.status === 'checked_in' && i.endDay <= shopDay(ctx) && i.endDay !== st.end_day) throw badRequest('Ngày trả phải sau hôm nay');
    const pet = petRow(ctx, o.pet_id);
    const k = kennelFor(ctx, i.kennelId, pet);
    const rate = i.dailyRate ?? (st.daily_rate as number);
    if (rate !== st.daily_rate && !roleCan(actor.role, 'order.price')) throw forbidden('Bạn không có quyền sửa giá');
    assertKennelFree(ctx, k.id, i.startDay, i.endDay, id);
    ctx.db.run('UPDATE stays SET kennel_id = ?, start_day = ?, end_day = ?, daily_rate = ?, feeding = ? WHERE order_id = ?', k.id, i.startDay, i.endDay, rate, i.feeding, id);
    ctx.db.run('UPDATE orders SET note = ?, updated_by = ?, updated_at = ? WHERE id = ?', i.note, actor.userId, ctx.now(), id);
    setBoardingLine(ctx, actor, id, k.name, rate, stayDays(i.startDay, i.endDay));
    recalc(ctx, id);
    event(ctx, actor, id, 'edit', null, null, `${st.start_day}→${st.end_day} ⇒ ${i.startDay}→${i.endDay}`);
    ctx.audit(actor, 'stay.edit', 'order', id, { before: st, after: i });
  });
  ctx.notify('orders');
  return getOrder(ctx, actor, id);
}

/** BR-22: đổi chuồng cần lý do; chuồng mới phải trống và vừa cỡ cho phần ngày còn lại. */
export function changeKennel(ctx: AppContext, actor: Actor, id: string, i: z.infer<typeof ChangeKennelInput>): OrderDto {
  requirePerm(actor, 'stay.manage');
  ctx.db.tx(() => {
    const o = orderRow(ctx, id);
    assertEditable(o);
    const st = ctx.db.get<Row>('SELECT st.*, k.name AS kname FROM stays st JOIN kennels k ON k.id = st.kennel_id WHERE st.order_id = ?', id);
    if (!st) throw badRequest('Không phải phiếu lưu trú');
    if (st.kennel_id === i.kennelId) throw badRequest('Đang ở chuồng này');
    const k = kennelFor(ctx, i.kennelId, petRow(ctx, o.pet_id));
    const from = o.status === 'checked_in' ? shopDay(ctx) : (st.start_day as string);
    assertKennelFree(ctx, k.id, from < st.start_day ? st.start_day : from, st.end_day > from ? st.end_day : addDays(from, 1), id);
    ctx.db.run('UPDATE stays SET kennel_id = ? WHERE order_id = ?', k.id, id);
    ctx.db.run("UPDATE order_lines SET name = ? WHERE order_id = ? AND kind = 'boarding'", `Lưu trú chuồng ${k.name}`, id);
    event(ctx, actor, id, 'kennel', null, null, `${st.kname} → ${k.name}: ${i.reason}`);
    ctx.audit(actor, 'stay.kennel', 'order', id, { from: st.kennel_id, ...i });
  });
  ctx.notify('orders');
  return getOrder(ctx, actor, id);
}

/** BR-23: nhận thú lưu trú: chặn nếu thiếu hoặc hết hạn vắc xin bắt buộc trong thời gian ở. Nhận sớm thì tính từ ngày nhận thật (BR-25). */
export function checkInStay(ctx: AppContext, actor: Actor, id: string): OrderDto {
  requirePerm(actor, 'stay.manage');
  ctx.db.tx(() => {
    const o = orderRow(ctx, id);
    assertEditable(o);
    if (o.kind !== 'stay') throw badRequest('Không phải phiếu lưu trú');
    if (o.status !== 'booked') throw conflict('BAD_STATUS', 'Thú đã được nhận');
    const st = ctx.db.get<Row>('SELECT st.*, k.name AS kname FROM stays st JOIN kennels k ON k.id = st.kennel_id WHERE st.order_id = ?', id)!;
    const today = shopDay(ctx);
    // nhận sớm: dời ngày nhận về hôm nay nếu chuồng trống
    if (st.start_day > today) assertKennelFree(ctx, st.kennel_id, today, st.end_day, id);
    const start = st.start_day > today ? today : (st.start_day as string);
    const pet = petDto(ctx, petRow(ctx, o.pet_id));
    const need = getPolicy(ctx).requiredVaccines[pet.species] ?? [];
    const probs = vaccineProblems(pet.vaccinations, need, st.end_day);
    if (probs.length) {
      const txt = probs.map((p) => (p.kind === 'missing' ? `${p.vaccine} (chưa tiêm)` : `${p.vaccine} (hết hạn ${p.expiresDay})`)).join(', ');
      throw conflict('VACCINE', `Chưa nhận được: tiêm phòng chưa đạt: ${txt}`, { problems: probs });
    }
    if (st.end_day <= today) throw badRequest('Ngày trả đã qua, sửa ngày trả trước khi nhận');
    ctx.db.run('UPDATE stays SET start_day = ?, checkin_at = ? WHERE order_id = ?', start, ctx.now(), id);
    setBoardingLine(ctx, actor, id, st.kname, st.daily_rate, stayDays(start, st.end_day));
    recalc(ctx, id);
    ctx.db.run("UPDATE orders SET status = 'checked_in', updated_by = ?, updated_at = ? WHERE id = ?", actor.userId, ctx.now(), id);
    event(ctx, actor, id, 'status', 'booked', 'checked_in');
    ctx.audit(actor, 'stay.checkin', 'order', id);
  });
  ctx.notify('orders');
  return getOrder(ctx, actor, id);
}

/** BR-24, BR-25: trả chuồng: tính tiền theo số ngày thực ở (từ ngày nhận tới hôm nay, tối thiểu 1), thu nốt, chốt. */
export function checkoutStay(ctx: AppContext, actor: Actor, id: string, i: z.infer<typeof CloseInput>): OrderDto {
  return closeOrder(
    ctx,
    actor,
    id,
    i,
    (o) => {
      if (o.kind !== 'stay') throw badRequest('Không phải phiếu lưu trú');
      if (o.status !== 'checked_in') throw conflict('NOT_CHECKED_IN', 'Thú chưa được nhận');
    },
    () => {
      const st = ctx.db.get<Row>('SELECT st.*, k.name AS kname FROM stays st JOIN kennels k ON k.id = st.kennel_id WHERE st.order_id = ?', id)!;
      const today = shopDay(ctx);
      ctx.db.run('UPDATE stays SET end_day = ?, checkout_at = ? WHERE order_id = ?', today > st.start_day ? today : addDays(st.start_day, 1), ctx.now(), id);
      ctx.db.run('UPDATE stay_meds SET active = 0 WHERE order_id = ?', id);
      setBoardingLine(ctx, actor, id, st.kname, st.daily_rate, stayDays(st.start_day, today));
    },
  );
}

// ---------- thuốc, nhật ký chăm sóc
function stayOpen(ctx: AppContext, id: string): Row {
  const o = orderRow(ctx, id);
  if (o.kind !== 'stay') throw badRequest('Không phải phiếu lưu trú');
  if (o.status !== 'checked_in') throw conflict('NOT_IN_HOUSE', 'Thú không đang lưu trú');
  return o;
}

function medDto(r: Row): MedDto {
  return { id: r.id, name: r.name, dose: r.dose, schedule: r.schedule, source: r.source, active: !!r.active, createdBy: r.full_name ?? null, createdAt: r.created_at };
}
export function listMeds(ctx: AppContext, actor: Actor, id: string): MedDto[] {
  requirePerm(actor, 'pet.view');
  return ctx.db.all<Row>('SELECT m.*, u.full_name FROM stay_meds m LEFT JOIN users u ON u.id = m.created_by WHERE m.order_id = ? ORDER BY m.created_at', id).map(medDto);
}
/** BR-28: thuốc chỉ cho uống theo chỉ dẫn hợp lệ ghi rõ nguồn; lễ tân/quản lý nhập, nhân viên chăm sóc chỉ ghi đã cho uống. */
export function addMed(ctx: AppContext, actor: Actor, id: string, i: z.infer<typeof MedInput>): MedDto[] {
  requirePerm(actor, 'stay.manage');
  ctx.db.tx(() => {
    const o = orderRow(ctx, id);
    assertEditable(o);
    if (o.kind !== 'stay') throw badRequest('Không phải phiếu lưu trú');
    ctx.db.run('INSERT INTO stay_meds(id, order_id, name, dose, schedule, source, created_by, created_at) VALUES (?,?,?,?,?,?,?,?)', uuidv7(), id, i.name, i.dose, i.schedule, i.source, actor.userId, ctx.now());
    event(ctx, actor, id, 'med', null, null, `${i.name} ${i.dose}`);
    ctx.audit(actor, 'stay.med', 'order', id, i);
  });
  return listMeds(ctx, actor, id);
}
export function stopMed(ctx: AppContext, actor: Actor, id: string, medId: string): MedDto[] {
  requirePerm(actor, 'stay.manage');
  ctx.db.tx(() => {
    if (!ctx.db.run('UPDATE stay_meds SET active = 0 WHERE id = ? AND order_id = ?', medId, id).changes) throw notFound('Thuốc');
    ctx.audit(actor, 'stay.med_stop', 'order', id, { medId });
  });
  return listMeds(ctx, actor, id);
}

function logDto(r: Row): CareLogDto {
  return { id: r.id, day: r.day, kind: r.kind, medId: r.med_id, medName: r.med_name ?? null, note: r.note, photoId: r.photo_id, by: r.full_name ?? null, at: r.created_at };
}
export function listCareLogs(ctx: AppContext, actor: Actor, id: string): CareLogDto[] {
  requirePerm(actor, 'pet.view');
  return ctx.db
    .all<Row>(
      'SELECT l.*, m.name AS med_name, u.full_name FROM care_logs l LEFT JOIN stay_meds m ON m.id = l.med_id LEFT JOIN users u ON u.id = l.created_by WHERE l.order_id = ? ORDER BY l.created_at DESC',
      id,
    )
    .map(logDto);
}

/** BR-27: nhật ký chăm sóc chỉ ghi khi thú đang ở; BR-28: ghi cho uống thuốc phải chọn thuốc trong chỉ dẫn đang dùng. */
export function addCareLog(ctx: AppContext, actor: Actor, id: string, i: z.infer<typeof CareLogInput>): CareLogDto[] {
  requirePerm(actor, 'stay.care');
  if (ctx.db.get('SELECT 1 FROM care_logs WHERE client_key = ?', i.clientKey)) return listCareLogs(ctx, actor, id);
  ctx.db.tx(() => {
    stayOpen(ctx, id);
    let medId: string | null = null;
    if (i.kind === 'med') {
      const m = ctx.db.get<Row>('SELECT * FROM stay_meds WHERE id = ? AND order_id = ?', i.medId ?? '', id);
      if (!m || !m.active) throw badRequest('Chỉ cho uống thuốc có trong chỉ dẫn đang dùng của phiếu');
      medId = m.id as string;
    }
    if (i.kind === 'note' && !i.note && !i.photo) throw badRequest('Nhập ghi chú hoặc chụp ảnh');
    const logId = uuidv7();
    const photoId = i.photo ? addPhoto(ctx, actor, 'care', logId, '', i.photo) : null;
    ctx.db.run(
      'INSERT INTO care_logs(id, order_id, day, kind, med_id, note, photo_id, client_key, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
      logId,
      id,
      shopDay(ctx),
      i.kind,
      medId,
      i.note,
      photoId,
      i.clientKey,
      actor.userId,
      ctx.now(),
    );
  });
  ctx.notify('orders');
  return listCareLogs(ctx, actor, id);
}

/** Bản tin gửi chủ trong ngày (dán vào Zalo, tin nhắn): ăn, vệ sinh, thuốc, ghi chú. */
export function careReport(ctx: AppContext, actor: Actor, id: string, day: string): { text: string; photoIds: string[] } {
  requirePerm(actor, 'pet.view');
  const o = getOrder(ctx, actor, id);
  const logs = listCareLogs(ctx, actor, id)
    .filter((l) => l.day === day)
    .reverse();
  const lines = logs.map((l) => `- ${CARE_KIND_LABELS[l.kind as CareKind]}${l.medName ? ` ${l.medName}` : ''}${l.note ? `: ${l.note}` : ''}`);
  const text = [`${o.petName} - ${day}`, ...(lines.length ? lines : ['(chưa có ghi chép)'])].join('\n');
  return { text, photoIds: logs.map((l) => l.photoId).filter(Boolean) as string[] };
}

// ---------- sơ đồ chuồng
export function kennelBoard(ctx: AppContext, actor: Actor, day: string): KennelBoardDto {
  requirePerm(actor, 'pet.view');
  const today = shopDay(ctx);
  const kennels = ctx.db.all<Row>('SELECT * FROM kennels ORDER BY active DESC, sort, name COLLATE NOCASE');
  const stays = ctx.db.all<Row>(
    `SELECT st.*, o.id AS oid, o.code, o.status, p.name AS pet_name, p.bite_warning FROM stays st JOIN orders o ON o.id = st.order_id JOIN pets p ON p.id = o.pet_id
     WHERE o.status IN ('booked','checked_in') ORDER BY st.start_day`,
  );
  let used = 0;
  const out = kennels.map((k) => {
    const mine = stays.filter((s) => s.kennel_id === k.id);
    const cur = mine.find((s) => s.start_day <= day && (s.end_day > day || (s.status === 'checked_in' && day === today)));
    if (cur && k.active) used++;
    return {
      id: k.id,
      name: k.name,
      size: k.size,
      species: k.species,
      dailyRate: k.daily_rate,
      active: !!k.active,
      current: cur
        ? {
            orderId: cur.oid,
            code: cur.code,
            status: cur.status,
            petName: cur.pet_name,
            biteWarning: !!cur.bite_warning,
            startDay: cur.start_day,
            endDay: cur.end_day,
            overdue: cur.status === 'checked_in' && cur.end_day < today,
          }
        : null,
      upcoming: mine.filter((s) => s !== cur && s.start_day > day).map((s) => ({ orderId: s.oid, code: s.code, petName: s.pet_name, startDay: s.start_day, endDay: s.end_day })),
    };
  });
  return { day, kennels: out, occupancy: { used, total: kennels.filter((k) => k.active).length } };
}

/** Chuồng trống, vừa cỡ cho thú trong khoảng ngày (gợi ý khi đặt). */
export function freeKennels(ctx: AppContext, actor: Actor, petId: string, s: string, e: string, excludeId: string | null): string[] {
  requirePerm(actor, 'pet.view');
  const pet = petRow(ctx, petId);
  const size = sizeOf(pet.weight_g as number, getPolicy(ctx).sizeLimits);
  return ctx.db
    .all<Row>('SELECT * FROM kennels WHERE active = 1 ORDER BY sort, name')
    .filter((k) => (k.species === 'any' || k.species === pet.species) && fitsKennel(size, k.size) && !kennelBusy(ctx, k.id, s, e, excludeId).length)
    .map((k) => k.id as string);
}

export function staysInHouse(ctx: AppContext, actor: Actor): OrderDto[] {
  requirePerm(actor, 'pet.view');
  return toDtos(ctx, ctx.db.all<Row>("SELECT o.* FROM orders o JOIN stays st ON st.order_id = o.id WHERE o.status IN ('booked','checked_in') ORDER BY o.status DESC, st.start_day"));
}
