// SPDX-License-Identifier: GPL-3.0-or-later
// Khách và thú cưng: chủ nuôi (tìm theo số điện thoại, tên chủ, tên thú), hồ sơ thú cưng (loài, giống, cân nặng, tuổi,
// tiêm phòng + hạn, dị ứng, tính cách / cảnh báo cắn, ảnh), lịch sử phiếu.
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Camera, PawPrint, Plus, Search } from 'lucide-react';
import {
  ageMonths,
  ORDER_KIND_LABELS,
  SEX_LABELS,
  SEXES,
  SPECIES,
  SPECIES_LABELS,
  STATUS_LABELS,
  TEMPER_LABELS,
  TEMPERS,
  type CustomerDto,
  type OrderDto,
  type PetDto,
  type PetInput,
} from '@petcare/shared';
import type { z } from 'zod';
import { api, errMsg } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { fmtDate, fmtDateTime, fmtVnd, todayIso } from '../lib/format.ts';
import { toast, useApp } from '../lib/store.ts';
import { compressImage, photoUrl, STATUS_COLOR, usePet, usePolicy } from '../lib/pet.ts';
import { Badge, Button, Card, Empty, Field, Input, Loading, Modal, PageHeader, Select, Textarea, Toggle } from '../components/ui.tsx';
import { PetBadges, QuickNew } from '../components/PetPicker.tsx';
import { OrderDetail } from '../components/OrderDetail.tsx';

function useDebounced<T>(v: T, ms = 250): T {
  const [d, setD] = useState(v);
  useEffect(() => {
    const h = setTimeout(() => setD(v), ms);
    return () => clearTimeout(h);
  }, [v, ms]);
  return d;
}

export default function Pets() {
  const can = useApp((s) => s.can);
  const [q, setQ] = useState('');
  const dq = useDebounced(q.trim());
  const list = useQuery({ queryKey: ['customers', dq], queryFn: () => api.get<CustomerDto[]>(`/customers?q=${encodeURIComponent(dq)}`) });
  const [owner, setOwner] = useState<string | 'new' | null>(null);
  const [pet, setPet] = useState<string | null>(null);
  const [quick, setQuick] = useState(false);
  return (
    <div>
      <PageHeader
        title={t('Khách và thú cưng')}
        subtitle={t('Chủ nuôi và hồ sơ thú cưng: cân nặng, tiêm phòng, dị ứng, cảnh báo cắn.')}
        actions={
          can('pet.manage') && (
            <Button data-tour="pets-add" onClick={() => setQuick(true)}>
              <Plus size={16} /> {t('Khách mới')}
            </Button>
          )
        }
      />
      <div data-tour="pets-search" className="relative mb-4 max-w-md">
        <Search size={16} className="absolute left-3 top-3 text-slate-400" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Số điện thoại, tên chủ hoặc tên thú cưng')} className="pl-9" inputMode="search" />
      </div>
      <div data-tour="pets-list">
      <Card>
        {!list.data ? (
          <Loading />
        ) : !list.data.length ? (
          <Empty icon={<PawPrint size={32} />} title={q ? t('Không tìm thấy') : t('Chưa có khách')} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-slate-500">
                <tr>
                  <th className="py-1 pr-3">{t('Chủ nuôi')}</th>
                  <th className="pr-3">{t('Số điện thoại')}</th>
                  <th className="pr-3">{t('Thú cưng')}</th>
                  <th className="pr-3 text-right">{t('Số lần')}</th>
                  <th className="pr-3 text-right">{t('Tổng chi tiêu')}</th>
                  <th className="pr-3">{t('Lần gần nhất')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {list.data.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="cursor-pointer py-2 pr-3 font-medium" onClick={() => setOwner(c.id)}>
                      {c.name || t('(chưa có tên)')}
                    </td>
                    <td className="pr-3 font-mono text-xs">{c.phone}</td>
                    <td className="pr-3">
                      {c.pets.map((p) => (
                        <button key={p.id} className="mr-2 inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs hover:bg-brand-100" onClick={() => setPet(p.id)}>
                          {p.biteWarning && <AlertTriangle size={11} className="text-red-600" />}
                          {p.name} · {t(SPECIES_LABELS[p.species as keyof typeof SPECIES_LABELS] ?? p.species)}
                        </button>
                      ))}
                    </td>
                    <td className="pr-3 text-right">{c.visits}</td>
                    <td className="pr-3 text-right font-semibold">{fmtVnd(c.spent)}</td>
                    <td className="pr-3 text-slate-500">{c.lastVisitAt ? fmtDateTime(c.lastVisitAt) : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      </div>
      {owner && <OwnerDialog id={owner === 'new' ? null : owner} onClose={() => setOwner(null)} onPet={setPet} />}
      {pet && <PetDialog id={pet} onClose={() => setPet(null)} />}
      {quick && (
        <QuickNew
          onClose={() => setQuick(false)}
          onDone={(p) => {
            setQuick(false);
            setPet(p.id);
          }}
        />
      )}
    </div>
  );
}

function OwnerDialog({ id, onClose, onPet }: { id: string | null; onClose: () => void; onPet: (id: string) => void }) {
  const qc = useQueryClient();
  const can = useApp((s) => s.can);
  const d = useQuery({ queryKey: ['customer', id], queryFn: () => api.get<CustomerDto>(`/customers/${id}`), enabled: !!id });
  const orders = useQuery({ queryKey: ['orders', 'customer', id], queryFn: () => api.get<OrderDto[]>(`/customers/${id}/orders`), enabled: !!id });
  const [f, setF] = useState({ name: '', phone: '', note: '' });
  const [busy, setBusy] = useState(false);
  const [addPet, setAddPet] = useState(false);
  const [order, setOrder] = useState<string | null>(null);
  useEffect(() => {
    if (d.data) setF({ name: d.data.name, phone: d.data.phone, note: d.data.note });
  }, [d.data]);
  const save = async () => {
    setBusy(true);
    try {
      if (id) await api.put(`/customers/${id}`, f);
      else await api.post('/customers', f);
      toast(t('Đã lưu'));
      void qc.invalidateQueries({ queryKey: ['customers'] });
      void qc.invalidateQueries({ queryKey: ['customer', id] });
      onClose();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  if (id && !d.data) return null;
  return (
    <Modal
      open
      onClose={onClose}
      wide
      title={f.name || f.phone || t('Chủ nuôi')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('Đóng')}
          </Button>
          {can('pet.manage') && (
            <Button onClick={save} loading={busy}>
              {t('Lưu')}
            </Button>
          )}
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('Tên chủ nuôi')}>
          <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <Field label={t('Số điện thoại')}>
          <Input value={f.phone} inputMode="tel" onChange={(e) => setF({ ...f, phone: e.target.value })} />
        </Field>
        <Field label={t('Ghi chú')} className="sm:col-span-2">
          <Textarea rows={2} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
        </Field>
      </div>
      {d.data && (
        <>
          <div className="mt-4 flex items-center justify-between">
            <div className="text-sm font-semibold">{t('Thú cưng')}</div>
            {can('pet.manage') && (
              <Button size="xs" variant="outline" onClick={() => setAddPet(true)}>
                <Plus size={12} /> {t('Thêm thú cưng')}
              </Button>
            )}
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {d.data.pets.map((p) => (
              <Button key={p.id} variant="outline" size="sm" onClick={() => onPet(p.id)}>
                {p.biteWarning && <AlertTriangle size={12} className="text-red-600" />} {p.name}
              </Button>
            ))}
          </div>
          <div className="mt-4 text-sm font-semibold">{t('Lịch sử phiếu')}</div>
          <OrderTable list={orders.data ?? []} onOpen={setOrder} />
        </>
      )}
      {addPet && d.data && (
        <QuickNew
          customer={d.data}
          onClose={() => setAddPet(false)}
          onDone={(p) => {
            setAddPet(false);
            void d.refetch();
            onPet(p.id);
          }}
        />
      )}
      {order && <OrderDetail id={order} onClose={() => setOrder(null)} />}
    </Modal>
  );
}

export function OrderTable({ list, onOpen }: { list: OrderDto[]; onOpen: (id: string) => void }) {
  if (!list.length) return <div className="py-2 text-sm text-slate-400">{t('Chưa có phiếu')}</div>;
  return (
    <table className="mt-1 w-full text-sm">
      <tbody className="divide-y divide-slate-100">
        {list.slice(0, 50).map((o) => (
          <tr key={o.id} className="cursor-pointer hover:bg-slate-50" onClick={() => onOpen(o.id)}>
            <td className="py-1 pr-2 font-mono text-xs">{o.code}</td>
            <td className="pr-2">{t(ORDER_KIND_LABELS[o.kind])}</td>
            <td className="pr-2">{o.petName}</td>
            <td className="pr-2 text-xs text-slate-500">{fmtDate(o.day)}</td>
            <td className="pr-2">
              <Badge color={STATUS_COLOR[o.status]}>{t(STATUS_LABELS[o.status])}</Badge>
            </td>
            <td className="text-right">{fmtVnd(o.total)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

type PetForm = z.input<typeof PetInput>;

export function PetDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const qc = useQueryClient();
  const can = useApp((s) => s.can);
  const q = usePet(id);
  const policy = usePolicy();
  const orders = useQuery({ queryKey: ['orders', 'pet', id], queryFn: () => api.get<OrderDto[]>(`/pets/${id}/orders`) });
  const [f, setF] = useState<(PetForm & { weightKg: string }) | null>(null);
  const [v, setV] = useState({ vaccine: '', givenDay: todayIso(), expiresDay: '', note: '' });
  const [busy, setBusy] = useState(false);
  const [order, setOrder] = useState<string | null>(null);
  useEffect(() => {
    if (q.data) {
      const { id: _i, ownerName: _o, ownerPhone: _p, size: _s, hasPhoto: _h, photoId: _ph, vaccinations: _v, lastVisitAt: _l, createdAt: _c, ...rest } = q.data;
      setF({ ...rest, weightKg: String(q.data.weightG / 1000) });
    }
  }, [q.data]);
  if (!q.data || !f) return null;
  const p = q.data;
  const editable = can('pet.manage');
  const run = async (fn: () => Promise<PetDto>) => {
    setBusy(true);
    try {
      qc.setQueryData(['pet', id], await fn());
      void qc.invalidateQueries({ queryKey: ['customers'] });
      void qc.invalidateQueries({ queryKey: ['pets'] });
      toast(t('Đã lưu'));
      return true;
    } catch (e) {
      toast(errMsg(e), 'error');
      return false;
    } finally {
      setBusy(false);
    }
  };
  const age = ageMonths(p.birthDay, todayIso());
  const required = policy.data?.requiredVaccines[p.species] ?? [];
  return (
    <Modal
      open
      onClose={onClose}
      wide="xl"
      title={
        <span className="flex items-center gap-2">
          {p.name} <PetBadges pet={p} />
        </span>
      }
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('Đóng')}
          </Button>
          {editable && (
            <Button
              loading={busy}
              onClick={() => {
                const { weightKg, ...rest } = f;
                void run(() => api.put(`/pets/${id}`, { ...rest, weightG: Math.round(Number(weightKg.replace(',', '.')) * 1000) || 0 }));
              }}
            >
              {t('Lưu hồ sơ')}
            </Button>
          )}
        </>
      }
    >
      <div className="grid gap-4 lg:grid-cols-[12rem_minmax(0,1fr)_minmax(0,1fr)]">
        <div>
          {p.photoId ? <img src={photoUrl(p.photoId)} alt="" className="aspect-square w-full rounded-xl object-cover" /> : <div className="flex aspect-square w-full items-center justify-center rounded-xl bg-slate-100 text-slate-400"><PawPrint size={48} /></div>}
          {editable && (
            <label className="mt-2 flex cursor-pointer items-center justify-center gap-1 rounded-lg border border-slate-300 py-1.5 text-sm hover:border-brand-400">
              <Camera size={14} /> {t('Đổi ảnh')}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) {
                    const data = await compressImage(file, 800);
                    await run(() => api.post(`/pets/${id}/photo`, { data }));
                  }
                }}
              />
            </label>
          )}
          <div className="mt-3 text-sm">
            <div className="text-xs text-slate-500">{t('Chủ nuôi')}</div>
            <div className="font-medium">{p.ownerName}</div>
            <div className="text-slate-600">{p.ownerPhone}</div>
            {age !== null && (
              <div className="mt-2 text-xs text-slate-500">
                {t('Tuổi')}: {age >= 12 ? t('{y} năm {m} tháng', { y: Math.floor(age / 12), m: age % 12 }) : t('{m} tháng', { m: age })}
              </div>
            )}
          </div>
        </div>
        <div className="grid content-start gap-3 sm:grid-cols-2">
          <Field label={t('Tên')}>
            <Input value={f.name} disabled={!editable} onChange={(e) => setF({ ...f, name: e.target.value })} />
          </Field>
          <Field label={t('Loài')}>
            <Select value={f.species} disabled={!editable} onChange={(e) => setF({ ...f, species: e.target.value as PetDto['species'] })}>
              {SPECIES.map((s) => (
                <option key={s} value={s}>
                  {t(SPECIES_LABELS[s])}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('Giống')}>
            <Input value={f.breed} disabled={!editable} onChange={(e) => setF({ ...f, breed: e.target.value })} />
          </Field>
          <Field label={t('Giới tính')}>
            <Select value={f.sex} disabled={!editable} onChange={(e) => setF({ ...f, sex: e.target.value as PetDto['sex'] })}>
              {SEXES.map((s) => (
                <option key={s} value={s}>
                  {t(SEX_LABELS[s])}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('Ngày sinh')}>
            <Input type="date" value={f.birthDay ?? ''} disabled={!editable} onChange={(e) => setF({ ...f, birthDay: e.target.value || null })} />
          </Field>
          <Field label={t('Cân nặng (kg)')} hint={t('Hạng cân hiện tại: {s}', { s: p.size })}>
            <Input value={f.weightKg} inputMode="decimal" disabled={!editable} onChange={(e) => setF({ ...f, weightKg: e.target.value })} />
          </Field>
          <Field label={t('Màu lông')}>
            <Input value={f.color} disabled={!editable} onChange={(e) => setF({ ...f, color: e.target.value })} />
          </Field>
          <Field label={t('Tính cách')}>
            <Select value={f.temper} disabled={!editable} onChange={(e) => setF({ ...f, temper: e.target.value as PetDto['temper'] })}>
              {TEMPERS.map((s) => (
                <option key={s} value={s}>
                  {t(TEMPER_LABELS[s])}
                </option>
              ))}
            </Select>
          </Field>
          <div className="flex flex-wrap gap-4 sm:col-span-2">
            <Toggle checked={!!f.longCoat} disabled={!editable} onChange={(x) => setF({ ...f, longCoat: x })} label={t('Lông dài')} />
            <Toggle checked={!!f.neutered} disabled={!editable} onChange={(x) => setF({ ...f, neutered: x })} label={t('Đã triệt sản')} />
            <Toggle checked={!!f.biteWarning || f.temper === 'aggressive'} disabled={!editable} onChange={(x) => setF({ ...f, biteWarning: x })} label={t('Cảnh báo cắn')} />
            <Toggle checked={f.active !== false} disabled={!editable} onChange={(x) => setF({ ...f, active: x })} label={t('Đang theo dõi')} />
          </div>
          <Field label={t('Dị ứng')} className="sm:col-span-2">
            <Input value={f.allergies} disabled={!editable} onChange={(e) => setF({ ...f, allergies: e.target.value })} />
          </Field>
          <Field label={t('Sức khỏe (chủ cung cấp)')} className="sm:col-span-2">
            <Textarea rows={2} value={f.healthNote} disabled={!editable} onChange={(e) => setF({ ...f, healthNote: e.target.value })} />
          </Field>
          <Field label={t('Yêu cầu chăm sóc')} className="sm:col-span-2">
            <Textarea rows={2} value={f.careNote} disabled={!editable} onChange={(e) => setF({ ...f, careNote: e.target.value })} />
          </Field>
        </div>
        <div className="space-y-4">
          <Card title={t('Tiêm phòng')}>
            {required.length > 0 && <p className="mb-2 text-xs text-slate-500">{t('Bắt buộc khi lưu trú: {x}', { x: required.join(', ') })}</p>}
            <table className="w-full text-sm">
              <tbody className="divide-y divide-slate-100">
                {p.vaccinations.map((x) => (
                  <tr key={x.id}>
                    <td className="py-1 pr-2 font-medium">{x.vaccine}</td>
                    <td className="pr-2 text-xs">{fmtDate(x.givenDay)}</td>
                    <td className="pr-2 text-xs">{x.expiresDay < todayIso() ? <Badge color="red">{t('Hết hạn {d}', { d: fmtDate(x.expiresDay) })}</Badge> : t('Hạn {d}', { d: fmtDate(x.expiresDay) })}</td>
                    <td className="text-right">
                      {editable && (
                        <button className="text-xs text-slate-400 hover:text-red-600" onClick={() => void run(() => api.del(`/pets/${id}/vaccinations/${x.id}`))}>
                          {t('Xóa')}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {editable && (
              <div className="mt-2 grid grid-cols-2 gap-2">
                <Input placeholder={t('Vắc xin')} list="vaccine-names" value={v.vaccine} onChange={(e) => setV({ ...v, vaccine: e.target.value })} className="col-span-2" />
                <datalist id="vaccine-names">
                  {[...new Set([...(policy.data?.requiredVaccines.dog ?? []), ...(policy.data?.requiredVaccines.cat ?? [])])].map((x) => (
                    <option key={x} value={x} />
                  ))}
                </datalist>
                <Field label={t('Ngày tiêm')}>
                  <Input type="date" value={v.givenDay} onChange={(e) => setV({ ...v, givenDay: e.target.value })} />
                </Field>
                <Field label={t('Hết hạn')}>
                  <Input type="date" value={v.expiresDay} onChange={(e) => setV({ ...v, expiresDay: e.target.value })} />
                </Field>
                <Button
                  size="sm"
                  className="col-span-2"
                  loading={busy}
                  onClick={async () => {
                    if (await run(() => api.post(`/pets/${id}/vaccinations`, v))) setV({ vaccine: '', givenDay: todayIso(), expiresDay: '', note: '' });
                  }}
                >
                  {t('Thêm mũi tiêm')}
                </Button>
              </div>
            )}
          </Card>
          <Card title={t('Lịch sử phiếu')}>
            <OrderTable list={orders.data ?? []} onOpen={setOrder} />
          </Card>
        </div>
      </div>
      {order && <OrderDetail id={order} onClose={() => setOrder(null)} />}
    </Modal>
  );
}
