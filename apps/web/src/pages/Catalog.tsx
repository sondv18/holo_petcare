// SPDX-License-Identifier: GPL-3.0-or-later
// Cài đặt: dịch vụ + bảng giá theo loài và hạng cân, chuồng lưu trú.
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { SERVICE_KIND_LABELS, SERVICE_KINDS, SIZES, SPECIES_LABELS, type KennelDto, type PriceCell, type ServiceDto, type ServiceKind, type Size, type Species } from '@petcare/shared';
import { api, errMsg } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { fmtVnd } from '../lib/format.ts';
import { toast } from '../lib/store.ts';
import { useKennels, useServices } from '../lib/pet.ts';
import { Badge, Button, Card, Field, Input, Loading, Modal, Select, Toggle, cx } from '../components/ui.tsx';

function useSave(after: () => void) {
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      toast(t('Đã lưu'));
      after();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
}

const Footer = ({ onClose, onSave, busy }: { onClose: () => void; onSave: () => void; busy: boolean }) => (
  <>
    <Button variant="ghost" onClick={onClose}>
      {t('Hủy')}
    </Button>
    <Button onClick={onSave} loading={busy}>
      {t('Lưu')}
    </Button>
  </>
);

// ---------- dịch vụ
export function ServicesTab() {
  const q = useServices();
  const [edit, setEdit] = useState<ServiceDto | 'new' | null>(null);
  if (!q.data) return <Loading />;
  return (
    <div data-tour="svc-list">
    <Card
      title={t('Dịch vụ và bảng giá')}
      actions={
        <Button data-tour="svc-add" size="sm" onClick={() => setEdit('new')}>
          <Plus size={14} /> {t('Thêm dịch vụ')}
        </Button>
      }
    >
      <p className="mb-3 text-sm text-slate-500">{t('Giá và thời lượng theo loài và hạng cân. Ô bỏ trống dùng giá mặc định. Thời lượng dùng để xếp lịch thợ không trùng giờ.')}</p>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-slate-500">
            <tr>
              <th className="py-1 pr-3">{t('Dịch vụ')}</th>
              <th className="pr-3">{t('Nhóm')}</th>
              <th className="pr-3 text-right">{t('Giá mặc định')}</th>
              <th className="pr-3 text-right">{t('Phút')}</th>
              <th className="pr-3">{t('Bảng giá')}</th>
              <th className="pr-3">{t('Hoa hồng')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {q.data.map((s) => (
              <tr key={s.id} className={cx('cursor-pointer hover:bg-slate-50', !s.active && 'opacity-50')} onClick={() => setEdit(s)}>
                <td className="py-2 pr-3 font-medium">{s.name}</td>
                <td className="pr-3">{t(SERVICE_KIND_LABELS[s.kind])}</td>
                <td className="pr-3 text-right">{fmtVnd(s.price)}</td>
                <td className="pr-3 text-right">{s.minutes}</td>
                <td className="pr-3 text-xs text-slate-500">{s.prices.length ? t('{n} ô', { n: s.prices.length }) : ''}</td>
                <td className="pr-3 text-xs">{s.commissionKind === 'percent' ? `${s.commissionValue}%` : fmtVnd(s.commissionValue)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {edit && <ServiceDialog s={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
    </Card>
    </div>
  );
}

const SP: Species[] = ['dog', 'cat'];

function ServiceDialog({ s, onClose }: { s: ServiceDto | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState<Omit<ServiceDto, 'id'>>(
    s ?? { name: '', kind: 'groom', price: 0, minutes: 30, coatSurcharge: true, prices: [], commissionKind: 'percent', commissionValue: 0, sort: 0, active: true },
  );
  const { busy, run } = useSave(() => {
    void qc.invalidateQueries({ queryKey: ['services'] });
    onClose();
  });
  const cell = (sp: Species, sz: Size) => f.prices.find((p) => p.species === sp && p.size === sz);
  const setCell = (sp: Species, sz: Size, patch: Partial<PriceCell> | null) => {
    const rest = f.prices.filter((p) => !(p.species === sp && p.size === sz));
    if (!patch) return setF({ ...f, prices: rest });
    const cur = cell(sp, sz) ?? { species: sp, size: sz, price: f.price, minutes: f.minutes };
    setF({ ...f, prices: [...rest, { ...cur, ...patch }] });
  };
  return (
    <Modal open onClose={onClose} wide="xl" title={s ? s.name : t('Thêm dịch vụ')} footer={<Footer onClose={onClose} busy={busy} onSave={() => void run(() => (s ? api.put(`/services/${s.id}`, f) : api.post('/services', f)))} />}>
      <div className="grid gap-3 sm:grid-cols-4">
        <Field label={t('Tên dịch vụ')} className="sm:col-span-2">
          <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoFocus />
        </Field>
        <Field label={t('Nhóm')}>
          <Select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as ServiceKind })}>
            {SERVICE_KINDS.map((k) => (
              <option key={k} value={k}>
                {t(SERVICE_KIND_LABELS[k])}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('Thứ tự')}>
          <Input type="number" value={f.sort} onChange={(e) => setF({ ...f, sort: Number(e.target.value) || 0 })} />
        </Field>
        <Field label={t('Giá mặc định')}>
          <Input type="number" min={0} value={f.price} onChange={(e) => setF({ ...f, price: Number(e.target.value) || 0 })} />
        </Field>
        <Field label={t('Thời lượng mặc định (phút)')}>
          <Input type="number" min={0} value={f.minutes} onChange={(e) => setF({ ...f, minutes: Number(e.target.value) || 0 })} />
        </Field>
        <Field label={t('Hoa hồng thợ')}>
          <div className="flex gap-2">
            <Select value={f.commissionKind} onChange={(e) => setF({ ...f, commissionKind: e.target.value as 'percent' | 'fixed' })} className="w-24!">
              <option value="percent">%</option>
              <option value="fixed">đ</option>
            </Select>
            <Input type="number" min={0} value={f.commissionValue} onChange={(e) => setF({ ...f, commissionValue: Number(e.target.value) || 0 })} />
          </div>
        </Field>
        <div className="flex flex-col justify-end gap-2 pb-1">
          <Toggle checked={f.coatSurcharge} onChange={(v) => setF({ ...f, coatSurcharge: v })} label={t('Phụ thu lông dài')} />
          <Toggle checked={f.active} onChange={(v) => setF({ ...f, active: v })} label={t('Đang dùng')} />
        </div>
      </div>
      {f.kind !== 'stay' && (
        <div className="mt-4 overflow-x-auto">
          <div className="mb-1 text-sm font-medium">{t('Bảng giá theo loài và hạng cân (giá / phút)')}</div>
          <table className="text-sm">
            <thead>
              <tr className="text-xs text-slate-500">
                <th className="pr-2 text-left">{t('Loài')}</th>
                {SIZES.map((z) => (
                  <th key={z} className="px-1">
                    {z}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {SP.map((sp) => (
                <tr key={sp}>
                  <td className="pr-2 font-medium">{t(SPECIES_LABELS[sp])}</td>
                  {SIZES.map((z) => {
                    const c = cell(sp, z);
                    return (
                      <td key={z} className="px-1 py-1 align-top">
                        <Input
                          type="number"
                          className="w-28"
                          placeholder={String(f.price)}
                          value={c?.price ?? ''}
                          onChange={(e) => (e.target.value === '' ? setCell(sp, z, null) : setCell(sp, z, { price: Number(e.target.value) || 0 }))}
                        />
                        <Input
                          type="number"
                          className="mt-1 w-28"
                          placeholder={`${f.minutes} ${t('phút')}`}
                          value={c?.minutes ?? ''}
                          disabled={!c}
                          onChange={(e) => setCell(sp, z, { minutes: Number(e.target.value) || 0 })}
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}

// ---------- chuồng
export function KennelsTab() {
  const q = useKennels();
  const [edit, setEdit] = useState<KennelDto | 'new' | null>(null);
  if (!q.data) return <Loading />;
  return (
    <div data-tour="kennel-list">
    <Card
      title={t('Chuồng lưu trú')}
      actions={
        <Button data-tour="kennel-add" size="sm" onClick={() => setEdit('new')}>
          <Plus size={14} /> {t('Thêm chuồng')}
        </Button>
      }
    >
      <p className="mb-3 text-sm text-slate-500">{t('Cỡ chuồng là hạng cân lớn nhất chuồng chứa được. Giá theo ngày, sửa riêng được trên từng phiếu nếu có quyền.')}</p>
      <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {q.data.map((k) => (
          <button key={k.id} onClick={() => setEdit(k)} className={cx('rounded-lg border border-slate-200 p-3 text-left hover:border-brand-400', !k.active && 'opacity-50')}>
            <div className="flex items-center justify-between">
              <span className="font-semibold">{k.name}</span>
              <Badge color="sky">{k.size}</Badge>
            </div>
            <div className="mt-1 text-xs text-slate-500">
              {k.species === 'any' ? t('Mọi loài') : t(SPECIES_LABELS[k.species])} · {fmtVnd(k.dailyRate)}/{t('ngày')}
            </div>
          </button>
        ))}
      </div>
      {edit && <KennelDialog k={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
    </Card>
    </div>
  );
}

function KennelDialog({ k, onClose }: { k: KennelDto | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState<Omit<KennelDto, 'id'>>(k ?? { name: '', size: 'M', species: 'any', dailyRate: 150000, sort: 0, active: true });
  const { busy, run } = useSave(() => {
    void qc.invalidateQueries({ queryKey: ['kennels'] });
    void qc.invalidateQueries({ queryKey: ['kennel-board'] });
    onClose();
  });
  return (
    <Modal open onClose={onClose} title={k ? k.name : t('Thêm chuồng')} footer={<Footer onClose={onClose} busy={busy} onSave={() => void run(() => (k ? api.put(`/kennels/${k.id}`, f) : api.post('/kennels', f)))} />}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('Tên chuồng')}>
          <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoFocus />
        </Field>
        <Field label={t('Cỡ chuồng')}>
          <Select value={f.size} onChange={(e) => setF({ ...f, size: e.target.value as Size })}>
            {SIZES.map((z) => (
              <option key={z}>{z}</option>
            ))}
          </Select>
        </Field>
        <Field label={t('Loài')}>
          <Select value={f.species} onChange={(e) => setF({ ...f, species: e.target.value as KennelDto['species'] })}>
            <option value="any">{t('Mọi loài')}</option>
            <option value="dog">{t('Chó')}</option>
            <option value="cat">{t('Mèo')}</option>
          </Select>
        </Field>
        <Field label={t('Giá mỗi ngày')}>
          <Input type="number" min={0} value={f.dailyRate} onChange={(e) => setF({ ...f, dailyRate: Number(e.target.value) || 0 })} />
        </Field>
        <Field label={t('Thứ tự')}>
          <Input type="number" value={f.sort} onChange={(e) => setF({ ...f, sort: Number(e.target.value) || 0 })} />
        </Field>
        <div className="flex items-end pb-2">
          <Toggle checked={f.active} onChange={(v) => setF({ ...f, active: v })} label={t('Đang dùng')} />
        </div>
      </div>
    </Modal>
  );
}
