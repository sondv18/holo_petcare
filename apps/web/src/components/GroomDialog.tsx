// SPDX-License-Identifier: GPL-3.0-or-later
// Đặt lịch grooming (hoặc nhận khách vào thẳng) và sửa lịch: chọn thú, dịch vụ (giá + thời lượng theo hạng cân), giờ, thợ.
import { useMemo, useState } from 'react';
import { quoteService, type OrderDto, type PetDto } from '@petcare/shared';
import { api, errMsg } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { fmtVnd } from '../lib/format.ts';
import { toast } from '../lib/store.ts';
import { newKey } from '../lib/live.ts';
import { fromLocalInput, toLocalInput, usePet, usePolicy, useServices, useStaff } from '../lib/pet.ts';
import { Button, Field, Input, Modal, Select, Textarea, cx } from './ui.tsx';
import { PetPicker } from './PetPicker.tsx';

function nextSlot(): number {
  const d = new Date();
  d.setMinutes(d.getMinutes() < 30 ? 30 : 60, 0, 0);
  return d.getTime();
}

export function GroomDialog({ order, onClose, onSaved, walkIn, at }: { order?: OrderDto; onClose: () => void; onSaved: (o: OrderDto) => void; walkIn?: boolean; at?: number }) {
  const services = useServices();
  const staff = useStaff();
  const policy = usePolicy();
  const existing = usePet(order?.petId);
  const [pet, setPet] = useState<PetDto | null>(null);
  const p = pet ?? existing.data ?? null;
  const [sel, setSel] = useState<string[]>(order ? order.lines.filter((l) => l.kind === 'service' && l.approval === 'none' && l.refId).map((l) => l.refId!) : []);
  const [time, setTime] = useState(toLocalInput(order?.groom?.scheduledAt ?? at ?? (walkIn ? Date.now() : nextSlot())));
  const [groomer, setGroomer] = useState(order?.groom?.groomerId ?? '');
  const [note, setNote] = useState(order?.note ?? '');
  const [key] = useState(newKey);
  const [busy, setBusy] = useState(false);
  const list = (services.data ?? []).filter((s) => s.active && s.kind !== 'stay');
  const quote = useMemo(() => {
    if (!p || !policy.data) return { price: 0, minutes: 0 };
    const size = order?.groom?.size ?? p.size;
    const longCoat = order?.groom?.longCoat ?? p.longCoat;
    return sel.reduce(
      (a, id) => {
        const sv = list.find((x) => x.id === id);
        if (!sv) return a;
        const q = quoteService(sv, p.species, size, longCoat, policy.data!.longCoatPct);
        return { price: a.price + q.price, minutes: a.minutes + q.minutes };
      },
      { price: 0, minutes: 0 },
    );
  }, [p, sel, list, policy.data, order]);
  const save = async () => {
    if (!p) return;
    setBusy(true);
    try {
      const body = { scheduledAt: fromLocalInput(time), groomerId: groomer || null, serviceIds: sel, note };
      const r = order ? await api.put<OrderDto>(`/groom/${order.id}`, body) : await api.post<OrderDto>('/groom', { ...body, clientKey: key, petId: p.id, walkIn: !!walkIn });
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
      title={order ? t('Sửa lịch {code}', { code: order.code }) : walkIn ? t('Nhận khách vào thẳng') : t('Đặt lịch grooming')}
      footer={
        <>
          <span className="mr-auto self-center text-sm">
            {t('Tạm tính')}: <b>{fmtVnd(quote.price)}</b> · {t('{n} phút', { n: quote.minutes })}
          </span>
          <Button variant="ghost" onClick={onClose}>
            {t('Hủy')}
          </Button>
          <Button onClick={save} loading={busy} disabled={!p || !sel.length}>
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
        <Field label={t('Dịch vụ')}>
          <div className="grid gap-2 sm:grid-cols-2">
            {list.map((s) => {
              const on = sel.includes(s.id);
              const q = p && policy.data ? quoteService(s, p.species, order?.groom?.size ?? p.size, order?.groom?.longCoat ?? p.longCoat, policy.data.longCoatPct) : null;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSel(on ? sel.filter((x) => x !== s.id) : [...sel, s.id])}
                  className={cx('flex justify-between rounded-lg border px-3 py-2 text-left text-sm', on ? 'border-brand-600 bg-brand-50' : 'border-slate-200 hover:border-brand-300')}
                >
                  <span>{s.name}</span>
                  {q && (
                    <span className="text-xs text-slate-500">
                      {fmtVnd(q.price)} · {q.minutes}′
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('Giờ hẹn')}>
            <Input type="datetime-local" value={time} onChange={(e) => setTime(e.target.value)} />
          </Field>
          <Field label={t('Thợ')} hint={t('Có thể phân thợ sau, trước khi bắt đầu tắm')}>
            <Select value={groomer} onChange={(e) => setGroomer(e.target.value)}>
              <option value="">{t('Chưa phân thợ')}</option>
              {(staff.data ?? [])
                .filter((s) => s.active && s.isGroomer)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
            </Select>
          </Field>
          <Field label={t('Yêu cầu của chủ')} className="sm:col-span-2">
            <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </div>
      </div>
    </Modal>
  );
}
