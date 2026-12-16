// SPDX-License-Identifier: GPL-3.0-or-later
// Danh mục: dịch vụ + bảng giá theo loài/hạng cân, nhân viên, chuồng, hàng hóa + kho, cài đặt nghiệp vụ.
import type { z } from 'zod';
import {
  DEFAULT_POLICY,
  PolicySchema,
  type KennelDto,
  type KennelInput,
  type Policy,
  type ProductDto,
  type ProductInput,
  type ServiceDto,
  type ServiceInput,
  type StaffDto,
  type StaffInput,
  type StockInput,
} from '@petcare/shared';
import type { Actor, AppContext } from '../core/context.ts';
import type { Row } from '../db/database.ts';
import { badRequest, conflict, notFound } from '../core/errors.ts';
import { uuidv7 } from '../core/ids.ts';
import { requirePerm } from './perm.ts';
import { shopDay } from './shop.ts';
import { setSalary } from './payroll.ts';

// ---------- cài đặt nghiệp vụ
export function getPolicy(ctx: AppContext): Policy {
  return { ...DEFAULT_POLICY, ...ctx.getSetting<Partial<Policy>>('policy', {}) };
}
export function savePolicy(ctx: AppContext, actor: Actor, i: z.infer<typeof PolicySchema>): Policy {
  requirePerm(actor, 'settings.manage');
  if (i.closeMinute <= i.openMinute) throw badRequest('Giờ đóng cửa phải sau giờ mở cửa');
  ctx.db.tx(() => {
    ctx.setSetting('policy', i);
    ctx.audit(actor, 'policy.update', 'settings', 'policy', i);
  });
  ctx.notify('catalog');
  return getPolicy(ctx);
}

// ---------- dịch vụ
export function serviceDto(ctx: AppContext, r: Row): ServiceDto {
  return {
    id: r.id,
    name: r.name,
    kind: r.kind,
    price: r.price,
    minutes: r.minutes,
    coatSurcharge: !!r.coat_surcharge,
    prices: ctx.db.all<Row>('SELECT species, size, price, minutes FROM service_prices WHERE service_id = ? ORDER BY species, size', r.id).map((p) => ({
      species: p.species,
      size: p.size,
      price: p.price,
      minutes: p.minutes,
    })),
    commissionKind: r.commission_kind,
    commissionValue: r.commission_value,
    sort: r.sort,
    active: !!r.active,
  };
}

export function listServices(ctx: AppContext): ServiceDto[] {
  return ctx.db.all<Row>('SELECT * FROM services ORDER BY active DESC, kind, sort, name COLLATE NOCASE').map((r) => serviceDto(ctx, r));
}

export function getService(ctx: AppContext, id: string): ServiceDto {
  const r = ctx.db.get<Row>('SELECT * FROM services WHERE id = ?', id);
  if (!r) throw notFound('Dịch vụ');
  return serviceDto(ctx, r);
}

export function saveService(ctx: AppContext, actor: Actor, id: string | null, i: z.infer<typeof ServiceInput>): ServiceDto {
  requirePerm(actor, 'catalog.manage');
  if (i.commissionKind === 'percent' && i.commissionValue > 100) throw badRequest('Hoa hồng phần trăm tối đa 100');
  const seen = new Set<string>();
  for (const p of i.prices) {
    const k = `${p.species}/${p.size}`;
    if (seen.has(k)) throw badRequest(`Bảng giá trùng ô ${k}`);
    seen.add(k);
  }
  const now = ctx.now();
  const sid = id ?? uuidv7();
  ctx.db.tx(() => {
    if (id) {
      const r = ctx.db.run(
        'UPDATE services SET name=?, kind=?, price=?, minutes=?, coat_surcharge=?, commission_kind=?, commission_value=?, sort=?, active=?, updated_at=? WHERE id=?',
        i.name,
        i.kind,
        i.price,
        i.minutes,
        i.coatSurcharge ? 1 : 0,
        i.commissionKind,
        i.commissionValue,
        i.sort,
        i.active ? 1 : 0,
        now,
        id,
      );
      if (!r.changes) throw notFound('Dịch vụ');
    } else {
      ctx.db.run(
        'INSERT INTO services(id, name, kind, price, minutes, coat_surcharge, commission_kind, commission_value, sort, active, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
        sid,
        i.name,
        i.kind,
        i.price,
        i.minutes,
        i.coatSurcharge ? 1 : 0,
        i.commissionKind,
        i.commissionValue,
        i.sort,
        i.active ? 1 : 0,
        now,
        now,
      );
    }
    ctx.db.run('DELETE FROM service_prices WHERE service_id = ?', sid);
    for (const p of i.prices) ctx.db.run('INSERT INTO service_prices(service_id, species, size, price, minutes) VALUES (?,?,?,?,?)', sid, p.species, p.size, p.price, p.minutes);
    ctx.audit(actor, id ? 'service.update' : 'service.create', 'service', sid, i);
  });
  ctx.notify('catalog');
  return getService(ctx, sid);
}

// ---------- nhân viên
export function staffDto(r: Row): StaffDto {
  return { id: r.id, name: r.name, phone: r.phone, userId: r.user_id, sort: r.sort, active: !!r.active, isGroomer: !!r.is_groomer };
}
export function listStaff(ctx: AppContext): StaffDto[] {
  return ctx.db.all<Row>('SELECT * FROM staff ORDER BY active DESC, sort, name COLLATE NOCASE').map(staffDto);
}
export function saveStaff(ctx: AppContext, actor: Actor, id: string | null, i: z.infer<typeof StaffInput>): StaffDto {
  requirePerm(actor, 'catalog.manage');
  if (i.userId) {
    if (!ctx.db.get('SELECT 1 FROM users WHERE id = ?', i.userId)) throw badRequest('Tài khoản không tồn tại');
    if (ctx.db.get('SELECT 1 FROM staff WHERE user_id = ? AND id <> ?', i.userId, id ?? '')) throw badRequest('Tài khoản này đã gắn với nhân viên khác');
  }
  const now = ctx.now();
  const sid = id ?? uuidv7();
  ctx.db.tx(() => {
    if (id) {
      const cur = ctx.db.get<Row>('SELECT * FROM staff WHERE id = ?', id);
      if (!cur) throw notFound('Nhân viên');
      ctx.db.run('UPDATE staff SET name=?, phone=?, user_id=?, sort=?, active=?, is_groomer=?, updated_at=? WHERE id=?', i.name, i.phone, i.userId, i.sort, i.active ? 1 : 0, i.isGroomer ? 1 : 0, now, id);
      // Cho nghỉ việc: thôi tính lương cứng từ hôm nay
      if (!i.active && cur.active) setSalary(ctx, actor, id, shopDay(ctx), 0);
    } else {
      ctx.db.run(
        'INSERT INTO staff(id, name, phone, user_id, sort, active, is_groomer, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)',
        sid,
        i.name,
        i.phone,
        i.userId,
        i.sort,
        i.active ? 1 : 0,
        i.isGroomer ? 1 : 0,
        now,
        now,
      );
    }
    ctx.audit(actor, id ? 'staff.update' : 'staff.create', 'staff', sid, i);
  });
  ctx.notify('catalog');
  return staffDto(ctx.db.get<Row>('SELECT * FROM staff WHERE id = ?', sid)!);
}

// ---------- chuồng
export function kennelDto(r: Row): KennelDto {
  return { id: r.id, name: r.name, size: r.size, species: r.species, dailyRate: r.daily_rate, sort: r.sort, active: !!r.active };
}
export function listKennels(ctx: AppContext): KennelDto[] {
  return ctx.db.all<Row>('SELECT * FROM kennels ORDER BY active DESC, sort, name COLLATE NOCASE').map(kennelDto);
}
export function saveKennel(ctx: AppContext, actor: Actor, id: string | null, i: z.infer<typeof KennelInput>): KennelDto {
  requirePerm(actor, 'catalog.manage');
  const now = ctx.now();
  const kid = id ?? uuidv7();
  if (ctx.db.get('SELECT 1 FROM kennels WHERE name = ? COLLATE NOCASE AND id <> ?', i.name, kid)) throw conflict('NAME_TAKEN', 'Tên chuồng đã có');
  ctx.db.tx(() => {
    if (id) {
      if (!i.active) {
        const busy = ctx.db.get<Row>("SELECT o.code FROM stays s JOIN orders o ON o.id = s.order_id WHERE s.kennel_id = ? AND o.status IN ('booked','checked_in') LIMIT 1", id);
        if (busy) throw conflict('KENNEL_BUSY', `Chuồng còn phiếu ${busy.code}, không ngừng dùng được`);
      }
      const r = ctx.db.run('UPDATE kennels SET name=?, size=?, species=?, daily_rate=?, sort=?, active=?, updated_at=? WHERE id=?', i.name, i.size, i.species, i.dailyRate, i.sort, i.active ? 1 : 0, now, id);
      if (!r.changes) throw notFound('Chuồng');
    } else {
      ctx.db.run(
        'INSERT INTO kennels(id, name, size, species, daily_rate, sort, active, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)',
        kid,
        i.name,
        i.size,
        i.species,
        i.dailyRate,
        i.sort,
        i.active ? 1 : 0,
        now,
        now,
      );
    }
    ctx.audit(actor, id ? 'kennel.update' : 'kennel.create', 'kennel', kid, i);
  });
  ctx.notify('catalog', 'orders');
  return kennelDto(ctx.db.get<Row>('SELECT * FROM kennels WHERE id = ?', kid)!);
}

// ---------- hàng hóa, kho
export function productDto(r: Row): ProductDto {
  return { id: r.id, name: r.name, sku: r.sku, group: r.grp, unit: r.unit, price: r.price, cost: r.cost, stock: r.stock, active: !!r.active };
}
export function listProducts(ctx: AppContext): ProductDto[] {
  return ctx.db.all<Row>('SELECT * FROM products ORDER BY active DESC, grp, name COLLATE NOCASE').map(productDto);
}
export function saveProduct(ctx: AppContext, actor: Actor, id: string | null, i: z.infer<typeof ProductInput>): ProductDto {
  requirePerm(actor, 'product.manage');
  const now = ctx.now();
  const pid = id ?? uuidv7();
  if (i.sku && ctx.db.get('SELECT 1 FROM products WHERE sku = ? AND id <> ?', i.sku, pid)) throw conflict('SKU_TAKEN', 'Mã hàng đã có');
  ctx.db.tx(() => {
    if (id) {
      const r = ctx.db.run('UPDATE products SET name=?, sku=?, grp=?, unit=?, price=?, cost=?, active=?, updated_at=? WHERE id=?', i.name, i.sku, i.group, i.unit, i.price, i.cost, i.active ? 1 : 0, now, id);
      if (!r.changes) throw notFound('Hàng');
    } else {
      ctx.db.run(
        'INSERT INTO products(id, name, sku, grp, unit, price, cost, stock, active, created_at, updated_at) VALUES (?,?,?,?,?,?,?,0,?,?,?)',
        pid,
        i.name,
        i.sku,
        i.group,
        i.unit,
        i.price,
        i.cost,
        i.active ? 1 : 0,
        now,
        now,
      );
    }
    ctx.audit(actor, id ? 'product.update' : 'product.create', 'product', pid, i);
  });
  ctx.notify('catalog');
  return productDto(ctx.db.get<Row>('SELECT * FROM products WHERE id = ?', pid)!);
}

/** BR-40: tồn kho không âm. Gọi trong transaction. qty âm = xuất. */
export function moveStock(ctx: AppContext, actor: Actor, productId: string, kind: 'in' | 'adjust' | 'sale' | 'return', qty: number, orderId: string | null, note: string): void {
  const p = ctx.db.get<Row>('SELECT name, stock FROM products WHERE id = ?', productId);
  if (!p) throw notFound('Hàng');
  if ((p.stock as number) + qty < 0) throw conflict('OUT_OF_STOCK', `${p.name} chỉ còn ${p.stock}`);
  ctx.db.run('UPDATE products SET stock = stock + ?, updated_at = ? WHERE id = ?', qty, ctx.now(), productId);
  ctx.db.run('INSERT INTO stock_moves(id, product_id, kind, qty, order_id, note, created_by, created_at) VALUES (?,?,?,?,?,?,?,?)', uuidv7(), productId, kind, qty, orderId, note, actor.userId, ctx.now());
}

export function stockMove(ctx: AppContext, actor: Actor, i: z.infer<typeof StockInput>): ProductDto {
  requirePerm(actor, 'product.manage');
  if (i.kind === 'in' && i.qty <= 0) throw badRequest('Số lượng nhập phải lớn hơn 0');
  if (i.kind === 'adjust' && !i.note) throw badRequest('Nhập lý do kiểm kho');
  ctx.db.tx(() => {
    moveStock(ctx, actor, i.productId, i.kind, i.qty, null, i.note);
    ctx.audit(actor, 'stock.' + i.kind, 'product', i.productId, i);
  });
  ctx.notify('catalog');
  return productDto(ctx.db.get<Row>('SELECT * FROM products WHERE id = ?', i.productId)!);
}

export function stockHistory(ctx: AppContext, actor: Actor, productId: string) {
  requirePerm(actor, 'product.manage');
  return ctx.db
    .all<Row>(
      'SELECT m.kind, m.qty, m.note, m.created_at, u.full_name, o.code FROM stock_moves m LEFT JOIN users u ON u.id = m.created_by LEFT JOIN orders o ON o.id = m.order_id WHERE m.product_id = ? ORDER BY m.created_at DESC LIMIT 200',
      productId,
    )
    .map((r) => ({ kind: r.kind as string, qty: r.qty as number, note: r.note as string, at: r.created_at as number, by: (r.full_name as string) ?? null, orderCode: (r.code as string) ?? null }));
}
