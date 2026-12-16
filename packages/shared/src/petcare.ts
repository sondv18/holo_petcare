// SPDX-License-Identifier: GPL-3.0-or-later
// Nghiệp vụ thú cưng: hồ sơ, tiêm phòng, phiếu grooming, lưu trú, nhật ký chăm sóc, bán hàng, thanh toán
// (docs/02-dac-ta.md). Tiền là số nguyên đồng, thời gian mili-giây UTC, ngày dạng yyyy-mm-dd theo múi giờ cửa hàng.
import { z } from 'zod';
import { DEFAULT_SIZE_LIMITS, PAY_METHODS, SIZES, SPECIES, type PayMethod, type Size, type Species } from './catalog.ts';

const str = (max: number) => z.string().trim().max(max);
const money = z.number().int().min(0).max(1_000_000_000);
const id = z.string().min(1).max(64);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày không hợp lệ');
const optDay = z
  .string()
  .regex(/^(\d{4}-\d{2}-\d{2})?$/, 'Ngày không hợp lệ')
  .nullish()
  .transform((v) => v || null);
const clientKey = z.string().min(8).max(64);

// ---------- cài đặt nghiệp vụ
export const PolicySchema = z.object({
  /** Ngưỡng cân (gam) của hạng S, M, L, XL (BR-03). */
  sizeLimits: z
    .array(z.number().int().min(100).max(200_000))
    .length(4)
    .refine((a) => a.every((x, i) => i === 0 || x > a[i - 1]!), { message: 'Ngưỡng cân phải tăng dần' })
    .default([...DEFAULT_SIZE_LIMITS]),
  /** Lông dài cộng thêm phần trăm giá và thời lượng (BR-05). */
  longCoatPct: z.number().int().min(0).max(200).default(20),
  /** Vắc xin bắt buộc khi lưu trú, theo loài (BR-23). */
  requiredVaccines: z
    .object({ dog: z.array(str(60)).max(10), cat: z.array(str(60)).max(10), other: z.array(str(60)).max(10) })
    .default({ dog: ['Dại', 'Đa giá'], cat: ['Dại', 'Đa giá'], other: [] }),
  /** Giờ mở cửa, đóng cửa (phút trong ngày) để gợi ý khung đặt lịch. */
  openMinute: z.number().int().min(0).max(1439).default(480),
  closeMinute: z.number().int().min(1).max(1440).default(1200),
  /** Nhắc tiêm phòng trước khi hết hạn bao nhiêu ngày. */
  vaccineRemindDays: z.number().int().min(1).max(180).default(30),
});
export type Policy = z.infer<typeof PolicySchema>;
export const DEFAULT_POLICY: Policy = PolicySchema.parse({});

// ---------- thú cưng
export const SEXES = ['male', 'female', 'unknown'] as const;
export const SEX_LABELS: Record<(typeof SEXES)[number], string> = { male: 'Đực', female: 'Cái', unknown: 'Chưa rõ' };
export const TEMPERS = ['friendly', 'shy', 'aggressive'] as const;
export type Temper = (typeof TEMPERS)[number];
export const TEMPER_LABELS: Record<Temper, string> = { friendly: 'Thân thiện', shy: 'Nhút nhát', aggressive: 'Dữ, dễ cắn' };

export const PetInput = z.object({
  customerId: id,
  name: str(60).min(1, 'Nhập tên thú cưng'),
  species: z.enum(SPECIES),
  breed: str(60).default(''),
  sex: z.enum(SEXES).default('unknown'),
  birthDay: optDay,
  /** Cân nặng gam (BR-03). */
  weightG: z.number().int().min(0).max(200_000).default(0),
  longCoat: z.boolean().default(false),
  color: str(40).default(''),
  neutered: z.boolean().default(false),
  temper: z.enum(TEMPERS).default('friendly'),
  /** Cảnh báo cắn: hiện đỏ trên mọi phiếu (BR-06). */
  biteWarning: z.boolean().default(false),
  allergies: str(300).default(''),
  /** Ghi chú sức khỏe do chủ cung cấp. */
  healthNote: str(500).default(''),
  /** Yêu cầu chăm sóc riêng (thức ăn, thói quen). */
  careNote: str(500).default(''),
  active: z.boolean().default(true),
});
export interface VaccinationDto {
  id: string;
  vaccine: string;
  givenDay: string;
  expiresDay: string;
  note: string;
  createdBy: string | null;
}
export interface PetDto extends z.infer<typeof PetInput> {
  id: string;
  ownerName: string;
  ownerPhone: string;
  size: Size;
  hasPhoto: boolean;
  photoId: string | null;
  vaccinations: VaccinationDto[];
  lastVisitAt: number | null;
  createdAt: number;
}
export const VaccinationInput = z
  .object({ vaccine: str(60).min(1, 'Nhập tên vắc xin'), givenDay: day, expiresDay: day, note: str(200).default('') })
  .refine((v) => v.expiresDay > v.givenDay, { message: 'Ngày hết hạn phải sau ngày tiêm' });

/** Tuổi tính theo tháng tới ngày `today`. */
export function ageMonths(birthDay: string | null, today: string): number | null {
  if (!birthDay) return null;
  const [y1, m1, d1] = birthDay.split('-').map(Number) as [number, number, number];
  const [y2, m2, d2] = today.split('-').map(Number) as [number, number, number];
  const m = (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0);
  return m < 0 ? 0 : m;
}

export interface VaccineProblem {
  vaccine: string;
  /** missing: chưa có mũi nào; expired: mũi mới nhất hết hạn trước ngày `until`. */
  kind: 'missing' | 'expired';
  expiresDay: string | null;
}

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .trim();

/** BR-23: các vắc xin bắt buộc thiếu hoặc hết hạn trước ngày `until` (so tên không dấu, không phân biệt hoa thường). */
export function vaccineProblems(vaccinations: Pick<VaccinationDto, 'vaccine' | 'expiresDay'>[], required: string[], until: string): VaccineProblem[] {
  const out: VaccineProblem[] = [];
  for (const need of required) {
    const hits = vaccinations.filter((v) => fold(v.vaccine) === fold(need));
    if (!hits.length) {
      out.push({ vaccine: need, kind: 'missing', expiresDay: null });
      continue;
    }
    const latest = hits.reduce((a, b) => (b.expiresDay > a.expiresDay ? b : a));
    if (latest.expiresDay < until) out.push({ vaccine: need, kind: 'expired', expiresDay: latest.expiresDay });
  }
  return out;
}

// ---------- phiếu (grooming, lưu trú, bán hàng)
export const ORDER_KINDS = ['groom', 'stay', 'retail'] as const;
export type OrderKind = (typeof ORDER_KINDS)[number];
export const ORDER_KIND_LABELS: Record<OrderKind, string> = { groom: 'Grooming', stay: 'Lưu trú', retail: 'Bán hàng' };

/** BR-10: luồng grooming. */
export const GROOM_FLOW = ['booked', 'checked_in', 'bathing', 'drying', 'trimming', 'checking', 'ready', 'done'] as const;
export const STAY_FLOW = ['booked', 'checked_in', 'done'] as const;
export type OrderStatus = (typeof GROOM_FLOW)[number] | 'cancelled' | 'no_show';
export const STATUS_LABELS: Record<OrderStatus, string> = {
  booked: 'Đã đặt',
  checked_in: 'Đã nhận',
  bathing: 'Đang tắm',
  drying: 'Đang sấy',
  trimming: 'Cắt tỉa',
  checking: 'Kiểm tra',
  ready: 'Chờ giao',
  done: 'Hoàn tất',
  cancelled: 'Đã hủy',
  no_show: 'Không đến',
};
/** Trạng thái kế tiếp trong luồng grooming (BR-10). Chỉ đi tiếp từng bước, không nhảy cóc. */
export function nextGroomStatus(s: OrderStatus): OrderStatus | null {
  const i = (GROOM_FLOW as readonly string[]).indexOf(s);
  if (i < 0 || i >= GROOM_FLOW.length - 2) return null; // từ 'ready' sang 'done' phải qua thanh toán giao
  return GROOM_FLOW[i + 1]!;
}

export const LINE_KINDS = ['service', 'product', 'boarding', 'surcharge'] as const;
export type LineKind = (typeof LINE_KINDS)[number];
/** Phát sinh thêm sau khi nhận thú: chờ chủ đồng ý mới tính tiền (BR-13). */
export type Approval = 'none' | 'pending' | 'approved' | 'declined';

export interface OrderLineDto {
  id: string;
  kind: LineKind;
  refId: string | null;
  name: string;
  price: number;
  qty: number;
  amount: number;
  minutes: number;
  staffId: string | null;
  staffName: string | null;
  commission: number;
  approval: Approval;
  approvalNote: string;
  /** Tính vào tổng tiền: không phải phát sinh đang chờ hoặc bị từ chối. */
  billable: boolean;
}
export interface PaymentDto {
  id: string;
  kind: 'deposit' | 'payment' | 'refund';
  method: PayMethod;
  amount: number;
  day: string;
  note: string;
  createdBy: string | null;
  createdAt: number;
}
export interface IncidentDto {
  id: string;
  note: string;
  createdBy: string | null;
  createdAt: number;
  ackAt: number | null;
  ackNote: string;
  ackBy: string | null;
}
export interface OrderEventDto {
  kind: string;
  fromStatus: string | null;
  toStatus: string | null;
  note: string;
  by: string | null;
  at: number;
}
export interface AdjustmentDto {
  id: string;
  amount: number;
  reason: string;
  method: PayMethod;
  day: string;
  by: string | null;
  at: number;
}
export interface GroomInfoDto {
  scheduledAt: number;
  minutes: number;
  groomerId: string | null;
  groomerName: string | null;
  weightG: number;
  size: Size;
  longCoat: boolean;
  intakeNote: string;
}
export interface StayInfoDto {
  kennelId: string;
  kennelName: string;
  startDay: string;
  endDay: string;
  checkinAt: number | null;
  checkoutAt: number | null;
  dailyRate: number;
  feeding: string;
  /** Số ngày tính tiền dự kiến (BR-24). */
  days: number;
}
export interface OrderDto {
  id: string;
  code: string;
  kind: OrderKind;
  status: OrderStatus;
  day: string;
  customerId: string | null;
  customerName: string | null;
  customerPhone: string | null;
  petId: string | null;
  petName: string | null;
  petSpecies: Species | null;
  petBreed: string | null;
  biteWarning: boolean;
  allergies: string;
  subtotal: number;
  discount: number;
  discountReason: string;
  total: number;
  /** Đã thu = cọc + thu − hoàn. */
  paid: number;
  /** Còn phải thu (âm = phải hoàn khách). */
  due: number;
  forfeit: number;
  adjusted: number;
  note: string;
  lines: OrderLineDto[];
  payments: PaymentDto[];
  incidents: IncidentDto[];
  events: OrderEventDto[];
  adjustments: AdjustmentDto[];
  photos: { id: string; kind: string; createdAt: number }[];
  groom: GroomInfoDto | null;
  stay: StayInfoDto | null;
  closedDay: string | null;
  createdBy: string | null;
  createdAt: number;
  updatedAt: number;
  cancelReason: string | null;
}

export const LineInput = z.object({
  kind: z.enum(['service', 'product', 'surcharge']),
  /** Dịch vụ hoặc hàng; phụ thu tự do thì để trống và nhập tên. */
  refId: id.nullish(),
  name: str(120).default(''),
  qty: z.number().int().min(1).max(999).default(1),
  /** Bỏ trống = giá theo bảng giá (dịch vụ theo loài + hạng cân). Khác bảng giá cần quyền sửa giá. */
  price: money.optional(),
  staffId: id.nullish(),
});

export const GroomBookInput = z.object({
  clientKey,
  petId: id,
  scheduledAt: z.number().int().min(0),
  groomerId: id.nullish(),
  /** Dịch vụ grooming chọn khi đặt. */
  serviceIds: z.array(id).min(1, 'Chọn ít nhất một dịch vụ').max(20),
  note: str(500).default(''),
  /** Nhận ngay (khách đến trực tiếp). */
  walkIn: z.boolean().default(false),
});
export const GroomEditInput = z.object({
  scheduledAt: z.number().int().min(0),
  groomerId: id.nullish(),
  serviceIds: z.array(id).min(1, 'Chọn ít nhất một dịch vụ').max(20),
  note: str(500).default(''),
});
export const CheckInGroomInput = z.object({
  /** Cân lại lúc nhận: giá tính theo cân này (BR-11). 0 = giữ cân trong hồ sơ. */
  weightG: z.number().int().min(0).max(200_000).default(0),
  intakeNote: str(1000).default(''),
});
export const ExtraInput = LineInput.extend({ clientKey });
export const ApproveInput = z.object({ approve: z.boolean(), note: str(300).min(1, 'Ghi cách chủ xác nhận (gọi điện, nhắn tin, tại quầy)') });
export const IncidentInput = z.object({ clientKey, note: str(1000).min(1, 'Mô tả sự cố') });
export const AckInput = z.object({ note: str(300).min(1, 'Ghi cách đã báo chủ') });

export const StayBookInput = z
  .object({
    clientKey,
    petId: id,
    kennelId: id,
    startDay: day,
    endDay: day,
    dailyRate: money.optional(),
    feeding: str(500).default(''),
    note: str(500).default(''),
  })
  .refine((v) => v.endDay > v.startDay, { message: 'Ngày trả phải sau ngày nhận' });
export const StayEditInput = z
  .object({ kennelId: id, startDay: day, endDay: day, dailyRate: money.optional(), feeding: str(500).default(''), note: str(500).default('') })
  .refine((v) => v.endDay > v.startDay, { message: 'Ngày trả phải sau ngày nhận' });

export const MedInput = z.object({
  name: str(120).min(1, 'Nhập tên thuốc'),
  dose: str(120).min(1, 'Nhập liều dùng'),
  schedule: str(200).min(1, 'Nhập giờ cho uống'),
  /** Nguồn chỉ dẫn hợp lệ: đơn thú y, chủ dặn có ký nhận (BR-28). */
  source: str(200).min(1, 'Nhập nguồn chỉ dẫn (đơn thú y, chủ nuôi dặn)'),
});
export interface MedDto extends z.infer<typeof MedInput> {
  id: string;
  active: boolean;
  createdBy: string | null;
  createdAt: number;
}
export const CARE_KINDS = ['meal', 'potty', 'med', 'walk', 'note'] as const;
export type CareKind = (typeof CARE_KINDS)[number];
export const CARE_KIND_LABELS: Record<CareKind, string> = { meal: 'Ăn', potty: 'Đi vệ sinh', med: 'Cho uống thuốc', walk: 'Dắt đi dạo', note: 'Ghi chú' };
export const CareLogInput = z.object({
  clientKey,
  kind: z.enum(CARE_KINDS),
  medId: id.nullish(),
  note: str(500).default(''),
  /** Ảnh gửi chủ (data URL đã nén). */
  photo: z
    .string()
    .max(800_000, 'Ảnh quá lớn')
    .regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/, 'Ảnh không hợp lệ')
    .nullish(),
});
export interface CareLogDto {
  id: string;
  day: string;
  kind: CareKind;
  medId: string | null;
  medName: string | null;
  note: string;
  photoId: string | null;
  by: string | null;
  at: number;
}

export const PayInput = z.object({
  clientKey,
  kind: z.enum(['deposit', 'payment', 'refund']),
  method: z.enum(PAY_METHODS).default('cash'),
  amount: money.min(1, 'Nhập số tiền'),
  note: str(200).default(''),
});
export const DiscountInput = z.object({ discount: money, reason: str(300).default('') });
export const CloseInput = z.object({
  clientKey,
  /** Thu nốt phần còn lại khi giao/trả (để trống nếu đã thu đủ). */
  method: z.enum(PAY_METHODS).default('cash'),
});
export const CancelInput = z.object({
  reason: str(300).min(1, 'Nhập lý do hủy'),
  /** Có cọc: hoàn lại cho khách (true) hoặc giữ cọc (false) (BR-34). */
  refund: z.boolean().default(true),
  method: z.enum(PAY_METHODS).default('cash'),
  noShow: z.boolean().default(false),
});
export const AdjustInput = z.object({
  clientKey,
  /** Số tiền trả lại khách (giảm doanh thu) trên phiếu đã chốt (BR-36). */
  amount: money.min(1, 'Nhập số tiền'),
  reason: str(300).min(1, 'Nhập lý do điều chỉnh'),
  method: z.enum(PAY_METHODS).default('cash'),
});
export const RetailInput = z.object({
  clientKey,
  customerId: id.nullish(),
  lines: z.array(z.object({ productId: id, qty: z.number().int().min(1).max(999), price: money.optional() })).min(1, 'Chọn ít nhất một món'),
  discount: money.default(0),
  discountReason: str(300).default(''),
  payments: z
    .array(z.object({ method: z.enum(PAY_METHODS), amount: money }))
    .min(1)
    .max(3),
  note: str(300).default(''),
});
export const ChangeKennelInput = z.object({ kennelId: id, reason: str(300).min(1, 'Nhập lý do đổi chuồng') });

// ---------- danh sách, bảng chuồng, nhắc lịch
export interface KennelBoardDto {
  day: string;
  kennels: {
    id: string;
    name: string;
    size: Size;
    species: 'any' | 'dog' | 'cat';
    dailyRate: number;
    active: boolean;
    /** Phiếu đang ở hoặc đặt cho ngày đang xem. */
    current: { orderId: string; code: string; status: OrderStatus; petName: string; biteWarning: boolean; startDay: string; endDay: string; overdue: boolean } | null;
    upcoming: { orderId: string; code: string; petName: string; startDay: string; endDay: string }[];
  }[];
  occupancy: { used: number; total: number };
}
export interface ReminderDto {
  kind: 'groom_soon' | 'checkin_today' | 'checkout_today' | 'overdue' | 'vaccine' | 'unpaid';
  orderId: string | null;
  petId: string | null;
  text: string;
  at: number | null;
  day: string | null;
}

/** BR-24: số ngày lưu trú tính tiền = số đêm giữa ngày nhận và ngày trả, tối thiểu 1. */
export const stayDays = (startDay: string, endDay: string): number => {
  const d = Math.round((Date.parse(`${endDay}T00:00:00Z`) - Date.parse(`${startDay}T00:00:00Z`)) / 86_400_000);
  return Math.max(1, d);
};

export const fitsKennel = (petSize: Size, kennelSize: Size) => SIZES.indexOf(petSize) <= SIZES.indexOf(kennelSize);
