// SPDX-License-Identifier: GPL-3.0-or-later
// Chủ nuôi và hồ sơ thú cưng: thông tin, cân nặng, tiêm phòng, cảnh báo cắn, ảnh (docs/02-dac-ta.md mục 1).
import type { z } from 'zod';
import { sizeOf, type CustomerDto, type CustomerInput, type PetDto, type PetInput, type VaccinationDto, type VaccinationInput } from '@petcare/shared';
import type { Actor, AppContext } from '../core/context.ts';
import type { Row } from '../db/database.ts';
import { badRequest, conflict, notFound } from '../core/errors.ts';
import { uuidv7 } from '../core/ids.ts';
import { requirePerm } from './perm.ts';
import { getPolicy } from './catalog.ts';

const SELECT = `SELECT c.*,
  (SELECT COUNT(*) FROM orders o WHERE o.customer_id = c.id AND o.status = 'done') AS visits,
  (SELECT COALESCE(SUM(o.total), 0) FROM orders o WHERE o.customer_id = c.id AND o.status = 'done') AS spent,
  (SELECT MAX(o.closed_at) FROM orders o WHERE o.customer_id = c.id AND o.status = 'done') AS last_at
  FROM customers c`;

function dto(ctx: AppContext, r: Row): CustomerDto {
  return {
    id: r.id,
    name: r.name,
    phone: r.phone,
    note: r.note,
    visits: r.visits ?? 0,
    spent: r.spent ?? 0,
    lastVisitAt: r.last_at ?? null,
    createdAt: r.created_at,
    pets: ctx.db
      .all<Row>('SELECT id, name, species, bite_warning FROM pets WHERE customer_id = ? AND active = 1 ORDER BY created_at', r.id)
      .map((p) => ({ id: p.id, name: p.name, species: p.species, biteWarning: !!p.bite_warning })),
  };
}

/** BR-01: tìm theo số điện thoại (bỏ ký tự khác số), tên chủ hoặc tên thú cưng. */
export function listCustomers(ctx: AppContext, actor: Actor, q: string): CustomerDto[] {
  requirePerm(actor, 'pet.view');
  const s = q.trim();
  if (!s) return ctx.db.all<Row>(`${SELECT} ORDER BY COALESCE(last_at, c.created_at) DESC LIMIT 100`).map((r) => dto(ctx, r));
  const digits = s.replace(/\D/g, '');
  return ctx.db
    .all<Row>(
      `${SELECT} WHERE ${digits.length >= 3 ? 'c.phone LIKE ? OR ' : ''}c.name LIKE ? COLLATE NOCASE
       OR c.id IN (SELECT customer_id FROM pets WHERE name LIKE ? COLLATE NOCASE) ORDER BY COALESCE(last_at, c.created_at) DESC LIMIT 50`,
      ...(digits.length >= 3 ? [`%${digits}%`] : []),
      `%${s}%`,
      `%${s}%`,
    )
    .map((r) => dto(ctx, r));
}

export function getCustomer(ctx: AppContext, actor: Actor, id: string): CustomerDto {
  requirePerm(actor, 'pet.view');
  const r = ctx.db.get<Row>(`${SELECT} WHERE c.id = ?`, id);
  if (!r) throw notFound('Chủ nuôi');
  return dto(ctx, r);
}

export function saveCustomer(ctx: AppContext, actor: Actor, id: string | null, i: z.infer<typeof CustomerInput>): CustomerDto {
  requirePerm(actor, 'pet.manage');
  if (!i.name && !i.phone) throw badRequest('Nhập tên hoặc số điện thoại chủ nuôi');
  if (i.phone) {
    const dup = ctx.db.get<Row>('SELECT id, name FROM customers WHERE phone = ? AND id <> ?', i.phone, id ?? '');
    if (dup) throw conflict('PHONE_TAKEN', `Số điện thoại đã có ở chủ nuôi ${dup.name || dup.id}`);
  }
  const now = ctx.now();
  const cid = id ?? uuidv7();
  ctx.db.tx(() => {
    if (id) {
      if (!ctx.db.run('UPDATE customers SET name=?, phone=?, note=?, updated_at=? WHERE id=?', i.name, i.phone, i.note, now, id).changes) throw notFound('Chủ nuôi');
    } else {
      ctx.db.run('INSERT INTO customers(id, name, phone, note, created_at, updated_at) VALUES (?,?,?,?,?,?)', cid, i.name, i.phone, i.note, now, now);
    }
    ctx.audit(actor, id ? 'customer.update' : 'customer.create', 'customer', cid, i);
  });
  return getCustomer(ctx, actor, cid);
}

// ---------- thú cưng
function vaccDtos(ctx: AppContext, petId: string): VaccinationDto[] {
  return ctx.db
    .all<Row>(
      'SELECT v.*, u.full_name FROM vaccinations v LEFT JOIN users u ON u.id = v.created_by WHERE v.pet_id = ? AND v.deleted_at IS NULL ORDER BY v.given_day DESC',
      petId,
    )
    .map((v) => ({ id: v.id, vaccine: v.vaccine, givenDay: v.given_day, expiresDay: v.expires_day, note: v.note, createdBy: v.full_name ?? null }));
}

export function petDto(ctx: AppContext, r: Row): PetDto {
  const owner = ctx.db.get<Row>('SELECT name, phone FROM customers WHERE id = ?', r.customer_id);
  const photo = ctx.db.get<Row>("SELECT id FROM photos WHERE owner_type = 'pet' AND owner_id = ? ORDER BY created_at DESC LIMIT 1", r.id);
  const last = ctx.db.get<Row>("SELECT MAX(closed_at) AS m FROM orders WHERE pet_id = ? AND status = 'done'", r.id);
  return {
    id: r.id,
    customerId: r.customer_id,
    ownerName: (owner?.name as string) ?? '',
    ownerPhone: (owner?.phone as string) ?? '',
    name: r.name,
    species: r.species,
    breed: r.breed,
    sex: r.sex,
    birthDay: r.birth_day,
    weightG: r.weight_g,
    size: sizeOf(r.weight_g, getPolicy(ctx).sizeLimits),
    longCoat: !!r.long_coat,
    color: r.color,
    neutered: !!r.neutered,
    temper: r.temper,
    biteWarning: !!r.bite_warning,
    allergies: r.allergies,
    healthNote: r.health_note,
    careNote: r.care_note,
    active: !!r.active,
    hasPhoto: !!photo,
    photoId: (photo?.id as string) ?? null,
    vaccinations: vaccDtos(ctx, r.id),
    lastVisitAt: (last?.m as number) ?? null,
    createdAt: r.created_at,
  };
}

export function petRow(ctx: AppContext, id: string): Row {
  const r = ctx.db.get<Row>('SELECT * FROM pets WHERE id = ?', id);
  if (!r) throw notFound('Thú cưng');
  return r;
}

export function getPet(ctx: AppContext, actor: Actor, id: string): PetDto {
  requirePerm(actor, 'pet.view');
  return petDto(ctx, petRow(ctx, id));
}

export function listPets(ctx: AppContext, actor: Actor, q: string, customerId: string | null): PetDto[] {
  requirePerm(actor, 'pet.view');
  if (customerId) return ctx.db.all<Row>('SELECT * FROM pets WHERE customer_id = ? ORDER BY active DESC, created_at', customerId).map((r) => petDto(ctx, r));
  const s = q.trim();
  const digits = s.replace(/\D/g, '');
  const rows = s
    ? ctx.db.all<Row>(
        `SELECT p.* FROM pets p JOIN customers c ON c.id = p.customer_id WHERE p.active = 1 AND (p.name LIKE ? COLLATE NOCASE OR c.name LIKE ? COLLATE NOCASE ${digits.length >= 3 ? 'OR c.phone LIKE ?' : ''})
         ORDER BY p.updated_at DESC LIMIT 50`,
        `%${s}%`,
        `%${s}%`,
        ...(digits.length >= 3 ? [`%${digits}%`] : []),
      )
    : ctx.db.all<Row>('SELECT * FROM pets WHERE active = 1 ORDER BY updated_at DESC LIMIT 50');
  return rows.map((r) => petDto(ctx, r));
}

export function savePet(ctx: AppContext, actor: Actor, id: string | null, i: z.infer<typeof PetInput>): PetDto {
  requirePerm(actor, 'pet.manage');
  if (!ctx.db.get('SELECT 1 FROM customers WHERE id = ?', i.customerId)) throw notFound('Chủ nuôi');
  // BR-06: thú dữ dễ cắn thì luôn bật cảnh báo cắn
  const bite = i.biteWarning || i.temper === 'aggressive';
  const now = ctx.now();
  const pid = id ?? uuidv7();
  const vals = [
    i.customerId,
    i.name,
    i.species,
    i.breed,
    i.sex,
    i.birthDay,
    i.weightG,
    i.longCoat ? 1 : 0,
    i.color,
    i.neutered ? 1 : 0,
    i.temper,
    bite ? 1 : 0,
    i.allergies,
    i.healthNote,
    i.careNote,
    i.active ? 1 : 0,
  ];
  ctx.db.tx(() => {
    if (id) {
      const before = petRow(ctx, id);
      ctx.db.run(
        'UPDATE pets SET customer_id=?, name=?, species=?, breed=?, sex=?, birth_day=?, weight_g=?, long_coat=?, color=?, neutered=?, temper=?, bite_warning=?, allergies=?, health_note=?, care_note=?, active=?, updated_at=? WHERE id=?',
        ...vals,
        now,
        id,
      );
      ctx.audit(actor, 'pet.update', 'pet', pid, { before, after: i });
    } else {
      ctx.db.run(
        'INSERT INTO pets(customer_id, name, species, breed, sex, birth_day, weight_g, long_coat, color, neutered, temper, bite_warning, allergies, health_note, care_note, active, id, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        ...vals,
        pid,
        now,
        now,
      );
      ctx.audit(actor, 'pet.create', 'pet', pid, i);
    }
  });
  ctx.notify('orders');
  return getPet(ctx, actor, pid);
}

export function addVaccination(ctx: AppContext, actor: Actor, petId: string, i: z.infer<typeof VaccinationInput>): PetDto {
  requirePerm(actor, 'pet.manage');
  petRow(ctx, petId);
  const vid = uuidv7();
  ctx.db.tx(() => {
    ctx.db.run(
      'INSERT INTO vaccinations(id, pet_id, vaccine, given_day, expires_day, note, created_by, created_at) VALUES (?,?,?,?,?,?,?,?)',
      vid,
      petId,
      i.vaccine,
      i.givenDay,
      i.expiresDay,
      i.note,
      actor.userId,
      ctx.now(),
    );
    ctx.audit(actor, 'vaccination.add', 'pet', petId, i);
  });
  return getPet(ctx, actor, petId);
}

export function deleteVaccination(ctx: AppContext, actor: Actor, petId: string, vid: string): PetDto {
  requirePerm(actor, 'pet.manage');
  ctx.db.tx(() => {
    const v = ctx.db.get<Row>('SELECT * FROM vaccinations WHERE id = ? AND pet_id = ? AND deleted_at IS NULL', vid, petId);
    if (!v) throw notFound('Mũi tiêm');
    ctx.db.run('UPDATE vaccinations SET deleted_at = ? WHERE id = ?', ctx.now(), vid);
    ctx.audit(actor, 'vaccination.delete', 'pet', petId, v);
  });
  return getPet(ctx, actor, petId);
}

// ---------- ảnh
export const MAX_PHOTOS = 8;
export function addPhoto(ctx: AppContext, actor: Actor, ownerType: 'pet' | 'order' | 'care', ownerId: string, kind: string, data: string): string {
  const n = ctx.db.get<Row>('SELECT COUNT(*) AS n FROM photos WHERE owner_type = ? AND owner_id = ?', ownerType, ownerId)!.n as number;
  if (n >= MAX_PHOTOS) throw badRequest(`Tối đa ${MAX_PHOTOS} ảnh`);
  const id = uuidv7();
  ctx.db.run('INSERT INTO photos(id, owner_type, owner_id, kind, data, created_by, created_at) VALUES (?,?,?,?,?,?,?)', id, ownerType, ownerId, kind, data, actor.userId, ctx.now());
  return id;
}

export function setPetPhoto(ctx: AppContext, actor: Actor, petId: string, data: string): PetDto {
  requirePerm(actor, 'pet.manage');
  petRow(ctx, petId);
  ctx.db.tx(() => {
    ctx.db.run("DELETE FROM photos WHERE owner_type = 'pet' AND owner_id = ?", petId);
    addPhoto(ctx, actor, 'pet', petId, 'avatar', data);
    ctx.audit(actor, 'pet.photo', 'pet', petId);
  });
  return getPet(ctx, actor, petId);
}

export function getPhoto(ctx: AppContext, actor: Actor, photoId: string): { mime: string; data: Buffer } {
  requirePerm(actor, 'pet.view');
  const p = ctx.db.get<Row>('SELECT data FROM photos WHERE id = ?', photoId);
  if (!p) throw notFound('Ảnh');
  const m = /^data:(image\/[a-z]+);base64,(.*)$/.exec(p.data as string);
  if (!m) throw notFound('Ảnh');
  return { mime: m[1]!, data: Buffer.from(m[2]!, 'base64') };
}
