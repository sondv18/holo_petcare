// SPDX-License-Identifier: GPL-3.0-or-later
// Màn Hôm nay: nhắc lịch (grooming sắp tới, nhận/trả chuồng, quá hạn trả, tiêm phòng sắp hết hạn, phiếu còn nợ) (BR-45).
import { addDays, dayOf, roleCan, type ReminderDto } from '@petcare/shared';
import type { Actor, AppContext } from '../core/context.ts';
import type { Row } from '../db/database.ts';
import { requirePerm } from './perm.ts';
import { getShop, shopDay } from './shop.ts';
import { getPolicy } from './catalog.ts';

export function reminders(ctx: AppContext, actor: Actor): ReminderDto[] {
  requirePerm(actor, 'pet.view');
  const today = shopDay(ctx);
  const tz = getShop(ctx).timezone || undefined;
  const out: ReminderDto[] = [];
  const now = ctx.now();
  for (const r of ctx.db.all<Row>(
    `SELECT o.id, o.code, p.name AS pet, c.phone, g.scheduled_at FROM orders o JOIN groom_jobs g ON g.order_id = o.id JOIN pets p ON p.id = o.pet_id LEFT JOIN customers c ON c.id = o.customer_id
     WHERE o.status = 'booked' AND g.scheduled_at BETWEEN ? AND ? ORDER BY g.scheduled_at`,
    now - 3_600_000,
    now + 2 * 86_400_000,
  ))
    out.push({ kind: 'groom_soon', orderId: r.id, petId: null, text: `${r.code} ${r.pet} ${r.phone ?? ''}`.trim(), at: r.scheduled_at, day: dayOf(r.scheduled_at, tz) });
  for (const r of ctx.db.all<Row>(
    `SELECT o.id, o.code, o.status, p.name AS pet, st.start_day, st.end_day FROM orders o JOIN stays st ON st.order_id = o.id JOIN pets p ON p.id = o.pet_id
     WHERE o.status IN ('booked','checked_in') ORDER BY st.start_day`,
  )) {
    if (r.status === 'booked' && r.start_day <= today) out.push({ kind: 'checkin_today', orderId: r.id, petId: null, text: `${r.code} ${r.pet}`, at: null, day: r.start_day });
    if (r.status === 'checked_in' && r.end_day === today) out.push({ kind: 'checkout_today', orderId: r.id, petId: null, text: `${r.code} ${r.pet}`, at: null, day: r.end_day });
    if (r.status === 'checked_in' && r.end_day < today) out.push({ kind: 'overdue', orderId: r.id, petId: null, text: `${r.code} ${r.pet}`, at: null, day: r.end_day });
  }
  // Tiêm phòng sắp hết hạn: chỉ mũi mới nhất của mỗi loại vắc xin
  const until = addDays(today, getPolicy(ctx).vaccineRemindDays);
  for (const r of ctx.db.all<Row>(
    `SELECT v.pet_id, v.vaccine, MAX(v.expires_day) AS exp, p.name AS pet, c.phone FROM vaccinations v JOIN pets p ON p.id = v.pet_id LEFT JOIN customers c ON c.id = p.customer_id
     WHERE v.deleted_at IS NULL AND p.active = 1 GROUP BY v.pet_id, v.vaccine HAVING exp <= ? ORDER BY exp LIMIT 50`,
    until,
  ))
    out.push({ kind: 'vaccine', orderId: null, petId: r.pet_id, text: `${r.pet}: ${r.vaccine} ${r.phone ?? ''}`.trim(), at: null, day: r.exp });
  return out;
}

export function todaySummary(ctx: AppContext, actor: Actor) {
  requirePerm(actor, 'pet.view');
  const today = shopDay(ctx);
  const one = (sql: string, ...p: (string | number)[]) => ctx.db.get<Row>(sql, ...p)!;
  return {
    day: today,
    groomOpen: one("SELECT COUNT(*) AS n FROM orders WHERE kind = 'groom' AND status IN ('checked_in','bathing','drying','trimming','checking','ready')").n as number,
    groomBooked: one("SELECT COUNT(*) AS n FROM orders WHERE kind = 'groom' AND status = 'booked'").n as number,
    inHouse: one("SELECT COUNT(*) AS n FROM orders WHERE kind = 'stay' AND status = 'checked_in'").n as number,
    kennels: one('SELECT COUNT(*) AS n FROM kennels WHERE active = 1').n as number,
    // Số tiền chỉ cho vai trò có màn tương ứng (Phiếu: order.pay, Thu chi: cash.manage); thợ, chăm sóc nhận null
    revenue: roleCan(actor.role, 'order.pay') ? (one("SELECT COALESCE(SUM(total), 0) AS s FROM orders WHERE status = 'done' AND closed_day = ?", today).s as number) : null,
    collected: roleCan(actor.role, 'cash.manage')
      ? (one("SELECT COALESCE(SUM(CASE WHEN kind = 'refund' THEN -amount ELSE amount END), 0) AS s FROM payments WHERE day = ?", today).s as number)
      : null,
    reminders: reminders(ctx, actor),
  };
}
