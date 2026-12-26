// SPDX-License-Identifier: GPL-3.0-or-later
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { z } from 'zod';
import {
  AckInput,
  AdjustInput,
  ApproveInput,
  CancelInput,
  CareLogInput,
  CashCountInput,
  CashEntryInput,
  ChangeKennelInput,
  ChangePasswordInput,
  CheckInGroomInput,
  CloseInput,
  CustomerInput,
  DiscountInput,
  ExtraInput,
  GroomBookInput,
  GroomEditInput,
  IncidentInput,
  KennelInput,
  LoginInput,
  MedInput,
  ORDER_KINDS,
  PayInput,
  PayrollItemInput,
  PeriodInput,
  PetInput,
  PolicySchema,
  ProductInput,
  ReopenInput,
  RetailInput,
  ServiceInput,
  SetupInput,
  ShopInput,
  StaffInput,
  StaffRatesInput,
  StaffSalaryInput,
  StayBookInput,
  StayEditInput,
  StockInput,
  UserInput,
  VaccinationInput,
  buildVietQr,
  permissionsOf,
  type MeDto,
  type OrderStatus,
} from '@petcare/shared';
import type { Actor, AppContext } from '../core/context.ts';
import { forbidden, notFound, unauthorized } from '../core/errors.ts';
import * as auth from '../app/auth.ts';
import { resetTopPassword, topAccounts } from '../app/recovery.ts';
import * as users from '../app/users.ts';
import * as shop from '../app/shop.ts';
import * as catalog from '../app/catalog.ts';
import * as customers from '../app/customers.ts';
import * as orders from '../app/orders.ts';
import * as groom from '../app/groom.ts';
import * as stays from '../app/stays.ts';
import * as today from '../app/today.ts';
import * as cash from '../app/cash.ts';
import * as payroll from '../app/payroll.ts';
import * as reports from '../app/reports.ts';
import * as ordersExcel from '../app/ordersExcel.ts';
import { checkForUpdate } from '../app/updateCheck.ts';
import { EXIT_INSTALL_UPDATE, prepareInstall, startUpdate, updateState } from '../app/selfUpdate.ts';
import { requirePerm, staffIdOf } from '../app/perm.ts';
import { reqLang, SESSION_COOKIE } from './app.ts';
import { backupOptions, createBackup, listBackups } from '../core/backup.ts';
import fs from 'node:fs';

const actorOf = (req: FastifyRequest): Actor => {
  if (!req.actor) throw unauthorized();
  return req.actor;
};
const Id = z.object({ id: z.string().min(1).max(64) });
const Day = z.object({ day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() });
const Sub = z.object({ id: z.string().min(1).max(64), sub: z.string().min(1).max(64) });
const Photo = z.object({
  kind: z.enum(['in', 'out']).default('in'),
  data: z
    .string()
    .max(800_000, 'Ảnh quá lớn')
    .regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/, 'Ảnh không hợp lệ'),
});
const OrderQuery = z.object({
  q: z.string().max(80).default(''),
  kind: z.enum(['', ...ORDER_KINDS]).default(''),
  status: z.enum(['', 'open', 'done', 'cancelled']).default(''),
  from: z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/).default(''),
  to: z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/).default(''),
});

export async function registerRoutes(app: FastifyInstance, ctx: AppContext): Promise<void> {
  /** Đóng máy chủ sau khi trả lời xong; launcher đọc mã thoát để biết việc tiếp theo. */
  const exitSoon = (code: number) => {
    if (ctx.opts.exit) return ctx.opts.exit(code);
    setTimeout(() => {
      app.close().finally(() => {
        ctx.db.close();
        process.exit(code);
      });
    }, 100);
  };
  /** Máy khác trong mạng LAN không được đóng phần mềm và mở bộ cài trên máy này. */
  const onThisPc = (req: FastifyRequest) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.ip);
  const ownerHere = (req: FastifyRequest) => {
    if (actorOf(req).role !== 'owner') throw forbidden();
    if (!onThisPc(req)) throw forbidden('Chỉ cập nhật được trên chính máy cài phần mềm');
  };
  const P = '/api/v1';
  const xlsx = (reply: FastifyReply, name: string, buf: Buffer) =>
    reply
      .header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      .header('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(name)}`)
      .send(buf);

  // ---------- hệ thống / xác thực
  app.get(`${P}/health`, async () => ({ ok: true, version: ctx.opts.version }));

  // ---------- launcher bản Windows (xác thực bằng token trong file cục bộ, xem app.ts)
  app.post(`${P}/launcher/backup`, async () => {
    if (!auth.isSetupDone(ctx)) return { ok: false };
    return { ok: true, file: path.basename(createBackup(ctx.db, backupOptions(ctx.opts.dataDir), 'thu-cong')) };
  });
  // Đặt lại mật khẩu khi chủ quên (biểu tượng cạnh đồng hồ). Danh sách dạng văn bản: mỗi dòng tên đăng nhập<TAB>họ tên.
  app.get(`${P}/launcher/accounts`, async (_req, reply) => {
    const list = auth.isSetupDone(ctx) ? topAccounts(ctx) : [];
    return reply.type('text/plain; charset=utf-8').send(list.map((a) => `${a.username}\t${a.fullName.replace(/\s+/g, ' ')}\n`).join(''));
  });
  app.post(`${P}/launcher/reset-password`, async (req) => {
    const b = (req.body ?? {}) as { username?: unknown; password?: unknown };
    resetTopPassword(ctx, String(b.username ?? ''), String(b.password ?? ''), 'launcher');
    return { ok: true };
  });
  app.post(`${P}/launcher/shutdown`, async (_req, reply) => {
    if (auth.isSetupDone(ctx)) {
      try {
        createBackup(ctx.db, backupOptions(ctx.opts.dataDir), 'thoat');
      } catch (e) {
        app.log.error(e);
      }
    }
    reply.send({ ok: true });
    exitSoon(0);
    return reply;
  });
  // Mở trang hiện tại trong trình duyệt mặc định (Chrome, Edge…) của máy đang chạy máy chủ.
  // Chỉ bản chạy trên máy, và chỉ khi yêu cầu đến từ chính máy đó (không cho máy khác trong LAN mở trình duyệt ở đây).
  // Có bản phát hành mới hơn không (chỉ báo, không tự tải).
  // Cập nhật ngay (bản cài Windows): tải, sao lưu, rồi thoát để launcher mở bộ cài
  app.post(`${P}/system/update/start`, async (req) => {
    ownerHere(req);
    return startUpdate(ctx);
  });
  app.get(`${P}/system/update/status`, async (req) => {
    ownerHere(req);
    return updateState(ctx);
  });
  app.post(`${P}/system/update/install`, async (req, reply) => {
    ownerHere(req);
    const r = await prepareInstall(ctx, actorOf(req));
    reply.send({ ok: true, ...r });
    exitSoon(EXIT_INSTALL_UPDATE);
    return reply;
  });
  app.get(`${P}/system/update-check`, async (req) => {
    actorOf(req);
    const u = await checkForUpdate(ctx);
    return onThisPc(req) ? u : { ...u, canInstall: false };
  });
  app.post(`${P}/system/open-browser`, async (req) => {
    if (ctx.isServer) throw forbidden('Chức năng này chỉ dùng khi chạy trên một máy');
    if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.ip)) throw forbidden('Chỉ mở được trình duyệt trên chính máy chạy HOLO Petcare');
    const b = z.object({ path: z.string().max(500).regex(/^\/[\w\-/?=&.%]*$/) }).parse(req.body);
    // Host đã được kiểm tra ở app.ts (chỉ localhost khi chạy trên máy)
    const url = `http://${req.headers.host ?? '127.0.0.1'}${b.path}`;
    if (process.env.PC_NO_OPEN !== '1') {
      // Không đi qua cmd: dấu & trong địa chỉ sẽ bị cmd hiểu thành tách lệnh
      if (process.platform === 'win32') spawn('rundll32', ['url.dll,FileProtocolHandler', url], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
      else spawn(process.platform === 'darwin' ? 'open' : 'xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
    }
    return { ok: true, url };
  });
  app.get(`${P}/setup/status`, async () => ({
    setup: auth.isSetupDone(ctx),
    mode: ctx.isServer ? 'server' : 'desktop',
    needsToken: !!ctx.opts.server?.setupToken,
    version: ctx.opts.version,
  }));
  app.post(`${P}/setup`, async (req) => {
    auth.setup(ctx, SetupInput.parse(req.body));
    return { ok: true };
  });
  app.post(`${P}/auth/login`, async (req, reply) => {
    const r = auth.login(ctx, LoginInput.parse(req.body), req.ip, String(req.headers['user-agent'] ?? ''));
    reply.setCookie(SESSION_COOKIE, r.token, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: !!ctx.opts.server?.secureCookie,
      maxAge: 30 * 24 * 3600,
    });
    return r.me;
  });
  app.post(`${P}/auth/logout`, async (req, reply) => {
    auth.logout(ctx, actorOf(req));
    reply.clearCookie(SESSION_COOKIE, { path: '/' });
    return { ok: true };
  });
  app.get(`${P}/auth/me`, async (req) => {
    const a = actorOf(req);
    const me: MeDto = { id: a.userId, username: a.username, fullName: a.fullName, role: a.role, permissions: permissionsOf(a.role), staffId: staffIdOf(ctx, a.userId), csrfToken: req.csrf ?? '' };
    return me;
  });
  app.post(`${P}/auth/password`, async (req) => {
    auth.changePassword(ctx, actorOf(req), ChangePasswordInput.parse(req.body));
    return { ok: true };
  });

  // ---------- thông tin cửa hàng (tên hiện trên giao diện và phiếu in)
  app.get(`${P}/shop`, async (req) => {
    actorOf(req);
    return shop.getShop(ctx);
  });
  app.put(`${P}/shop`, async (req) => shop.saveShop(ctx, actorOf(req), ShopInput.parse(req.body)));

  // ---------- Excel đơn hằng ngày (cạnh bản sao lưu)
  app.get(`${P}/admin/orders-excel`, async (req) => ordersExcel.listOrdersExcel(ctx, actorOf(req)));
  app.put(`${P}/admin/orders-excel`, async (req) => {
    ordersExcel.setOrdersExcelEnabled(ctx, actorOf(req), z.object({ enabled: z.boolean() }).parse(req.body).enabled);
    return ordersExcel.listOrdersExcel(ctx, actorOf(req));
  });
  app.get(`${P}/admin/orders-excel/:name/download`, async (req, reply) => {
    const name = z.object({ name: z.string().max(80) }).parse(req.params).name;
    return xlsx(reply, name, ordersExcel.readOrdersExcel(ctx, actorOf(req), name));
  });

  // ---------- tài khoản
  app.get(`${P}/users`, async (req) => users.listUsers(ctx, actorOf(req)));
  app.post(`${P}/users`, async (req) => users.saveUser(ctx, actorOf(req), null, UserInput.parse(req.body)));
  app.put(`${P}/users/:id`, async (req) => users.saveUser(ctx, actorOf(req), Id.parse(req.params).id, UserInput.parse(req.body)));

  // ---------- danh mục: dịch vụ, nhân viên, chuồng, hàng hóa, cài đặt nghiệp vụ
  app.get(`${P}/policy`, async (req) => {
    actorOf(req);
    return catalog.getPolicy(ctx);
  });
  app.put(`${P}/policy`, async (req) => catalog.savePolicy(ctx, actorOf(req), PolicySchema.parse(req.body)));
  app.get(`${P}/services`, async (req) => {
    actorOf(req);
    return catalog.listServices(ctx);
  });
  app.post(`${P}/services`, async (req) => catalog.saveService(ctx, actorOf(req), null, ServiceInput.parse(req.body)));
  app.put(`${P}/services/:id`, async (req) => catalog.saveService(ctx, actorOf(req), Id.parse(req.params).id, ServiceInput.parse(req.body)));
  app.get(`${P}/staff`, async (req) => {
    actorOf(req);
    return catalog.listStaff(ctx);
  });
  app.post(`${P}/staff`, async (req) => catalog.saveStaff(ctx, actorOf(req), null, StaffInput.parse(req.body)));
  app.put(`${P}/staff/:id`, async (req) => catalog.saveStaff(ctx, actorOf(req), Id.parse(req.params).id, StaffInput.parse(req.body)));
  app.get(`${P}/kennels`, async (req) => {
    actorOf(req);
    return catalog.listKennels(ctx);
  });
  app.post(`${P}/kennels`, async (req) => catalog.saveKennel(ctx, actorOf(req), null, KennelInput.parse(req.body)));
  app.put(`${P}/kennels/:id`, async (req) => catalog.saveKennel(ctx, actorOf(req), Id.parse(req.params).id, KennelInput.parse(req.body)));
  app.get(`${P}/products`, async (req) => {
    actorOf(req);
    return catalog.listProducts(ctx);
  });
  app.post(`${P}/products`, async (req) => catalog.saveProduct(ctx, actorOf(req), null, ProductInput.parse(req.body)));
  app.put(`${P}/products/:id`, async (req) => catalog.saveProduct(ctx, actorOf(req), Id.parse(req.params).id, ProductInput.parse(req.body)));
  app.post(`${P}/stock`, async (req) => catalog.stockMove(ctx, actorOf(req), StockInput.parse(req.body)));
  app.get(`${P}/products/:id/moves`, async (req) => catalog.stockHistory(ctx, actorOf(req), Id.parse(req.params).id));

  // ---------- chủ nuôi, thú cưng
  app.get(`${P}/customers`, async (req) => customers.listCustomers(ctx, actorOf(req), z.object({ q: z.string().max(80).default('') }).parse(req.query).q));
  app.get(`${P}/customers/:id`, async (req) => customers.getCustomer(ctx, actorOf(req), Id.parse(req.params).id));
  app.post(`${P}/customers`, async (req) => customers.saveCustomer(ctx, actorOf(req), null, CustomerInput.parse(req.body)));
  app.put(`${P}/customers/:id`, async (req) => customers.saveCustomer(ctx, actorOf(req), Id.parse(req.params).id, CustomerInput.parse(req.body)));
  app.get(`${P}/customers/:id/orders`, async (req) => orders.listOrders(ctx, actorOf(req), { q: '', kind: '', status: '', from: '', to: '' }).filter((o) => o.customerId === Id.parse(req.params).id));
  app.get(`${P}/pets`, async (req) => {
    const qq = z.object({ q: z.string().max(80).default(''), customerId: z.string().max(64).optional() }).parse(req.query);
    return customers.listPets(ctx, actorOf(req), qq.q, qq.customerId ?? null);
  });
  app.get(`${P}/pets/:id`, async (req) => customers.getPet(ctx, actorOf(req), Id.parse(req.params).id));
  app.post(`${P}/pets`, async (req) => customers.savePet(ctx, actorOf(req), null, PetInput.parse(req.body)));
  app.put(`${P}/pets/:id`, async (req) => customers.savePet(ctx, actorOf(req), Id.parse(req.params).id, PetInput.parse(req.body)));
  app.post(`${P}/pets/:id/vaccinations`, async (req) => customers.addVaccination(ctx, actorOf(req), Id.parse(req.params).id, VaccinationInput.parse(req.body)));
  app.delete(`${P}/pets/:id/vaccinations/:sub`, async (req) => {
    const p = Sub.parse(req.params);
    return customers.deleteVaccination(ctx, actorOf(req), p.id, p.sub);
  });
  app.post(`${P}/pets/:id/photo`, { bodyLimit: 2 * 1024 * 1024 }, async (req) => customers.setPetPhoto(ctx, actorOf(req), Id.parse(req.params).id, Photo.parse(req.body).data));
  app.get(`${P}/pets/:id/orders`, async (req) => {
    const a = actorOf(req);
    const id = Id.parse(req.params).id;
    return orders.listOrders(ctx, a, { q: '', kind: '', status: '', from: '', to: '' }).filter((o) => o.petId === id);
  });
  app.get(`${P}/photos/:id`, async (req, reply) => {
    const ph = customers.getPhoto(ctx, actorOf(req), Id.parse(req.params).id);
    return reply.header('Content-Type', ph.mime).header('Cache-Control', 'private, max-age=86400').send(ph.data);
  });

  // ---------- phiếu chung
  app.get(`${P}/today`, async (req) => today.todaySummary(ctx, actorOf(req)));
  app.get(`${P}/orders`, async (req) => orders.listOrders(ctx, actorOf(req), OrderQuery.parse(req.query)));
  app.get(`${P}/orders/export`, async (req, reply) => {
    const a = actorOf(req);
    requirePerm(a, 'report.view');
    const list = orders.listOrders(ctx, a, OrderQuery.parse(req.query), 5000);
    return xlsx(reply, `phieu_${shop.shopDay(ctx)}.xlsx`, await reports.ordersXlsx(ctx, list, reqLang(req)));
  });
  app.get(`${P}/orders/:id`, async (req) => orders.getOrder(ctx, actorOf(req), Id.parse(req.params).id));
  app.post(`${P}/orders/:id/pay`, async (req) => orders.pay(ctx, actorOf(req), Id.parse(req.params).id, PayInput.parse(req.body)));
  app.post(`${P}/orders/:id/discount`, async (req) => orders.setDiscount(ctx, actorOf(req), Id.parse(req.params).id, DiscountInput.parse(req.body)));
  app.post(`${P}/orders/:id/cancel`, async (req) => orders.cancelOrder(ctx, actorOf(req), Id.parse(req.params).id, CancelInput.parse(req.body)));
  app.post(`${P}/orders/:id/adjust`, async (req) => orders.adjustOrder(ctx, actorOf(req), Id.parse(req.params).id, AdjustInput.parse(req.body)));
  app.post(`${P}/orders/:id/lines`, async (req) => {
    const id = Id.parse(req.params).id;
    return orders.addExtra(ctx, actorOf(req), id, ExtraInput.parse(req.body), (o, sid) => {
      const pet = customers.petRow(ctx, o.pet_id);
      const g = ctx.db.get<{ size: string; long_coat: number }>('SELECT size, long_coat FROM groom_jobs WHERE order_id = ?', id);
      const info = g
        ? { species: pet.species, size: g.size as never, longCoat: !!g.long_coat }
        : { species: pet.species, size: customers.petDto(ctx, pet).size, longCoat: !!pet.long_coat };
      return groom.quoteFor(ctx, info, sid);
    });
  });
  app.post(`${P}/orders/:id/lines/:sub/approve`, async (req) => {
    const p = Sub.parse(req.params);
    return orders.approveLine(ctx, actorOf(req), p.id, p.sub, ApproveInput.parse(req.body));
  });
  app.post(`${P}/orders/:id/lines/:sub/remove`, async (req) => {
    const p = Sub.parse(req.params);
    return orders.removeLine(ctx, actorOf(req), p.id, p.sub, z.object({ reason: z.string().trim().max(300).default('') }).parse(req.body).reason);
  });
  app.post(`${P}/orders/:id/incidents`, async (req) => orders.addIncident(ctx, actorOf(req), Id.parse(req.params).id, IncidentInput.parse(req.body)));
  app.post(`${P}/orders/:id/incidents/:sub/ack`, async (req) => {
    const p = Sub.parse(req.params);
    return orders.ackIncident(ctx, actorOf(req), p.id, p.sub, AckInput.parse(req.body));
  });
  app.post(`${P}/orders/:id/photos`, { bodyLimit: 2 * 1024 * 1024 }, async (req) => {
    const b = Photo.parse(req.body);
    return orders.addOrderPhoto(ctx, actorOf(req), Id.parse(req.params).id, b.kind, b.data);
  });
  app.post(`${P}/retail`, async (req) => orders.createRetail(ctx, actorOf(req), RetailInput.parse(req.body)));

  // ---------- grooming
  app.get(`${P}/groom`, async (req) => groom.groomDay(ctx, actorOf(req), Day.parse(req.query).day ?? shop.shopDay(ctx)));
  app.post(`${P}/groom`, async (req) => groom.bookGroom(ctx, actorOf(req), GroomBookInput.parse(req.body)));
  app.put(`${P}/groom/:id`, async (req) => groom.editGroom(ctx, actorOf(req), Id.parse(req.params).id, GroomEditInput.parse(req.body)));
  app.post(`${P}/groom/:id/checkin`, async (req) => groom.checkInGroom(ctx, actorOf(req), Id.parse(req.params).id, CheckInGroomInput.parse(req.body)));
  app.post(`${P}/groom/:id/advance`, async (req) => {
    const b = z.object({ from: z.string().max(20) }).parse(req.body);
    return groom.advanceGroom(ctx, actorOf(req), Id.parse(req.params).id, b.from as OrderStatus);
  });
  app.post(`${P}/groom/:id/deliver`, async (req) => groom.deliverGroom(ctx, actorOf(req), Id.parse(req.params).id, CloseInput.parse(req.body)));

  // ---------- lưu trú
  app.get(`${P}/kennel-board`, async (req) => stays.kennelBoard(ctx, actorOf(req), Day.parse(req.query).day ?? shop.shopDay(ctx)));
  app.get(`${P}/stays`, async (req) => stays.staysInHouse(ctx, actorOf(req)));
  app.get(`${P}/stays/free-kennels`, async (req) => {
    const q = z
      .object({ petId: z.string().min(1).max(64), start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), end: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), exclude: z.string().max(64).optional() })
      .parse(req.query);
    return stays.freeKennels(ctx, actorOf(req), q.petId, q.start, q.end, q.exclude ?? null);
  });
  app.post(`${P}/stays`, async (req) => stays.bookStay(ctx, actorOf(req), StayBookInput.parse(req.body)));
  app.put(`${P}/stays/:id`, async (req) => stays.editStay(ctx, actorOf(req), Id.parse(req.params).id, StayEditInput.parse(req.body)));
  app.post(`${P}/stays/:id/kennel`, async (req) => stays.changeKennel(ctx, actorOf(req), Id.parse(req.params).id, ChangeKennelInput.parse(req.body)));
  app.post(`${P}/stays/:id/checkin`, async (req) => stays.checkInStay(ctx, actorOf(req), Id.parse(req.params).id));
  app.post(`${P}/stays/:id/checkout`, async (req) => stays.checkoutStay(ctx, actorOf(req), Id.parse(req.params).id, CloseInput.parse(req.body)));
  app.get(`${P}/stays/:id/meds`, async (req) => stays.listMeds(ctx, actorOf(req), Id.parse(req.params).id));
  app.post(`${P}/stays/:id/meds`, async (req) => stays.addMed(ctx, actorOf(req), Id.parse(req.params).id, MedInput.parse(req.body)));
  app.post(`${P}/stays/:id/meds/:sub/stop`, async (req) => {
    const p = Sub.parse(req.params);
    return stays.stopMed(ctx, actorOf(req), p.id, p.sub);
  });
  app.get(`${P}/stays/:id/logs`, async (req) => stays.listCareLogs(ctx, actorOf(req), Id.parse(req.params).id));
  app.post(`${P}/stays/:id/logs`, { bodyLimit: 2 * 1024 * 1024 }, async (req) => stays.addCareLog(ctx, actorOf(req), Id.parse(req.params).id, CareLogInput.parse(req.body)));
  app.get(`${P}/stays/:id/report`, async (req) => stays.careReport(ctx, actorOf(req), Id.parse(req.params).id, Day.parse(req.query).day ?? shop.shopDay(ctx)));

  // Mã VietQR cho khách chuyển khoản đúng số tiền (tạo ngay trên máy, không cần mạng)
  app.get(`${P}/vietqr`, async (req) => {
    actorOf(req);
    const q = z.object({ amount: z.coerce.number().int().min(0).max(1_000_000_000) }).parse(req.query);
    const s = shop.getShop(ctx);
    if (!s.bankBin || !s.bankAccountNo) return { payload: null };
    return { payload: buildVietQr({ bankBin: s.bankBin, accountNo: s.bankAccountNo, amountMinor: q.amount, content: 'Thanh toan dich vu' }), accountNo: s.bankAccountNo, accountName: s.bankAccountName };
  });

  // ---------- sao lưu (chủ cửa hàng): tạo bản sao lưu ngay và tải về
  app.get(`${P}/backups`, async (req) => {
    requirePerm(actorOf(req), 'settings.manage');
    return listBackups(backupOptions(ctx.opts.dataDir));
  });
  app.post(`${P}/backups`, async (req) => {
    const a = actorOf(req);
    requirePerm(a, 'settings.manage');
    const file = createBackup(ctx.db, backupOptions(ctx.opts.dataDir), 'thu-cong');
    ctx.audit(a, 'backup.create', 'backup', path.basename(file));
    return { name: path.basename(file) };
  });
  app.get(`${P}/backups/:name`, async (req, reply) => {
    requirePerm(actorOf(req), 'settings.manage');
    const name = z
      .object({ name: z.string().regex(/^petcare-[\w-]+\.db$/) })
      .parse(req.params).name;
    const opts = backupOptions(ctx.opts.dataDir);
    const file = path.join(opts.dir, name);
    if (!fs.existsSync(file)) throw notFound('Bản sao lưu');
    return reply
      .header('Content-Type', 'application/octet-stream')
      .header('Content-Disposition', `attachment; filename="${name}"`)
      .send(fs.createReadStream(file));
  });

  // ---------- thu chi, sổ quỹ, kiểm két
  app.get(`${P}/cash`, async (req) => cash.cashBook(ctx, actorOf(req), Day.parse(req.query).day ?? shop.shopDay(ctx)));
  app.post(`${P}/cash/entries`, async (req) => cash.addEntry(ctx, actorOf(req), CashEntryInput.parse(req.body)));
  app.delete(`${P}/cash/entries/:id`, async (req) => {
    cash.deleteEntry(ctx, actorOf(req), Id.parse(req.params).id);
    return { ok: true };
  });
  app.post(`${P}/cash/count`, async (req) => cash.countCash(ctx, actorOf(req), CashCountInput.parse(req.body)));

  // ---------- tiền công
  const Range = (q: unknown) => PeriodInput.parse(q);
  app.get(`${P}/payroll`, async (req) => {
    const r = Range(req.query);
    return payroll.payroll(ctx, actorOf(req), r.from, r.to);
  });
  app.post(`${P}/payroll/items`, async (req) => payroll.addItem(ctx, actorOf(req), PayrollItemInput.parse(req.body)));
  app.delete(`${P}/payroll/items/:id`, async (req) => {
    payroll.deleteItem(ctx, actorOf(req), Id.parse(req.params).id);
    return { ok: true };
  });
  app.get(`${P}/payroll/periods`, async (req) => payroll.listPeriods(ctx, actorOf(req)));
  app.post(`${P}/payroll/periods`, async (req) => {
    const r = Range(req.body);
    return payroll.closePeriod(ctx, actorOf(req), r.from, r.to);
  });
  app.post(`${P}/payroll/periods/:id/reopen`, async (req) => payroll.reopenPeriod(ctx, actorOf(req), Id.parse(req.params).id, ReopenInput.parse(req.body)));
  app.get(`${P}/staff/:id/rates`, async (req) => payroll.getRates(ctx, actorOf(req), Id.parse(req.params).id));
  app.get(`${P}/staff-salaries`, async (req) => payroll.currentSalaries(ctx, actorOf(req)));
  app.get(`${P}/staff/:id/salary`, async (req) => payroll.getSalary(ctx, actorOf(req), Id.parse(req.params).id));
  app.put(`${P}/staff/:id/salary`, async (req) => payroll.saveSalary(ctx, actorOf(req), Id.parse(req.params).id, StaffSalaryInput.parse(req.body)));
  app.put(`${P}/staff/:id/rates`, async (req) => payroll.saveRates(ctx, actorOf(req), Id.parse(req.params).id, StaffRatesInput.parse(req.body)));

  // ---------- báo cáo, xuất Excel
  app.get(`${P}/reports`, async (req) => {
    const r = Range(req.query);
    return reports.report(ctx, actorOf(req), r.from, r.to);
  });
  app.get(`${P}/reports/export`, async (req, reply) => {
    const r = Range(req.query);
    return xlsx(reply, `bao-cao_${r.from}_${r.to}.xlsx`, await reports.reportXlsx(ctx, actorOf(req), r.from, r.to, reqLang(req)));
  });
  app.get(`${P}/payroll/export`, async (req, reply) => {
    const r = Range(req.query);
    return xlsx(reply, `tien-cong_${r.from}_${r.to}.xlsx`, await reports.payrollXlsx(ctx, actorOf(req), r.from, r.to, reqLang(req)));
  });

  // ---------- cập nhật tức thời cho các màn hình đang mở (lịch grooming, sơ đồ chuồng, danh sách phiếu)
  const streams = new Set<() => void>();
  app.addHook('onClose', async () => {
    for (const end of [...streams]) end();
  });
  app.get(`${P}/events`, async (req, reply) => {
    actorOf(req);
    reply.hijack();
    const res = reply.raw;
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.write('event: hello\ndata: {}\n\n');
    const onChange = (kind: string) => res.write(`event: change\ndata: ${JSON.stringify({ kind })}\n\n`);
    ctx.events.on('change', onChange);
    const ping = setInterval(() => res.write(': ping\n\n'), 25_000);
    const stop = () => {
      clearInterval(ping);
      ctx.events.off('change', onChange);
      streams.delete(end);
    };
    const end = () => {
      stop();
      res.end();
    };
    streams.add(end);
    req.raw.on('close', stop);
  });
}
