// SPDX-License-Identifier: GPL-3.0-or-later
// Chủ nuôi, thu chi, tiền công, báo cáo (docs/02-dac-ta.md mục 4–5). Tiền là số nguyên đồng.
import { z } from 'zod';
import { COMMISSION_KINDS, type CommissionKind, type PayMethod, PAY_METHODS } from './catalog.ts';
import type { OrderKind } from './petcare.ts';

const str = (max: number) => z.string().trim().max(max);
const money = z.number().int().min(0).max(1_000_000_000);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày không hợp lệ');

// ---------- khách hàng
export const CustomerInput = z.object({
  name: str(80).default(''),
  phone: str(20)
    .default('')
    .transform((v) => v.replace(/[^\d+]/g, '')),
  note: str(500).default(''),
});
export interface CustomerDto {
  id: string;
  name: string;
  phone: string;
  note: string;
  visits: number;
  spent: number;
  pets: { id: string; name: string; species: string; biteWarning: boolean }[];
  lastVisitAt: number | null;
  createdAt: number;
}

// ---------- hoa hồng riêng theo thợ (TC-01)
export const StaffRatesInput = z.object({
  rates: z.array(z.object({ serviceId: z.string().min(1).max(64), kind: z.enum(COMMISSION_KINDS), value: money })).max(500),
});
export interface StaffRateDto {
  serviceId: string;
  kind: CommissionKind;
  value: number;
}

// ---------- thu chi
export const CASH_KINDS = ['in', 'out'] as const;
export type CashKind = (typeof CASH_KINDS)[number];
/** Nhóm gợi ý; người dùng gõ nhóm khác được. */
export const CASH_CATEGORIES: Record<CashKind, string[]> = {
  in: ['Thu khác'],
  out: ['Mặt bằng', 'Điện nước', 'Vật tư, dầu tắm', 'Nhập thức ăn', 'Lương', 'Tạm ứng', 'Nộp ngân hàng', 'Chi khác'],
};
export const CashEntryInput = z.object({
  kind: z.enum(CASH_KINDS),
  category: str(60).min(1, 'Chọn nhóm thu chi'),
  amount: money.min(1, 'Nhập số tiền'),
  method: z.enum(PAY_METHODS).default('cash'),
  note: str(300).default(''),
  day: day.optional(),
});
export interface CashEntryDto {
  id: string;
  day: string;
  kind: CashKind;
  category: string;
  amount: number;
  method: PayMethod;
  note: string;
  createdBy: string | null;
  createdAt: number;
}
export const CashCountInput = z.object({ day, counted: money, note: str(300).default('') });
export interface CashBookDto {
  day: string;
  /** Tồn đầu ngày = số kiểm két gần nhất trước ngày này (0 nếu chưa kiểm lần nào). */
  opening: number;
  openingFrom: string | null;
  /** Tiền mặt thu từ phiếu (cọc + thu − hoàn) trong ngày. */
  orderCash: number;
  cashIn: number;
  cashOut: number;
  expected: number;
  count: { counted: number; expected: number; diff: number; note: string; by: string | null; at: number } | null;
  entries: CashEntryDto[];
  /** Ngoài tiền mặt: chuyển khoản, thẻ của phiếu trong ngày (để đối chiếu sao kê). */
  orderTransfer: number;
  orderCard: number;
}

// ---------- tiền công
export const PAYROLL_KINDS = ['bonus', 'penalty', 'advance', 'salary'] as const;
export type PayrollKind = (typeof PAYROLL_KINDS)[number];
export const PAYROLL_KIND_LABELS: Record<PayrollKind, string> = { bonus: 'Thưởng', penalty: 'Phạt', advance: 'Tạm ứng', salary: 'Lương cứng' };
/** Lương cứng mỗi tháng của thợ, áp dụng từ ngày `from`. Bảng tiền công chia theo số ngày của kỳ trong tháng. */
export const StaffSalaryInput = z.object({ amount: money, from: day });
export interface StaffSalaryDto {
  /** Mức đang áp dụng hôm nay (0 = không có lương cứng). */
  amount: number;
  history: { from: string; amount: number; by: string | null }[];
}

export const PayrollItemInput = z.object({
  staffId: z.string().min(1).max(64),
  day,
  kind: z.enum(PAYROLL_KINDS),
  amount: money.min(1, 'Nhập số tiền'),
  note: str(300).default(''),
});
export interface PayrollItemDto {
  id: string;
  staffId: string;
  staffName: string;
  day: string;
  kind: PayrollKind;
  amount: number;
  note: string;
  createdBy: string | null;
  createdAt: number;
}
export interface PayrollRowDto {
  staffId: string;
  name: string;
  /** Số phiếu grooming đã giao có thợ này làm. */
  jobs: number;
  /** Tiền dịch vụ thợ làm, sau giảm giá. */
  revenue: number;
  commission: number;
  bonus: number;
  penalty: number;
  advance: number;
  salary: number;
  /** Còn nhận = hoa hồng + thưởng + lương cứng − phạt − tạm ứng. */
  net: number;
}
export interface PayrollDto {
  from: string;
  to: string;
  rows: PayrollRowDto[];
  total: Omit<PayrollRowDto, 'staffId' | 'name'>;
  items: PayrollItemDto[];
  /** Kỳ đã chốt giao với khoảng đang xem. */
  closed: PayrollPeriodDto[];
}
export const PeriodInput = z.object({ from: day, to: day }).refine((p) => p.from <= p.to, { message: 'Ngày bắt đầu phải trước ngày kết thúc' });
export const ReopenInput = z.object({ reason: str(300).min(1, 'Nhập lý do mở chốt') });
export interface PayrollPeriodDto {
  id: string;
  from: string;
  to: string;
  status: 'closed' | 'reopened';
  closedBy: string | null;
  closedAt: number;
  reopenedBy: string | null;
  reopenedAt: number | null;
  reopenReason: string | null;
}

export function payrollNet(r: Pick<PayrollRowDto, 'commission' | 'bonus' | 'salary' | 'penalty' | 'advance'>): number {
  return r.commission + r.bonus + r.salary - r.penalty - r.advance;
}

// ---------- báo cáo
export interface ReportDto {
  from: string;
  to: string;
  orders: number;
  cancelled: number;
  subtotal: number;
  discount: number;
  /** Doanh thu = phiếu đã chốt + cọc giữ lại khi hủy − điều chỉnh trả khách. */
  revenue: number;
  forfeit: number;
  adjusted: number;
  byKind: Record<OrderKind, { orders: number; revenue: number }>;
  byMethod: Record<PayMethod, number>;
  byDay: { day: string; orders: number; revenue: number }[];
  byStaff: { staffId: string; name: string; jobs: number; revenue: number; commission: number }[];
  services: { name: string; qty: number; amount: number }[];
  products: { name: string; qty: number; amount: number }[];
  /** Công suất chuồng: ngày-chuồng có thú / (số chuồng × số ngày). */
  kennel: { usedNights: number; capacityNights: number; rate: number };
  cash: { kind: CashKind; category: string; amount: number }[];
  cashIn: number;
  cashOut: number;
  commission: number;
  profit: number;
  newCustomers: number;
}
