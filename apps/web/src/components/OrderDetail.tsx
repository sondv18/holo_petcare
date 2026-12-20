// SPDX-License-Identifier: GPL-3.0-or-later
// Chi tiết phiếu (grooming / lưu trú / bán hàng): công đoạn, phát sinh chờ chủ đồng ý, sự cố, ảnh, thanh toán,
// giao / trả chuồng, hủy, điều chỉnh, nhật ký chăm sóc và thuốc của lưu trú.
import { useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Camera, Check, Printer, X } from 'lucide-react';
import {
  CARE_KIND_LABELS,
  CARE_KINDS,
  nextGroomStatus,
  ORDER_KIND_LABELS,
  PAY_METHOD_LABELS,
  PAY_METHODS,
  SIZES,
  STATUS_LABELS,
  type CareKind,
  type CareLogDto,
  type MedDto,
  type MeDto,
  type OrderDto,
  type PayMethod,
} from '@petcare/shared';
import { api, errMsg } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { fmtDate, fmtDateTime, fmtVnd } from '../lib/format.ts';
import { toast, useApp } from '../lib/store.ts';
import { newKey } from '../lib/live.ts';
import { printUrl } from '../lib/print.ts';
import { compressImage, hhmm, kg, photoUrl, STATUS_COLOR, useKennels, useOrder, useProducts, useServices } from '../lib/pet.ts';
import { Badge, Button, Card, Field, Input, Loading, Modal, Select, Textarea, cx } from './ui.tsx';
import { GroomDialog } from './GroomDialog.tsx';
import { StayDialog } from './StayDialog.tsx';

type Ask = { title: string; body: (set: (k: string, v: string) => void, v: Record<string, string>) => ReactNode; init?: Record<string, string>; run: (v: Record<string, string>) => Promise<unknown> } | null;

export function OrderDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const qc = useQueryClient();
  const can = useApp((s) => s.can);
  const me = useApp((s) => s.me);
  const q = useOrder(id);
  const [ask, setAsk] = useState<Ask>(null);
  const [vals, setVals] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const o = q.data;
  const refresh = (next?: OrderDto) => {
    if (next) qc.setQueryData(['order', id], next);
    for (const k of ['groom', 'kennel-board', 'orders', 'today', 'stays', 'care', 'meds']) void qc.invalidateQueries({ queryKey: [k] });
  };
  const act = async (fn: () => Promise<OrderDto | unknown>, ok = t('Đã lưu')) => {
    setBusy(true);
    try {
      const r = await fn();
      refresh(r && typeof r === 'object' && 'code' in (r as object) ? (r as OrderDto) : undefined);
      if (!(r && typeof r === 'object' && 'code' in (r as object))) void q.refetch();
      toast(ok);
      return true;
    } catch (e) {
      toast(errMsg(e), 'error');
      return false;
    } finally {
      setBusy(false);
    }
  };
  const open = (a: NonNullable<Ask>) => {
    setVals(a.init ?? {});
    setAsk(a);
  };
  if (!o) return <Modal open onClose={onClose} title="…" children={<Loading />} />;
  const isOpen = !['done', 'cancelled', 'no_show'].includes(o.status);
  const next = o.kind === 'groom' ? nextGroomStatus(o.status) : null;
  const ownJob = ownJobOf(o, me);
  const methodSel = (set: (k: string, v: string) => void, v: Record<string, string>) => (
    <Field label={t('Hình thức')}>
      <Select value={v.method ?? 'cash'} onChange={(e) => set('method', e.target.value)}>
        {PAY_METHODS.map((m) => (
          <option key={m} value={m}>
            {t(PAY_METHOD_LABELS[m])}
          </option>
        ))}
      </Select>
    </Field>
  );
  const closeLabel = o.kind === 'stay' ? t('Trả chuồng và thu tiền') : t('Thu tiền và giao');
  const closeOrder = () =>
    open({
      title: closeLabel,
      body: (set, v) => (
        <div className="space-y-3">
          <div className="text-sm">
            {o.kind === 'stay' && <p className="mb-2 text-slate-500">{t('Tiền chuồng tính lại theo số ngày thực ở tới hôm nay.')}</p>}
            {t('Tổng phiếu')}: <b>{fmtVnd(o.total)}</b> · {t('Đã thu')}: <b>{fmtVnd(o.paid)}</b> · {t('Còn lại')}: <b>{fmtVnd(o.due)}</b>
          </div>
          {methodSel(set, v)}
        </div>
      ),
      run: (v) => act(() => api.post(o.kind === 'stay' ? `/stays/${id}/checkout` : `/groom/${id}/deliver`, { clientKey: newKey(), method: v.method ?? 'cash' }), t('Đã chốt phiếu')),
    });

  return (
    <Modal
      open
      onClose={onClose}
      wide="xl"
      title={
        <span className="flex flex-wrap items-center gap-2">
          {o.code}
          <Badge color="slate">{t(ORDER_KIND_LABELS[o.kind])}</Badge>
          <Badge color={STATUS_COLOR[o.status]}>{t(STATUS_LABELS[o.status])}</Badge>
        </span>
      }
    >
      {o.biteWarning && (
        <div className="mb-3 flex items-center gap-2 rounded-lg bg-red-100 px-3 py-2 font-semibold text-red-800">
          <AlertTriangle size={18} /> {t('Cảnh báo cắn: đeo rọ mõm, hai người giữ khi làm')}
        </div>
      )}
      {o.allergies && <div className="mb-3 rounded-lg bg-amber-100 px-3 py-2 text-sm text-amber-900">{t('Dị ứng: {x}', { x: o.allergies })}</div>}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="space-y-4">
          <div data-tour="od-info">
          <Card>
            <div className="grid gap-2 text-sm sm:grid-cols-2">
              <Info label={t('Thú cưng')}>{o.petName ? `${o.petName}${o.petBreed ? ` (${o.petBreed})` : ''}` : t('Khách lẻ')}</Info>
              <Info label={t('Chủ nuôi')}>
                {o.customerName ?? ''} {o.customerPhone ?? ''}
              </Info>
              {o.groom && (
                <>
                  <Info label={t('Giờ hẹn')}>{fmtDateTime(o.groom.scheduledAt)}</Info>
                  <Info label={t('Thợ')}>{o.groom.groomerName ?? t('Chưa phân thợ')}</Info>
                  <Info label={t('Cân lúc nhận')}>
                    {kg(o.groom.weightG)} · {t('hạng')} {o.groom.size}
                    {o.groom.longCoat ? ` · ${t('Lông dài')}` : ''}
                  </Info>
                  <Info label={t('Thời lượng dự kiến')}>{t('{n} phút', { n: o.groom.minutes })}</Info>
                  {o.groom.intakeNote && <Info label={t('Tình trạng lúc nhận')}>{o.groom.intakeNote}</Info>}
                </>
              )}
              {o.stay && (
                <>
                  <Info label={t('Chuồng')}>{o.stay.kennelName}</Info>
                  <Info label={t('Ngày ở')}>
                    {fmtDate(o.stay.startDay)} → {fmtDate(o.stay.endDay)} ({t('{n} ngày', { n: o.stay.days })})
                  </Info>
                  <Info label={t('Giá mỗi ngày')}>{fmtVnd(o.stay.dailyRate)}</Info>
                  {o.stay.feeding && <Info label={t('Lịch ăn, chăm sóc')}>{o.stay.feeding}</Info>}
                </>
              )}
              {o.note && <Info label={t('Ghi chú')}>{o.note}</Info>}
            </div>
          </Card>
          </div>

          {/* nút thao tác */}
          <div data-tour="od-actions" className="flex flex-wrap gap-2">
            {o.kind === 'groom' && o.status === 'booked' && can('groom.book') && (
              <Button
                onClick={() =>
                  open({
                    title: t('Nhận thú'),
                    init: { weight: o.groom ? String(o.groom.weightG / 1000) : '' },
                    body: (set, v) => (
                      <div className="space-y-3">
                        <Field label={t('Cân lại (kg)')} hint={t('Giá dịch vụ tính lại theo hạng cân mới')}>
                          <Input value={v.weight ?? ''} inputMode="decimal" onChange={(e) => set('weight', e.target.value)} />
                        </Field>
                        <Field label={t('Tình trạng lúc nhận (lông rối, ve, vết thương…)')}>
                          <Textarea rows={3} value={v.note ?? ''} onChange={(e) => set('note', e.target.value)} />
                        </Field>
                      </div>
                    ),
                    run: (v) => act(() => api.post(`/groom/${id}/checkin`, { weightG: Math.round(Number((v.weight ?? '0').replace(',', '.')) * 1000) || 0, intakeNote: v.note ?? '' })),
                  })
                }
              >
                {t('Nhận thú')}
              </Button>
            )}
            {o.kind === 'groom' && next && o.status !== 'booked' && can('groom.work') && ownJob && (
              <Button loading={busy} onClick={() => void act(() => api.post(`/groom/${id}/advance`, { from: o.status }))}>
                {t('Chuyển sang: {s}', { s: t(STATUS_LABELS[next]) })}
              </Button>
            )}
            {o.kind === 'groom' && o.status === 'ready' && can('order.pay') && <Button onClick={closeOrder}>{closeLabel}</Button>}
            {o.kind === 'stay' && o.status === 'booked' && can('stay.manage') && (
              <Button loading={busy} onClick={() => void act(() => api.post(`/stays/${id}/checkin`), t('Đã nhận thú'))}>
                {t('Nhận thú')}
              </Button>
            )}
            {o.kind === 'stay' && o.status === 'checked_in' && can('order.pay') && <Button onClick={closeOrder}>{closeLabel}</Button>}
            {isOpen && o.kind !== 'retail' && (o.kind === 'groom' ? ['booked', 'checked_in'].includes(o.status) && can('groom.book') : can('stay.manage')) && (
              <Button variant="outline" onClick={() => setEditing(true)}>
                {o.kind === 'stay' && o.status === 'checked_in' ? t('Gia hạn, sửa') : t('Sửa')}
              </Button>
            )}
            {o.kind === 'stay' && isOpen && can('stay.manage') && <ChangeKennel o={o} onAsk={open} act={act} />}
            {isOpen && can('order.pay') && (
              <Button
                variant="outline"
                onClick={() =>
                  open({
                    title: t('Thu cọc, thu tiền, hoàn tiền'),
                    init: { kind: o.status === 'booked' ? 'deposit' : 'payment', amount: String(Math.max(o.due, 0)) },
                    body: (set, v) => (
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Field label={t('Loại')}>
                          <Select value={v.kind} onChange={(e) => set('kind', e.target.value)}>
                            <option value="deposit">{t('Đặt cọc')}</option>
                            <option value="payment">{t('Thu tiền')}</option>
                            <option value="refund">{t('Hoàn tiền')}</option>
                          </Select>
                        </Field>
                        <Field label={t('Số tiền')}>
                          <Input type="number" min={1} value={v.amount ?? ''} onChange={(e) => set('amount', e.target.value)} />
                        </Field>
                        {methodSel(set, v)}
                        <Field label={t('Ghi chú')}>
                          <Input value={v.note ?? ''} onChange={(e) => set('note', e.target.value)} />
                        </Field>
                      </div>
                    ),
                    run: (v) => act(() => api.post(`/orders/${id}/pay`, { clientKey: newKey(), kind: v.kind, method: v.method ?? 'cash', amount: Number(v.amount) || 0, note: v.note ?? '' })),
                  })
                }
              >
                {t('Thu tiền')}
              </Button>
            )}
            {isOpen && can('order.price') && (
              <Button
                variant="outline"
                onClick={() =>
                  open({
                    title: t('Giảm giá'),
                    init: { discount: String(o.discount), reason: o.discountReason },
                    body: (set, v) => (
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Field label={t('Số tiền giảm')}>
                          <Input type="number" min={0} value={v.discount ?? ''} onChange={(e) => set('discount', e.target.value)} />
                        </Field>
                        <Field label={t('Lý do')}>
                          <Input value={v.reason ?? ''} onChange={(e) => set('reason', e.target.value)} />
                        </Field>
                      </div>
                    ),
                    run: (v) => act(() => api.post(`/orders/${id}/discount`, { discount: Number(v.discount) || 0, reason: v.reason ?? '' })),
                  })
                }
              >
                {t('Giảm giá')}
              </Button>
            )}
            {isOpen && (o.status === 'booked' ? can(o.kind === 'stay' ? 'stay.manage' : 'groom.book') : can('order.cancel')) && (
              <Button
                variant="danger"
                onClick={() =>
                  open({
                    title: t('Hủy phiếu'),
                    init: { refund: 'yes', method: 'cash' },
                    body: (set, v) => (
                      <div className="space-y-3">
                        <Field label={t('Lý do hủy')}>
                          <Input value={v.reason ?? ''} onChange={(e) => set('reason', e.target.value)} autoFocus />
                        </Field>
                        {o.status === 'booked' && (
                          <label className="flex items-center gap-2 text-sm">
                            <input type="checkbox" checked={v.noShow === 'yes'} onChange={(e) => set('noShow', e.target.checked ? 'yes' : '')} /> {t('Khách không đến')}
                          </label>
                        )}
                        {o.paid > 0 && (
                          <>
                            <Field label={t('Tiền đã thu {x}', { x: fmtVnd(o.paid) })}>
                              <Select value={v.refund} onChange={(e) => set('refund', e.target.value)}>
                                <option value="yes">{t('Hoàn lại cho khách')}</option>
                                <option value="no">{t('Giữ cọc (tính doanh thu)')}</option>
                              </Select>
                            </Field>
                            {v.refund === 'yes' && methodSel(set, v)}
                          </>
                        )}
                      </div>
                    ),
                    run: (v) => act(() => api.post(`/orders/${id}/cancel`, { reason: v.reason ?? '', refund: v.refund !== 'no', method: v.method ?? 'cash', noShow: v.noShow === 'yes' }), t('Đã hủy phiếu')),
                  })
                }
              >
                {t('Hủy phiếu')}
              </Button>
            )}
            {o.status === 'done' && can('order.cancel') && (
              <Button
                variant="outline"
                onClick={() =>
                  open({
                    title: t('Điều chỉnh: trả lại khách'),
                    body: (set, v) => (
                      <div className="grid gap-3 sm:grid-cols-2">
                        <p className="text-sm text-slate-500 sm:col-span-2">{t('Phiếu đã chốt không sửa. Ghi chứng từ trả lại khách, liên kết với phiếu này, trừ vào doanh thu hôm nay.')}</p>
                        <Field label={t('Số tiền trả lại')}>
                          <Input type="number" min={1} value={v.amount ?? ''} onChange={(e) => set('amount', e.target.value)} />
                        </Field>
                        {methodSel(set, v)}
                        <Field label={t('Lý do')} className="sm:col-span-2">
                          <Input value={v.reason ?? ''} onChange={(e) => set('reason', e.target.value)} />
                        </Field>
                      </div>
                    ),
                    run: (v) => act(() => api.post(`/orders/${id}/adjust`, { clientKey: newKey(), amount: Number(v.amount) || 0, reason: v.reason ?? '', method: v.method ?? 'cash' })),
                  })
                }
              >
                {t('Điều chỉnh')}
              </Button>
            )}
            <Button variant="ghost" onClick={() => void printUrl(`/print/order/${id}`)}>
              <Printer size={14} /> {t('In phiếu')}
            </Button>
          </div>

          <div data-tour="od-lines">
            <Lines o={o} isOpen={isOpen} act={act} onAsk={open} />
          </div>
          {o.kind === 'stay' && (
            <div data-tour="od-care">
              <CarePanel o={o} />
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div data-tour="od-pay">
          <Card title={t('Thanh toán')}>
            <Row label={t('Tạm tính')} v={fmtVnd(o.subtotal)} />
            {o.discount > 0 && <Row label={`${t('Giảm giá')}${o.discountReason ? ` (${o.discountReason})` : ''}`} v={`−${fmtVnd(o.discount)}`} />}
            <Row label={t('Tổng phiếu')} v={fmtVnd(o.total)} bold />
            {o.adjusted > 0 && <Row label={t('Đã điều chỉnh trả khách')} v={`−${fmtVnd(o.adjusted)}`} />}
            <Row label={t('Đã thu')} v={fmtVnd(o.paid)} />
            {o.forfeit > 0 && <Row label={t('Cọc giữ lại khi hủy')} v={fmtVnd(o.forfeit)} />}
            {isOpen && <Row label={o.due >= 0 ? t('Còn phải thu') : t('Phải hoàn khách')} v={fmtVnd(Math.abs(o.due))} bold />}
            <div className="mt-2 space-y-1 border-t border-slate-100 pt-2 text-xs text-slate-500">
              {o.payments.map((p) => (
                <div key={p.id} className="flex justify-between">
                  <span>
                    {fmtDateTime(p.createdAt)} · {t({ deposit: 'Đặt cọc', payment: 'Thu tiền', refund: 'Hoàn tiền' }[p.kind])} · {t(PAY_METHOD_LABELS[p.method as PayMethod])}
                  </span>
                  <span className={cx('font-medium', p.kind === 'refund' && 'text-red-600')}>
                    {p.kind === 'refund' ? '−' : ''}
                    {fmtVnd(p.amount)}
                  </span>
                </div>
              ))}
            </div>
          </Card>
          </div>
          <Incidents o={o} isOpen={isOpen} act={act} onAsk={open} />
          <Photos o={o} act={act} />
          <Card title={t('Nhật ký phiếu')}>
            <div className="max-h-64 space-y-1 overflow-y-auto text-xs">
              {[...o.events].reverse().map((e, i) => (
                <div key={i} className="flex gap-2">
                  <span className="shrink-0 text-slate-400">{fmtDateTime(e.at)}</span>
                  <span>
                    {e.toStatus ? t(STATUS_LABELS[e.toStatus as keyof typeof STATUS_LABELS] ?? e.toStatus) : t(EVENT_LABELS[e.kind] ?? e.kind)}
                    {e.note && <span className="text-slate-500"> · {e.note}</span>}
                    {e.by && <span className="text-slate-400"> · {e.by}</span>}
                  </span>
                </div>
              ))}
              {o.cancelReason && <div className="text-red-600">{t('Lý do hủy: {x}', { x: o.cancelReason })}</div>}
            </div>
          </Card>
        </div>
      </div>

      {ask && (
        <Modal
          open
          onClose={() => setAsk(null)}
          title={ask.title}
          footer={
            <>
              <Button variant="ghost" onClick={() => setAsk(null)}>
                {t('Đóng')}
              </Button>
              <Button
                loading={busy}
                onClick={async () => {
                  const ok = await ask.run(vals);
                  if (ok !== false) setAsk(null);
                }}
              >
                {t('Xác nhận')}
              </Button>
            </>
          }
        >
          {ask.body((k, v) => setVals((x) => ({ ...x, [k]: v })), vals)}
        </Modal>
      )}
      {editing && o.kind === 'groom' && <GroomDialog order={o} onClose={() => setEditing(false)} onSaved={(x) => refresh(x)} />}
      {editing && o.kind === 'stay' && <StayDialog order={o} onClose={() => setEditing(false)} onSaved={(x) => refresh(x)} />}
    </Modal>
  );
}

const EVENT_LABELS: Record<string, string> = {
  create: 'Tạo phiếu',
  edit: 'Sửa phiếu',
  extra: 'Thêm phát sinh',
  extra_approved: 'Chủ đồng ý phát sinh',
  extra_declined: 'Chủ từ chối phát sinh',
  line_removed: 'Bỏ dòng',
  incident: 'Ghi sự cố',
  incident_ack: 'Đã báo chủ sự cố',
  photo: 'Thêm ảnh',
  deposit: 'Đặt cọc',
  payment: 'Thu tiền',
  refund: 'Hoàn tiền',
  discount: 'Giảm giá',
  cancel: 'Hủy phiếu',
  adjust: 'Điều chỉnh trả khách',
  kennel: 'Đổi chuồng',
  med: 'Thêm chỉ dẫn thuốc',
  close: 'Chốt phiếu',
};

/** Đặc tả mục 8: thợ grooming chỉ thao tác phiếu của mình (máy chủ kiểm lại). */
function ownJobOf(o: OrderDto, me: MeDto | null): boolean {
  return o.kind !== 'groom' || me?.role !== 'groomer' || (!!me.staffId && o.groom?.groomerId === me.staffId);
}
function useOwnJob(o: OrderDto): boolean {
  return ownJobOf(o, useApp((s) => s.me));
}

function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <div className="text-xs text-slate-500">{label}</div>
      <div>{children}</div>
    </div>
  );
}
function Row({ label, v, bold }: { label: string; v: string; bold?: boolean }) {
  return (
    <div className={cx('flex justify-between py-0.5 text-sm', bold && 'font-semibold')}>
      <span>{label}</span>
      <span>{v}</span>
    </div>
  );
}

type Act = (fn: () => Promise<unknown>, ok?: string) => Promise<boolean>;

function ChangeKennel({ o, onAsk, act }: { o: OrderDto; onAsk: (a: NonNullable<Ask>) => void; act: Act }) {
  const kennels = useKennels();
  return (
    <Button
      variant="outline"
      onClick={() =>
        onAsk({
          title: t('Đổi chuồng'),
          body: (set, v) => (
            <div className="space-y-3">
              <Field label={t('Chuồng mới')}>
                <Select value={v.kennel ?? ''} onChange={(e) => set('kennel', e.target.value)}>
                  <option value="">{t('Chọn chuồng')}</option>
                  {(kennels.data ?? [])
                    .filter((k) => k.active && k.id !== o.stay?.kennelId)
                    .map((k) => (
                      <option key={k.id} value={k.id}>
                        {k.name} ({k.size})
                      </option>
                    ))}
                </Select>
              </Field>
              <Field label={t('Lý do')}>
                <Input value={v.reason ?? ''} onChange={(e) => set('reason', e.target.value)} />
              </Field>
            </div>
          ),
          run: (v) => act(() => api.post(`/stays/${o.id}/kennel`, { kennelId: v.kennel ?? '', reason: v.reason ?? '' })),
        })
      }
    >
      {t('Đổi chuồng')}
    </Button>
  );
}

function Lines({ o, isOpen, act, onAsk }: { o: OrderDto; isOpen: boolean; act: Act; onAsk: (a: NonNullable<Ask>) => void }) {
  const can = useApp((s) => s.can);
  const services = useServices();
  const products = useProducts();
  const [add, setAdd] = useState<{ kind: 'service' | 'product' | 'surcharge'; refId: string; name: string; qty: string; price: string }>({ kind: 'service', refId: '', name: '', qty: '1', price: '' });
  const ownJob = useOwnJob(o);
  const canAdd = isOpen && o.kind !== 'retail' && can(o.kind === 'stay' ? 'stay.care' : 'groom.work') && ownJob;
  const canApprove = can(o.kind === 'stay' ? 'stay.manage' : 'groom.book');
  const svcs = (services.data ?? []).filter((s) => s.active && (o.kind === 'stay' ? true : s.kind !== 'stay'));
  return (
    <Card title={t('Dịch vụ, hàng, phụ thu')}>
      <table className="w-full text-sm">
        <tbody className="divide-y divide-slate-100">
          {o.lines.map((l) => (
            <tr key={l.id} className={cx(!l.billable && 'text-slate-400')}>
              <td className="py-1.5 pr-2">
                <div className={cx(l.approval === 'declined' && 'line-through')}>{l.name}</div>
                <div className="text-xs text-slate-500">
                  {l.staffName && `${l.staffName} · `}
                  {l.minutes ? t('{n} phút', { n: l.minutes }) : ''}
                  {l.approval === 'pending' && <Badge color="amber">{t('Chờ chủ đồng ý')}</Badge>}
                  {l.approval === 'approved' && <span className="text-emerald-700"> {t('Chủ đã đồng ý: {x}', { x: l.approvalNote })}</span>}
                  {l.approval === 'declined' && <span> {t('Chủ từ chối: {x}', { x: l.approvalNote })}</span>}
                </div>
              </td>
              <td className="w-12 pr-2 text-right">×{l.qty}</td>
              <td className="w-28 text-right">{fmtVnd(l.amount)}</td>
              <td className="w-24 text-right">
                {isOpen && l.approval === 'pending' && canApprove && (
                  <span className="inline-flex gap-1">
                    <button
                      className="rounded bg-emerald-100 p-1 text-emerald-800"
                      title={t('Chủ đồng ý')}
                      onClick={() =>
                        onAsk({
                          title: t('Chủ đồng ý phát sinh'),
                          init: { note: t('Gọi điện') },
                          body: (set, v) => (
                            <Field label={t('Cách chủ xác nhận')}>
                              <Input value={v.note ?? ''} onChange={(e) => set('note', e.target.value)} />
                            </Field>
                          ),
                          run: (v) => act(() => api.post(`/orders/${o.id}/lines/${l.id}/approve`, { approve: true, note: v.note ?? '' })),
                        })
                      }
                    >
                      <Check size={14} />
                    </button>
                    <button
                      className="rounded bg-red-100 p-1 text-red-800"
                      title={t('Chủ từ chối')}
                      onClick={() =>
                        onAsk({
                          title: t('Chủ từ chối phát sinh'),
                          init: { note: t('Gọi điện') },
                          body: (set, v) => (
                            <Field label={t('Cách chủ xác nhận')}>
                              <Input value={v.note ?? ''} onChange={(e) => set('note', e.target.value)} />
                            </Field>
                          ),
                          run: (v) => act(() => api.post(`/orders/${o.id}/lines/${l.id}/approve`, { approve: false, note: v.note ?? '' })),
                        })
                      }
                    >
                      <X size={14} />
                    </button>
                  </span>
                )}
                {isOpen && l.kind !== 'boarding' && l.approval !== 'pending' && canApprove && o.kind !== 'retail' && (
                  <button
                    className="text-xs text-slate-400 hover:text-red-600"
                    onClick={() =>
                      onAsk({
                        title: t('Bỏ dòng {x}', { x: l.name }),
                        body: (set, v) => (
                          <Field label={t('Lý do')}>
                            <Input value={v.reason ?? ''} onChange={(e) => set('reason', e.target.value)} />
                          </Field>
                        ),
                        run: (v) => act(() => api.post(`/orders/${o.id}/lines/${l.id}/remove`, { reason: v.reason ?? '' })),
                      })
                    }
                  >
                    {t('Bỏ')}
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {canAdd && (
        <div className="mt-3 grid gap-2 rounded-lg bg-slate-50 p-2 sm:grid-cols-[8rem_minmax(0,1fr)_4rem_7rem_auto]">
          <Select value={add.kind} onChange={(e) => setAdd({ ...add, kind: e.target.value as typeof add.kind, refId: '' })}>
            <option value="service">{t('Dịch vụ')}</option>
            <option value="product">{t('Hàng')}</option>
            <option value="surcharge">{t('Phụ thu khác')}</option>
          </Select>
          {add.kind === 'surcharge' ? (
            <Input placeholder={t('Tên phụ thu')} value={add.name} onChange={(e) => setAdd({ ...add, name: e.target.value })} />
          ) : (
            <Select value={add.refId} onChange={(e) => setAdd({ ...add, refId: e.target.value })}>
              <option value="">{t('Chọn')}</option>
              {add.kind === 'service'
                ? svcs.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))
                : (products.data ?? [])
                    .filter((p) => p.active)
                    .map((p) => (
                      <option key={p.id} value={p.id} disabled={p.stock <= 0}>
                        {p.name} · {fmtVnd(p.price)} ({t('còn {n}', { n: p.stock })})
                      </option>
                    ))}
            </Select>
          )}
          <Input type="number" min={1} value={add.qty} onChange={(e) => setAdd({ ...add, qty: e.target.value })} />
          <Input type="number" min={0} placeholder={add.kind === 'surcharge' ? t('Số tiền') : t('Giá bảng')} value={add.price} onChange={(e) => setAdd({ ...add, price: e.target.value })} />
          <Button
            onClick={async () => {
              const ok = await act(() =>
                api.post(`/orders/${o.id}/lines`, {
                  clientKey: newKey(),
                  kind: add.kind,
                  refId: add.kind === 'surcharge' ? null : add.refId || null,
                  name: add.name,
                  qty: Number(add.qty) || 1,
                  ...(add.price !== '' ? { price: Number(add.price) || 0 } : {}),
                }),
              );
              if (ok) setAdd({ ...add, refId: '', name: '', qty: '1', price: '' });
            }}
          >
            {t('Thêm')}
          </Button>
          {o.status !== 'booked' && <p className="text-xs text-slate-500 sm:col-span-5">{t('Thú đã nhận: dòng thêm là phát sinh, chờ chủ đồng ý mới tính tiền.')}</p>}
        </div>
      )}
    </Card>
  );
}

function Incidents({ o, isOpen, act, onAsk }: { o: OrderDto; isOpen: boolean; act: Act; onAsk: (a: NonNullable<Ask>) => void }) {
  const can = useApp((s) => s.can);
  const ownJob = useOwnJob(o);
  const canAdd = isOpen && o.kind !== 'retail' && can(o.kind === 'stay' ? 'stay.care' : 'groom.work') && ownJob;
  if (o.kind === 'retail') return null;
  return (
    <Card
      title={t('Sự cố')}
      actions={
        canAdd && (
          <Button
            size="xs"
            variant="outline"
            onClick={() =>
              onAsk({
                title: t('Ghi sự cố'),
                body: (set, v) => (
                  <Field label={t('Mô tả (vết xước, dị ứng da, bỏ ăn…)')}>
                    <Textarea rows={3} value={v.note ?? ''} onChange={(e) => set('note', e.target.value)} autoFocus />
                  </Field>
                ),
                run: (v) => act(() => api.post(`/orders/${o.id}/incidents`, { clientKey: newKey(), note: v.note ?? '' })),
              })
            }
          >
            {t('Ghi sự cố')}
          </Button>
        )
      }
    >
      {!o.incidents.length && <div className="text-sm text-slate-400">{t('Không có')}</div>}
      {o.incidents.map((x) => (
        <div key={x.id} className="border-b border-slate-100 py-1.5 text-sm last:border-0">
          <div>{x.note}</div>
          <div className="text-xs text-slate-500">
            {fmtDateTime(x.createdAt)} · {x.createdBy}
          </div>
          {x.ackAt ? (
            <div className="text-xs text-emerald-700">{t('Đã báo chủ: {x}', { x: x.ackNote })}</div>
          ) : (
            <div className="flex items-center gap-2">
              <Badge color="red">{t('Chưa báo chủ')}</Badge>
              {isOpen && can(o.kind === 'stay' ? 'stay.manage' : 'groom.book') && (
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() =>
                    onAsk({
                      title: t('Đã báo chủ'),
                      init: { note: t('Gọi điện') },
                      body: (set, v) => (
                        <Field label={t('Cách báo và ý kiến của chủ')}>
                          <Input value={v.note ?? ''} onChange={(e) => set('note', e.target.value)} />
                        </Field>
                      ),
                      run: (v) => act(() => api.post(`/orders/${o.id}/incidents/${x.id}/ack`, { note: v.note ?? '' })),
                    })
                  }
                >
                  {t('Ghi đã báo chủ')}
                </Button>
              )}
            </div>
          )}
        </div>
      ))}
    </Card>
  );
}

function Photos({ o, act }: { o: OrderDto; act: Act }) {
  const can = useApp((s) => s.can);
  const [kind, setKind] = useState<'in' | 'out'>(o.status === 'ready' || o.status === 'checking' ? 'out' : 'in');
  const ownJob = useOwnJob(o);
  if (o.kind === 'retail') return null;
  const canAdd = o.status !== 'cancelled' && can(o.kind === 'stay' ? 'stay.care' : 'groom.work') && ownJob;
  return (
    <Card title={t('Ảnh tình trạng')}>
      <div className="flex flex-wrap gap-2">
        {o.photos.map((p) => (
          <a key={p.id} href={photoUrl(p.id)} target="_blank" rel="noreferrer" className="relative">
            <img src={photoUrl(p.id)} alt="" className="h-20 w-20 rounded object-cover" />
            <span className="absolute bottom-0 left-0 rounded-tr bg-black/60 px-1 text-[10px] text-white">{p.kind === 'out' ? t('Khi giao') : t('Khi nhận')}</span>
          </a>
        ))}
      </div>
      {canAdd && (
        <div className="mt-2 flex items-center gap-2">
          <Select value={kind} onChange={(e) => setKind(e.target.value as 'in' | 'out')} className="w-32!">
            <option value="in">{t('Khi nhận')}</option>
            <option value="out">{t('Khi giao')}</option>
          </Select>
          <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:border-brand-400">
            <Camera size={14} /> {t('Chụp / chọn ảnh')}
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                const data = await compressImage(f);
                await act(() => api.post(`/orders/${o.id}/photos`, { kind, data }));
              }}
            />
          </label>
        </div>
      )}
    </Card>
  );
}

// ---------- lưu trú: thuốc theo chỉ dẫn, nhật ký chăm sóc, bản tin gửi chủ
function CarePanel({ o }: { o: OrderDto }) {
  const can = useApp((s) => s.can);
  const qc = useQueryClient();
  const meds = useQuery({ queryKey: ['meds', o.id], queryFn: () => api.get<MedDto[]>(`/stays/${o.id}/meds`) });
  const logs = useQuery({ queryKey: ['care', o.id], queryFn: () => api.get<CareLogDto[]>(`/stays/${o.id}/logs`) });
  const [m, setM] = useState({ name: '', dose: '', schedule: '', source: '' });
  const [l, setL] = useState<{ kind: CareKind; medId: string; note: string; photo: string | null }>({ kind: 'meal', medId: '', note: '', photo: null });
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<string | null>(null);
  const inHouse = o.status === 'checked_in';
  const run = async (fn: () => Promise<unknown>, after?: () => void) => {
    setBusy(true);
    try {
      await fn();
      void qc.invalidateQueries({ queryKey: ['meds', o.id] });
      void qc.invalidateQueries({ queryKey: ['care', o.id] });
      after?.();
      toast(t('Đã lưu'));
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  const activeMeds = (meds.data ?? []).filter((x) => x.active);
  return (
    <>
      <Card title={t('Thuốc theo chỉ dẫn')}>
        {(meds.data ?? []).map((x) => (
          <div key={x.id} className={cx('flex items-center justify-between border-b border-slate-100 py-1 text-sm', !x.active && 'text-slate-400 line-through')}>
            <span>
              <b>{x.name}</b> · {x.dose} · {x.schedule} <span className="text-xs text-slate-500">({x.source})</span>
            </span>
            {x.active && can('stay.manage') && inHouse && (
              <Button size="xs" variant="ghost" onClick={() => void run(() => api.post(`/stays/${o.id}/meds/${x.id}/stop`))}>
                {t('Ngừng')}
              </Button>
            )}
          </div>
        ))}
        {!meds.data?.length && <div className="text-sm text-slate-400">{t('Không có thuốc')}</div>}
        {can('stay.manage') && ['booked', 'checked_in'].includes(o.status) && (
          <div className="mt-2 grid gap-2 sm:grid-cols-4">
            <Input placeholder={t('Tên thuốc')} value={m.name} onChange={(e) => setM({ ...m, name: e.target.value })} />
            <Input placeholder={t('Liều')} value={m.dose} onChange={(e) => setM({ ...m, dose: e.target.value })} />
            <Input placeholder={t('Giờ cho uống')} value={m.schedule} onChange={(e) => setM({ ...m, schedule: e.target.value })} />
            <Input placeholder={t('Nguồn chỉ dẫn (đơn thú y…)')} value={m.source} onChange={(e) => setM({ ...m, source: e.target.value })} />
            <Button size="sm" className="sm:col-span-4" loading={busy} onClick={() => void run(() => api.post(`/stays/${o.id}/meds`, m), () => setM({ name: '', dose: '', schedule: '', source: '' }))}>
              {t('Thêm chỉ dẫn thuốc')}
            </Button>
          </div>
        )}
      </Card>
      <Card
        title={t('Nhật ký chăm sóc')}
        actions={
          <Button
            size="xs"
            variant="outline"
            onClick={async () => {
              const r = await api.get<{ text: string }>(`/stays/${o.id}/report`);
              setReport(r.text);
            }}
          >
            {t('Bản tin gửi chủ')}
          </Button>
        }
      >
        {inHouse && can('stay.care') && (
          <div className="mb-3 grid gap-2 rounded-lg bg-slate-50 p-2 sm:grid-cols-[9rem_minmax(0,1fr)]">
            <Select value={l.kind} onChange={(e) => setL({ ...l, kind: e.target.value as CareKind })}>
              {CARE_KINDS.map((k) => (
                <option key={k} value={k}>
                  {t(CARE_KIND_LABELS[k])}
                </option>
              ))}
            </Select>
            {l.kind === 'med' ? (
              <Select value={l.medId} onChange={(e) => setL({ ...l, medId: e.target.value })}>
                <option value="">{t('Chọn thuốc trong chỉ dẫn')}</option>
                {activeMeds.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name} · {x.dose}
                  </option>
                ))}
              </Select>
            ) : (
              <Input placeholder={t('Ghi chú (ăn hết, phân bình thường…)')} value={l.note} onChange={(e) => setL({ ...l, note: e.target.value })} />
            )}
            <label className="inline-flex cursor-pointer items-center gap-1 text-sm text-slate-600">
              <Camera size={14} /> {l.photo ? t('Đã chọn ảnh') : t('Ảnh gửi chủ')}
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) setL({ ...l, photo: await compressImage(f) });
                }}
              />
            </label>
            <Button
              size="sm"
              loading={busy}
              onClick={() =>
                void run(
                  () => api.post(`/stays/${o.id}/logs`, { clientKey: newKey(), kind: l.kind, medId: l.medId || null, note: l.note, photo: l.photo }),
                  () => setL({ ...l, note: '', medId: '', photo: null }),
                )
              }
            >
              {t('Ghi nhật ký')}
            </Button>
          </div>
        )}
        <div className="max-h-72 space-y-1 overflow-y-auto text-sm">
          {(logs.data ?? []).map((x) => (
            <div key={x.id} className="flex gap-2 border-b border-slate-100 py-1">
              <span className="w-24 shrink-0 text-xs text-slate-500">
                {fmtDate(x.day)} {hhmm(x.at)}
              </span>
              <span className="flex-1">
                <b>{t(CARE_KIND_LABELS[x.kind])}</b>
                {x.medName && ` ${x.medName}`}
                {x.note && ` · ${x.note}`}
                <span className="text-xs text-slate-400"> · {x.by}</span>
              </span>
              {x.photoId && (
                <a href={photoUrl(x.photoId)} target="_blank" rel="noreferrer">
                  <img src={photoUrl(x.photoId)} alt="" className="h-10 w-10 rounded object-cover" />
                </a>
              )}
            </div>
          ))}
          {!logs.data?.length && <div className="text-slate-400">{t('Chưa có ghi chép')}</div>}
        </div>
      </Card>
      {report !== null && (
        <Modal
          open
          onClose={() => setReport(null)}
          title={t('Bản tin gửi chủ')}
          footer={
            <Button
              onClick={() => {
                void navigator.clipboard?.writeText(report);
                toast(t('Đã chép, dán vào tin nhắn gửi chủ'));
              }}
            >
              {t('Chép')}
            </Button>
          }
        >
          <pre className="whitespace-pre-wrap text-sm">{report}</pre>
        </Modal>
      )}
    </>
  );
}

export const SIZE_LIST = SIZES;
