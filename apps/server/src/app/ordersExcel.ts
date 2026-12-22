// SPDX-License-Identifier: GPL-3.0-or-later
// Xuất Excel danh sách đơn (phiếu) hằng ngày, cất cạnh bản sao lưu (tùy chọn trong Cài đặt, mặc định bật).
// File Excel đọc được bằng Excel/Google Sheets mà không cần phần mềm: phòng khi máy hỏng hoặc cần đối chiếu nhanh.
//
// KHUÔN CHUNG cho các app HOLO: phần riêng của từng ngành chỉ là hàm dailyOrderSheets() bên dưới
// (đơn là gì, cột nào). Phần còn lại (lịch xuất, tên file, giữ 5 bản, tải về) giữ nguyên.
// Họ app này không có thư mục sao lưu ngoài riêng: muốn cất ra USB/ổ khác thì đặt PC_BACKUP_DIR, file Excel nằm trong <thư mục đó>/excel.
import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';
import { ORDER_KIND_LABELS, PAY_METHOD_LABELS, STATUS_LABELS, type OrderKind, type OrderStatus, type PayMethod } from '@petcare/shared';
import type { Actor, AppContext } from '../core/context.ts';
import { backupOptions } from '../core/backup.ts';
import { badRequest, notFound } from '../core/errors.ts';
import type { Row } from '../db/database.ts';
import { requirePerm } from './perm.ts';
import { getShop, shopDay } from './shop.ts';

/** Số file Excel giữ lại. */
export const ORDERS_EXCEL_KEEP = 5;
/** Khi máy tắt nhiều ngày, lúc bật lại xuất bù tối đa từng này ngày gần nhất. */
const CATCH_UP_DAYS = ORDERS_EXCEL_KEEP;
const SETTING = 'backupOrdersExcel';
const NAME_RE = /^DonHang_\d{4}-\d{2}-\d{2}\.xlsx$/;

type ColType = 'text' | 'money' | 'number' | 'datetime';
export interface Sheet {
  title: string;
  columns: { key: string; header: string; type?: ColType }[];
  rows: Record<string, string | number | null>[];
}

export function ordersExcelEnabled(ctx: AppContext): boolean {
  return ctx.getSetting<boolean>(SETTING, true);
}

export function setOrdersExcelEnabled(ctx: AppContext, actor: Actor, enabled: boolean): void {
  requirePerm(actor, 'settings.manage');
  ctx.db.tx(() => {
    ctx.setSetting(SETTING, enabled);
    ctx.audit(actor, 'settings.orders_excel', 'settings', SETTING, { enabled });
  });
}

export function ordersExcelDir(ctx: AppContext): string {
  const d = path.join(backupOptions(ctx.opts.dataDir).dir, 'excel');
  fs.mkdirSync(d, { recursive: true });
  return d;
}

const fileName = (day: string) => `DonHang_${day}.xlsx`;

/** Cộng/trừ ngày trên lịch (yyyy-mm-dd), không phụ thuộc múi giờ. */
function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Giờ theo múi giờ của cửa hàng, dạng hh:mm dd/mm/yyyy. */
function hm(ctx: AppContext, ms: number | null | undefined): string {
  if (!ms) return '';
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: getShop(ctx).timezone || undefined, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(ms);
  const g = (k: string) => p.find((x) => x.type === k)!.value;
  return `${g('hour')}:${g('minute')} ${g('day')}/${g('month')}/${g('year')}`;
}

const PAY_KIND: Record<string, string> = { deposit: 'Đặt cọc', payment: 'Thanh toán', refund: 'Hoàn tiền' };
const LINE_KIND: Record<string, string> = { service: 'Dịch vụ', product: 'Hàng bán', boarding: 'Tiền lưu trú', surcharge: 'Phụ thu' };
const APPROVAL: Record<string, string> = { none: '', pending: 'Phát sinh chờ chủ đồng ý', approved: 'Phát sinh chủ đã đồng ý', declined: 'Phát sinh chủ không đồng ý' };
const CLOSED: Record<string, string> = { done: 'Hoàn tất', cancelled: 'Hủy', no_show: 'Không đến' };

/**
 * PHẦN RIÊNG TỪNG APP: các trang tính cho đơn của một ngày.
 * HOLO Petcare: đơn = phiếu grooming, lưu trú, bán hàng có phát sinh trong ngày (tạo phiếu, chốt/hủy hoặc thu tiền).
 * Trang Phiếu (mỗi phiếu một dòng, cả phiếu đã hủy kèm lý do) + Dịch vụ & hàng + Thu tiền trong ngày.
 */
export function dailyOrderSheets(ctx: AppContext, day: string): Sheet[] {
  const orders = ctx.db.all<Row>(
    `SELECT o.*, c.name AS customer_name, c.phone AS customer_phone, p.name AS pet_name,
       (SELECT COALESCE(SUM(CASE WHEN y.kind = 'refund' THEN -y.amount ELSE y.amount END),0) FROM payments y WHERE y.order_id = o.id) AS paid_total,
       (SELECT COALESCE(SUM(CASE WHEN y.kind = 'refund' THEN -y.amount ELSE y.amount END),0) FROM payments y WHERE y.order_id = o.id AND y.day = ?) AS paid_day,
       EXISTS (SELECT 1 FROM payments y WHERE y.order_id = o.id AND y.day = ?) AS has_pay
     FROM orders o LEFT JOIN customers c ON c.id = o.customer_id LEFT JOIN pets p ON p.id = o.pet_id
     WHERE o.day = ? OR o.closed_day = ? OR EXISTS (SELECT 1 FROM payments y WHERE y.order_id = o.id AND y.day = ?)
     ORDER BY o.created_at`,
    day,
    day,
    day,
    day,
    day,
  );
  const ids = orders.map((o) => o.id as string);
  const lines = ids.length
    ? ctx.db.all<Row>(
        `SELECT l.*, o.code, s.name AS staff_name FROM order_lines l JOIN orders o ON o.id = l.order_id LEFT JOIN staff s ON s.id = l.staff_id
         WHERE l.order_id IN (${ids.map(() => '?').join(',')}) ORDER BY o.created_at, l.sort, l.created_at`,
        ...ids,
      )
    : [];
  const pays = ctx.db.all<Row>(
    `SELECT y.*, o.code, u.full_name AS by_name FROM payments y JOIN orders o ON o.id = y.order_id LEFT JOIN users u ON u.id = y.created_by
     WHERE y.day = ? ORDER BY y.created_at`,
    day,
  );
  const cancelled = (s: string) => s === 'cancelled' || s === 'no_show';
  return [
    {
      title: 'Phiếu',
      columns: [
        { key: 'code', header: 'Mã phiếu' },
        { key: 'createdAt', header: 'Giờ tạo', type: 'datetime' },
        { key: 'what', header: 'Phát sinh trong ngày' },
        { key: 'kind', header: 'Loại phiếu' },
        { key: 'status', header: 'Trạng thái' },
        { key: 'customer', header: 'Chủ nuôi' },
        { key: 'phone', header: 'Số điện thoại' },
        { key: 'pet', header: 'Thú cưng' },
        { key: 'subtotal', header: 'Tạm tính', type: 'money' },
        { key: 'discount', header: 'Giảm giá', type: 'money' },
        { key: 'total', header: 'Tổng tiền', type: 'money' },
        { key: 'paidDay', header: 'Thu trong ngày', type: 'money' },
        { key: 'paid', header: 'Đã thu', type: 'money' },
        { key: 'forfeit', header: 'Giữ cọc', type: 'money' },
        { key: 'closedAt', header: 'Giờ chốt', type: 'datetime' },
        { key: 'note', header: 'Ghi chú' },
      ],
      rows: orders.map((o) => {
        const what: string[] = [];
        if (o.day === day) what.push('Tạo phiếu');
        if (o.closed_day === day) what.push(CLOSED[o.status] ?? 'Chốt');
        if (o.has_pay) what.push('Thu/hoàn tiền');
        return {
          code: o.code,
          createdAt: hm(ctx, o.created_at),
          what: what.join(', '),
          kind: ORDER_KIND_LABELS[o.kind as OrderKind] ?? o.kind,
          status: STATUS_LABELS[o.status as OrderStatus] ?? o.status,
          customer: o.customer_name ?? '',
          phone: o.customer_phone ?? '',
          pet: o.pet_name ?? '',
          subtotal: o.subtotal,
          discount: o.discount,
          total: cancelled(o.status) ? 0 : o.total,
          paidDay: o.paid_day,
          paid: o.paid_total,
          forfeit: o.forfeit,
          closedAt: hm(ctx, o.closed_at ?? o.cancelled_at),
          note: cancelled(o.status) ? `Lý do hủy: ${o.cancel_reason ?? ''}` : [o.discount_reason && `Giảm giá: ${o.discount_reason}`, o.note].filter(Boolean).join('; '),
        };
      }),
    },
    {
      title: 'Dịch vụ & hàng',
      columns: [
        { key: 'code', header: 'Mã phiếu' },
        { key: 'kind', header: 'Loại' },
        { key: 'name', header: 'Tên' },
        { key: 'qty', header: 'Số lượng', type: 'number' },
        { key: 'price', header: 'Đơn giá', type: 'money' },
        { key: 'amount', header: 'Thành tiền', type: 'money' },
        { key: 'discount', header: 'Giảm giá phân bổ', type: 'money' },
        { key: 'staff', header: 'Nhân viên' },
        { key: 'approval', header: 'Phát sinh' },
      ],
      rows: lines.map((l) => ({
        code: l.code,
        kind: LINE_KIND[l.kind] ?? l.kind,
        name: l.name,
        qty: l.qty,
        price: l.price,
        amount: l.amount,
        discount: l.discount_share,
        staff: l.staff_name ?? '',
        approval: APPROVAL[l.approval] ?? l.approval,
      })),
    },
    {
      title: 'Thu tiền',
      columns: [
        { key: 'code', header: 'Mã phiếu' },
        { key: 'at', header: 'Giờ', type: 'datetime' },
        { key: 'kind', header: 'Loại' },
        { key: 'method', header: 'Hình thức' },
        { key: 'amount', header: 'Số tiền', type: 'money' },
        { key: 'by', header: 'Người thu' },
        { key: 'note', header: 'Ghi chú' },
      ],
      rows: pays.map((p) => ({
        code: p.code,
        at: hm(ctx, p.created_at),
        kind: PAY_KIND[p.kind] ?? p.kind,
        method: PAY_METHOD_LABELS[p.method as PayMethod] ?? p.method,
        amount: p.kind === 'refund' ? -p.amount : p.amount,
        by: p.by_name ?? '',
        note: p.note,
      })),
    },
  ];
}

async function toXlsx(sheets: Sheet[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  for (const s of sheets) {
    const ws = wb.addWorksheet(s.title.slice(0, 31), { views: [{ state: 'frozen', ySplit: 1 }] });
    ws.columns = s.columns.map((c) => ({
      key: c.key,
      header: c.header,
      width: c.type === 'datetime' ? 18 : c.type === 'money' ? 16 : c.type === 'number' ? 10 : Math.max(14, c.header.length + 2),
      style: c.type === 'money' ? { numFmt: '#,##0' } : {},
    }));
    const h = ws.getRow(1);
    h.font = { bold: true };
    h.eachCell((c) => {
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
    });
    for (const r of s.rows) ws.addRow(r);
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

function prune(dir: string): void {
  const files = fs
    .readdirSync(dir)
    .filter((f) => NAME_RE.test(f))
    .sort()
    .reverse();
  for (const f of files.slice(ORDERS_EXCEL_KEEP)) fs.rmSync(path.join(dir, f), { force: true });
}

/** Ghi file Excel của một ngày (yyyy-mm-dd, ghi đè nếu đã có). Ngày không có đơn thì không tạo file. Trả tên file hoặc null. */
export async function exportOrdersExcel(ctx: AppContext, day: string): Promise<string | null> {
  const sheets = dailyOrderSheets(ctx, day);
  if (sheets.every((s) => s.rows.length === 0)) return null;
  const name = fileName(day);
  const dir = ordersExcelDir(ctx);
  const tmp = path.join(dir, `${name}.tmp`);
  fs.writeFileSync(tmp, await toXlsx(sheets));
  fs.renameSync(tmp, path.join(dir, name));
  prune(dir);
  return name;
}

/**
 * Gọi định kỳ. Xuất các ngày đã kết thúc chưa xuất, tối đa CATCH_UP_DAYS ngày gần nhất.
 * Ngày hôm nay chưa xuất vì tiệm còn đang làm.
 */
export async function runDailyOrdersExcel(ctx: AppContext): Promise<string[]> {
  if (!ordersExcelEnabled(ctx)) return [];
  const today = shopDay(ctx);
  const yesterday = addDays(today, -1);
  const last = ctx.getMeta('orders_excel_last_day') ?? '';
  if (last >= yesterday) return [];
  const done: string[] = [];
  for (let back = CATCH_UP_DAYS; back >= 1; back--) {
    const day = addDays(today, -back);
    if (day <= last) continue;
    const name = await exportOrdersExcel(ctx, day);
    if (name) done.push(name);
  }
  ctx.setMeta('orders_excel_last_day', yesterday);
  return done;
}

/** Kiểm tra mỗi giờ (lần đầu sau 1 phút). */
export function scheduleDailyOrdersExcel(ctx: AppContext, log: (msg: string, err?: unknown) => void): NodeJS.Timeout {
  const tick = () => {
    runDailyOrdersExcel(ctx).then(
      (done) => done.length && log(`orders excel ok: ${done.join(', ')}`),
      (e) => log('orders excel failed', e),
    );
  };
  setTimeout(tick, 60_000).unref();
  const t = setInterval(tick, 3600_000);
  t.unref();
  return t;
}

export function listOrdersExcel(ctx: AppContext, actor: Actor) {
  requirePerm(actor, 'settings.manage');
  const dir = ordersExcelDir(ctx);
  const items = fs
    .readdirSync(dir)
    .filter((f) => NAME_RE.test(f))
    .sort()
    .reverse()
    .map((f) => {
      const st = fs.statSync(path.join(dir, f));
      return { name: f, size: st.size, createdAt: st.mtimeMs };
    });
  return { enabled: ordersExcelEnabled(ctx), keep: ORDERS_EXCEL_KEEP, items };
}

export function readOrdersExcel(ctx: AppContext, actor: Actor, name: string): Buffer {
  requirePerm(actor, 'settings.manage');
  if (!NAME_RE.test(name)) throw badRequest('Tên file không hợp lệ');
  const f = path.join(ordersExcelDir(ctx), name);
  if (!fs.existsSync(f)) throw notFound('File');
  return fs.readFileSync(f);
}
