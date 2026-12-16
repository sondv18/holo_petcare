// SPDX-License-Identifier: GPL-3.0-or-later
// Danh mục: dịch vụ (giá theo loài + hạng cân), nhân viên, hàng hóa, chuồng (docs/02-dac-ta.md mục 2). Tiền là số nguyên đồng.
import { z } from 'zod';

const str = (max: number) => z.string().trim().max(max);
const money = z.number().int().min(0).max(1_000_000_000);

// ---------- loài, hạng cân
export const SPECIES = ['dog', 'cat', 'other'] as const;
export type Species = (typeof SPECIES)[number];
export const SPECIES_LABELS: Record<Species, string> = { dog: 'Chó', cat: 'Mèo', other: 'Khác' };

export const SIZES = ['S', 'M', 'L', 'XL', 'XXL'] as const;
export type Size = (typeof SIZES)[number];

/** Ngưỡng cân (gam) của hạng S, M, L, XL; nặng hơn ngưỡng cuối là XXL. */
export const DEFAULT_SIZE_LIMITS: [number, number, number, number] = [5000, 10000, 20000, 35000];

/** BR-03: hạng cân theo cân nặng (gam). Bằng ngưỡng thì vẫn thuộc hạng nhỏ hơn. */
export function sizeOf(weightG: number, limits: readonly number[] = DEFAULT_SIZE_LIMITS): Size {
  for (let i = 0; i < limits.length; i++) if (weightG <= limits[i]!) return SIZES[i]!;
  return 'XXL';
}
export const sizeRank = (s: Size) => SIZES.indexOf(s);

// ---------- dịch vụ
export const COMMISSION_KINDS = ['percent', 'fixed'] as const;
export type CommissionKind = (typeof COMMISSION_KINDS)[number];
export const SERVICE_KINDS = ['groom', 'addon', 'stay'] as const;
export type ServiceKind = (typeof SERVICE_KINDS)[number];
export const SERVICE_KIND_LABELS: Record<ServiceKind, string> = { groom: 'Grooming', addon: 'Dịch vụ thêm', stay: 'Phụ thu lưu trú' };

export const PriceCellInput = z.object({
  species: z.enum(SPECIES),
  size: z.enum(SIZES),
  price: money,
  minutes: z.number().int().min(0).max(600),
});
export type PriceCell = z.infer<typeof PriceCellInput>;

export const ServiceInput = z.object({
  name: str(120).min(1, 'Nhập tên dịch vụ'),
  kind: z.enum(SERVICE_KINDS).default('groom'),
  /** Giá, thời lượng mặc định khi bảng giá không có ô cho loài + hạng cân. */
  price: money,
  minutes: z.number().int().min(0).max(600).default(30),
  /** Lông dài cộng thêm phần trăm giá và thời lượng theo cài đặt (BR-05). */
  coatSurcharge: z.boolean().default(true),
  prices: z.array(PriceCellInput).max(SIZES.length * SPECIES.length).default([]),
  commissionKind: z.enum(COMMISSION_KINDS).default('percent'),
  commissionValue: money.default(0),
  sort: z.number().int().min(0).max(100000).default(0),
  active: z.boolean().default(true),
});
export interface ServiceDto extends z.infer<typeof ServiceInput> {
  id: string;
}

export interface Quote {
  price: number;
  minutes: number;
}

/** BR-04, BR-05: giá và thời lượng một dịch vụ cho thú cưng theo loài, hạng cân, lông. */
export function quoteService(
  sv: Pick<ServiceDto, 'price' | 'minutes' | 'prices' | 'coatSurcharge'>,
  species: Species,
  size: Size,
  longCoat: boolean,
  longCoatPct: number,
): Quote {
  const cell = sv.prices.find((p) => p.species === species && p.size === size);
  let price = cell ? cell.price : sv.price;
  let minutes = cell ? cell.minutes : sv.minutes;
  if (longCoat && sv.coatSurcharge && longCoatPct > 0) {
    price = Math.round((price * (100 + longCoatPct)) / 100);
    minutes = Math.round((minutes * (100 + longCoatPct)) / 100);
  }
  return { price, minutes };
}

// ---------- nhân viên
export const StaffInput = z.object({
  name: str(80).min(1, 'Nhập tên nhân viên'),
  phone: str(30).default(''),
  userId: z
    .string()
    .max(64)
    .nullish()
    .transform((v) => v || null),
  sort: z.number().int().min(0).max(100000).default(0),
  active: z.boolean().default(true),
  /** Thợ grooming: được phân phiếu grooming, tính hoa hồng. */
  isGroomer: z.boolean().default(true),
});
export interface StaffDto extends z.infer<typeof StaffInput> {
  id: string;
}

// ---------- hàng hóa (thức ăn, phụ kiện)
export const ProductInput = z.object({
  name: str(120).min(1, 'Nhập tên hàng'),
  sku: str(40).default(''),
  group: str(60).default(''),
  unit: str(20).default('cái'),
  price: money,
  cost: money.default(0),
  active: z.boolean().default(true),
});
export interface ProductDto extends z.infer<typeof ProductInput> {
  id: string;
  stock: number;
}
export const StockInput = z.object({
  productId: z.string().min(1).max(64),
  kind: z.enum(['in', 'adjust']),
  /** Nhập kho: số dương. Kiểm kho: chênh lệch (âm hoặc dương). */
  qty: z.number().int().min(-100000).max(100000),
  note: str(300).default(''),
});

// ---------- chuồng / phòng lưu trú
export const KennelInput = z.object({
  name: str(40).min(1, 'Nhập tên chuồng'),
  /** Hạng cân lớn nhất chuồng chứa được (BR-21). */
  size: z.enum(SIZES),
  species: z.enum(['any', 'dog', 'cat']).default('any'),
  dailyRate: money,
  sort: z.number().int().min(0).max(100000).default(0),
  active: z.boolean().default(true),
});
export interface KennelDto extends z.infer<typeof KennelInput> {
  id: string;
}

// ---------- thanh toán
export const PAY_METHODS = ['cash', 'transfer', 'card'] as const;
export type PayMethod = (typeof PAY_METHODS)[number];
export const PAY_METHOD_LABELS: Record<PayMethod, string> = { cash: 'Tiền mặt', transfer: 'Chuyển khoản', card: 'Thẻ' };

/** Ngày yyyy-mm-dd theo múi giờ (không phụ thuộc múi giờ của máy). */
export function dayOf(ms: number, timeZone?: string): string {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: timeZone || undefined, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(ms));
  const get = (k: string) => p.find((x) => x.type === k)!.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** Số ngày giữa hai ngày yyyy-mm-dd (b − a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Hoa hồng một dòng: phần trăm trên số tiền sau giảm giá, hoặc cố định theo số lần làm. */
export function lineCommission(kind: CommissionKind, value: number, amountAfterDiscount: number, qty: number): number {
  return kind === 'percent' ? Math.round((amountAfterDiscount * Math.min(value, 100)) / 100) : value * qty;
}

/** Chia giảm giá của phiếu cho các dòng theo tỷ lệ tiền, tổng khớp từng đồng. */
export function splitDiscount(amounts: number[], discount: number): number[] {
  const total = amounts.reduce((a, b) => a + b, 0);
  if (!total || !discount) return amounts.map(() => 0);
  const parts = amounts.map((a) => Math.floor((a * discount) / total));
  let rest = discount - parts.reduce((a, b) => a + b, 0);
  const order = amounts.map((a, i) => [a, i] as const).sort((x, y) => y[0] - x[0]);
  for (let k = 0; rest > 0; k = (k + 1) % order.length, rest--) {
    const i = order[k]![1];
    parts[i] = parts[i]! + 1;
  }
  return parts;
}
