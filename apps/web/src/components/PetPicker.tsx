// SPDX-License-Identifier: GPL-3.0-or-later
// Chọn thú cưng khi đặt lịch / đặt chuồng: tìm theo tên thú, tên chủ, số điện thoại; tạo nhanh chủ + thú mới.
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Plus, Search } from 'lucide-react';
import { SPECIES, SPECIES_LABELS, type CustomerDto, type PetDto, type Species } from '@petcare/shared';
import { api, errMsg } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { toast } from '../lib/store.ts';
import { kg } from '../lib/pet.ts';
import { Badge, Button, Field, Input, Modal, Select, cx } from './ui.tsx';

function useDebounced<T>(v: T, ms = 250): T {
  const [d, setD] = useState(v);
  useEffect(() => {
    const h = setTimeout(() => setD(v), ms);
    return () => clearTimeout(h);
  }, [v, ms]);
  return d;
}

export function PetBadges({ pet }: { pet: Pick<PetDto, 'biteWarning' | 'allergies' | 'size' | 'weightG' | 'longCoat'> }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <Badge color="sky">
        {pet.size} · {kg(pet.weightG)}
      </Badge>
      {pet.longCoat && <Badge color="violet">{t('Lông dài')}</Badge>}
      {pet.biteWarning && (
        <Badge color="red">
          <AlertTriangle size={12} className="mr-1" /> {t('Cảnh báo cắn')}
        </Badge>
      )}
      {pet.allergies && <Badge color="amber">{t('Dị ứng: {x}', { x: pet.allergies })}</Badge>}
    </span>
  );
}

export function PetPicker({ value, onChange }: { value: PetDto | null; onChange: (p: PetDto | null) => void }) {
  const [q, setQ] = useState('');
  const dq = useDebounced(q.trim());
  const list = useQuery({ queryKey: ['pets', dq], queryFn: () => api.get<PetDto[]>(`/pets?q=${encodeURIComponent(dq)}`), enabled: !value });
  const [creating, setCreating] = useState(false);
  if (value)
    return (
      <div className="flex items-center justify-between gap-2 rounded-lg border border-brand-300 bg-brand-50 p-2">
        <div>
          <div className="font-semibold">
            {value.name} <span className="text-sm font-normal text-slate-500">({t(SPECIES_LABELS[value.species])}{value.breed ? `, ${value.breed}` : ''})</span>
          </div>
          <div className="text-xs text-slate-600">
            {value.ownerName} · {value.ownerPhone}
          </div>
          <PetBadges pet={value} />
        </div>
        <Button size="sm" variant="ghost" onClick={() => onChange(null)}>
          {t('Đổi')}
        </Button>
      </div>
    );
  return (
    <div>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-3 text-slate-400" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Tên thú cưng, tên chủ hoặc số điện thoại')} className="pl-9" autoFocus />
        </div>
        <Button variant="outline" onClick={() => setCreating(true)}>
          <Plus size={14} /> {t('Khách mới')}
        </Button>
      </div>
      <div className="mt-2 max-h-56 overflow-y-auto rounded-lg border border-slate-200">
        {(list.data ?? []).map((p) => (
          <button key={p.id} type="button" onClick={() => onChange(p)} className="flex w-full items-center justify-between gap-2 border-b border-slate-100 px-3 py-2 text-left hover:bg-slate-50">
            <span>
              <span className="font-medium">{p.name}</span> <span className="text-xs text-slate-500">{t(SPECIES_LABELS[p.species])}</span>
              <span className="block text-xs text-slate-500">
                {p.ownerName} · {p.ownerPhone}
              </span>
            </span>
            <PetBadges pet={p} />
          </button>
        ))}
        {list.data && !list.data.length && <div className="p-3 text-sm text-slate-500">{t('Không tìm thấy, bấm Khách mới để thêm')}</div>}
      </div>
      {creating && (
        <QuickNew
          onClose={() => setCreating(false)}
          onDone={(p) => {
            setCreating(false);
            onChange(p);
          }}
        />
      )}
    </div>
  );
}

/** Thêm nhanh chủ nuôi (hoặc dùng chủ có sẵn theo số điện thoại) và một thú cưng. */
export function QuickNew({ onClose, onDone, customer }: { onClose: () => void; onDone: (p: PetDto) => void; customer?: CustomerDto }) {
  const qc = useQueryClient();
  const [f, setF] = useState({ ownerName: customer?.name ?? '', phone: customer?.phone ?? '', name: '', species: 'dog' as Species, breed: '', weightKg: '', longCoat: false });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      let cid = customer?.id;
      if (!cid) {
        const found = f.phone.replace(/\D/g, '').length >= 6 ? (await api.get<CustomerDto[]>(`/customers?q=${encodeURIComponent(f.phone)}`)).find((c) => c.phone === f.phone.replace(/[^\d+]/g, '')) : undefined;
        cid = found?.id ?? (await api.post<CustomerDto>('/customers', { name: f.ownerName, phone: f.phone, note: '' })).id;
      }
      const p = await api.post<PetDto>('/pets', {
        customerId: cid,
        name: f.name,
        species: f.species,
        breed: f.breed,
        weightG: Math.round(Number(f.weightKg.replace(',', '.')) * 1000) || 0,
        longCoat: f.longCoat,
      });
      void qc.invalidateQueries({ queryKey: ['customers'] });
      void qc.invalidateQueries({ queryKey: ['pets'] });
      toast(t('Đã lưu'));
      onDone(p);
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
      title={t('Khách mới')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('Hủy')}
          </Button>
          <Button onClick={save} loading={busy} disabled={!f.name}>
            {t('Lưu')}
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {!customer && (
          <>
            <Field label={t('Tên chủ nuôi')}>
              <Input value={f.ownerName} onChange={(e) => setF({ ...f, ownerName: e.target.value })} autoFocus />
            </Field>
            <Field label={t('Số điện thoại')}>
              <Input value={f.phone} inputMode="tel" onChange={(e) => setF({ ...f, phone: e.target.value })} />
            </Field>
          </>
        )}
        <Field label={t('Tên thú cưng')}>
          <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <Field label={t('Loài')}>
          <Select value={f.species} onChange={(e) => setF({ ...f, species: e.target.value as Species })}>
            {SPECIES.map((s) => (
              <option key={s} value={s}>
                {t(SPECIES_LABELS[s])}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('Giống')}>
          <Input value={f.breed} onChange={(e) => setF({ ...f, breed: e.target.value })} />
        </Field>
        <Field label={t('Cân nặng (kg)')}>
          <Input value={f.weightKg} inputMode="decimal" onChange={(e) => setF({ ...f, weightKg: e.target.value })} />
        </Field>
        <label className={cx('flex items-center gap-2 text-sm')}>
          <input type="checkbox" checked={f.longCoat} onChange={(e) => setF({ ...f, longCoat: e.target.checked })} /> {t('Lông dài')}
        </label>
      </div>
    </Modal>
  );
}
