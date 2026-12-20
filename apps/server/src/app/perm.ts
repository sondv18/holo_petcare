// SPDX-License-Identifier: GPL-3.0-or-later
import { roleCan, type Permission } from '@petcare/shared';
import type { Actor, AppContext } from '../core/context.ts';
import type { Row } from '../db/database.ts';
import { forbidden } from '../core/errors.ts';

/** Máy chủ luôn kiểm quyền, giao diện chỉ ẩn/hiện cho gọn. */
export function requirePerm(actor: Actor, p: Permission): void {
  if (!roleCan(actor.role, p)) throw forbidden();
}

/** Hồ sơ nhân viên gắn với tài khoản (null nếu chưa gắn). */
export function staffIdOf(ctx: AppContext, userId: string): string | null {
  return (ctx.db.get<Row>('SELECT id FROM staff WHERE user_id = ?', userId)?.id as string | undefined) ?? null;
}

/**
 * Đặc tả mục 8: thợ grooming có groom.work chỉ trên phiếu của mình (chuyển công đoạn, phát sinh, sự cố, ảnh).
 * Các vai trò khác có groom.work làm được mọi phiếu. Phiếu không phải grooming thì bỏ qua.
 */
export function assertOwnGroomJob(ctx: AppContext, actor: Actor, orderId: string): void {
  if (actor.role !== 'groomer') return;
  const g = ctx.db.get<Row>('SELECT groomer_id FROM groom_jobs WHERE order_id = ?', orderId);
  if (!g) return;
  const me = staffIdOf(ctx, actor.userId);
  if (!me || g.groomer_id !== me) throw forbidden('Phiếu này của thợ khác');
}
