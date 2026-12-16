// SPDX-License-Identifier: GPL-3.0-or-later
// Đặt chuồng lưu trú / sửa ngày, giá, lịch ăn: gợi ý chuồng trống vừa cỡ, cảnh báo tiêm phòng sớm.
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { addDays, stayDays, vaccineProblems, type OrderDto, type PetDto } from '@petcare/shared';
import { api, errMsg } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { fmtVnd, todayIso } from '../lib/format.ts';
import { toast, useApp } from '../lib/store.ts';
import { newKey } from '../lib/live.ts';
import { useKennels, usePet, usePolicy } from '../lib/pet.ts';
import { Button, Field, Input, Modal, Select, Textarea } from './ui.tsx';
import { PetPicker } from './PetPicker.tsx';

export function StayDialog({ order, onClose, onSaved, kennelId, start }: { order?: OrderDto; onClose: () => void; onSaved: (o: OrderDto) => void; kennelId?: string; start?: string }) {
  const can = useApp((s) => s.can);
  const kennels = useKennels();
  const policy = usePolicy();
  const existing = usePet(order?.petId);
  const [pet, setPet] = useState<PetDto | null>(null);
  const p = pet ?? existing.data ?? null;
  const today = todayIso();
  const [f, setF] = useState({
    kennelId: order?.stay?.kennelId ?? kennelId ?? '',
    startDay: order?.stay?.startDay ?? start ?? today,
    endDay: order?.stay?.endDay ?? addDays(start ?? today, 2),
    rate: order?.stay ? String(order.stay.dailyRate) : '',
    feeding: order?.stay?.feeding ?? '',
    note: order?.note ?? '',
  });
  const [key] = useState(newKey);
  const [busy, setBusy] = useState(false);
  const free = useQuery({
    queryKey: ['free-kennels', p?.id, f.startDay, f.endDay, order?.id],
    queryFn: () => api.get<string[]>(`/stays/free-kennels?petId=${p!.id}&start=${f.startDay}&end=${f.endDay}${order ? `&exclude=${order.id}` : ''}`),
    enabled: !!p && f.endDay > f.startDay,
  });
  const k = (kennels.data ?? []).find((x) => x.id === f.kennelId);
  const rate = f.rate !== '' ? Number(f.rate) || 0 : (k?.dailyRate ?? 0);
  const days = f.endDay > f.startDay ? stayDays(f.startDay, f.endDay) : 0;
  const probs = p && policy.data ? vaccineProblems(p.vaccinations, policy.data.requiredVaccines[p.species] ?? [], f.endDay) : [];
  const inHouse = order?.status === 'checked_in';
  const save = async () => {
    if (!p) return;
    setBusy(true);
    try {
      const body = { kennelId: f.kennelId, startDay: f.startDay, endDay: f.endDay, feeding: f.feeding, note: f.note, ...(f.rate !== '' ? { dailyRate: Number(f.rate) || 0 } : {}) };
      const r = order ? await api.put<OrderDto>(`/stays/${order.id}`, body) : await api.post<OrderDto>('/stays', { ...body, clientKey: key, petId: p.id });
      toast(t('Đã lưu'));
      onSaved(r);
      onClose();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      wide
      title={order ? t('Sửa lưu trú {code}', { code: order.code }) : t('Đặt chuồng lưu trú')}
      footer={
        <>
          <span className="mr-auto self-center text-sm">
            {t('{n} ngày', { n: days })} × {fmtVnd(rate)} = <b>{fmtVnd(days * rate)}</b>
          </span>
          <Button variant="ghost" onClick={onClose}>
            {t('Hủy')}
          </Button>
          <Button onClick={save} loading={busy} disabled={!p || !f.kennelId || !days}>
            {t('Lưu')}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {order ? (
          <div className="text-sm">
            <b>{order.petName}</b> · {order.customerName} {order.customerPhone}
          </div>
        ) : (
          <PetPicker value={pet} onChange={setPet} />
        )}
        {probs.length > 0 && (
          <div className="rounded-lg bg-amber-100 px-3 py-2 text-sm text-amber-900">
            {t('Tiêm phòng chưa đạt, sẽ không nhận được thú khi tới:')}{' '}
            {probs.map((x) => (x.kind === 'missing' ? t('{v} (chưa tiêm)', { v: x.vaccine }) : t('{v} (hết hạn {d})', { v: x.vaccine, d: x.expiresDay ?? '' }))).join(', ')}
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('Ngày nhận')}>
            <Input type="date" value={f.startDay} disabled={inHouse} onChange={(e) => setF({ ...f, startDay: e.target.value })} />
          </Field>
          <Field label={t('Ngày trả')}>
            <Input type="date" value={f.endDay} min={addDays(f.startDay, 1)} onChange={(e) => setF({ ...f, endDay: e.target.value })} />
          </Field>
          <Field label={t('Chuồng')} hint={p ? t('Chỉ hiện chuồng trống, vừa cỡ, đúng loài') : undefined}>
            <Select value={f.kennelId} disabled={inHouse} onChange={(e) => setF({ ...f, kennelId: e.target.value })}>
              <option value="">{t('Chọn chuồng')}</option>
              {(kennels.data ?? [])
                .filter((x) => x.active && (!free.data || free.data.includes(x.id) || x.id === order?.stay?.kennelId))
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name} ({x.size}) · {fmtVnd(x.dailyRate)}
                  </option>
                ))}
            </Select>
          </Field>
          <Field label={t('Giá mỗi ngày')} hint={can('order.price') ? t('Để trống: theo giá chuồng') : undefined}>
            <Input type="number" min={0} disabled={!can('order.price')} placeholder={String(k?.dailyRate ?? '')} value={f.rate} onChange={(e) => setF({ ...f, rate: e.target.value })} />
          </Field>
          <Field label={t('Lịch ăn, yêu cầu chăm sóc')} className="sm:col-span-2">
            <Textarea rows={2} value={f.feeding} placeholder={p?.careNote} onChange={(e) => setF({ ...f, feeding: e.target.value })} />
          </Field>
          <Field label={t('Ghi chú')} className="sm:col-span-2">
            <Input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
          </Field>
        </div>
      </div>
    </Modal>
  );
}
