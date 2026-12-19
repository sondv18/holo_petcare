// SPDX-License-Identifier: GPL-3.0-or-later
// Cài đặt: 4 tab gọn. Màn rộng dàn các khối thành nhiều cột; màn hẹp xếp dọc.
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { VN_BANKS, type Policy, type ShopDto } from '@petcare/shared';
import { api, download, errMsg } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { toast, useApp } from '../lib/store.ts';
import { Appearance } from '../components/Appearance.tsx';
import { LegalSummary } from '../components/Terms.tsx';
import { KennelsTab, ServicesTab } from './Catalog.tsx';
import { fmtDateTime } from '../lib/format.ts';
import { Button, Card, Field, Input, Loading, PageHeader, Select, Tabs } from '../components/ui.tsx';
import { OnboardingSettingsCard } from '../onboarding/index.ts';

type Tab = 'shop' | 'services' | 'kennels' | 'appearance' | 'account';
const ALIAS: Record<string, Tab> = { about: 'account' };

export default function Settings() {
  const can = useApp((s) => s.can);
  // Giữ tab trên địa chỉ (?tab=): đổi ngôn ngữ vẽ lại cả ứng dụng nhưng vẫn ở đúng tab
  const [sp, setSp] = useSearchParams();
  const items: { id: Tab; label: string }[] = [
    ...(can('settings.manage') ? [{ id: 'shop' as Tab, label: t('Cửa hàng') }] : []),
    ...(can('catalog.manage') ? [{ id: 'services' as Tab, label: t('Dịch vụ & bảng giá') }] : []),
    ...(can('catalog.manage') ? [{ id: 'kennels' as Tab, label: t('Chuồng lưu trú') }] : []),
    { id: 'appearance', label: t('Giao diện & ngôn ngữ') },
    { id: 'account', label: t('Tài khoản & điều khoản') },
  ];
  const want = sp.get('tab') ?? '';
  const tab: Tab = items.find((i) => i.id === (ALIAS[want] ?? want))?.id ?? items[0]!.id;
  const setTab = (v: Tab) => setSp({ tab: v }, { replace: true });
  return (
    <div>
      <PageHeader title={t('Cài đặt')} />
      <div data-tour="settings-tabs">
        <Tabs value={tab} onChange={setTab} items={items} />
      </div>
      {tab === 'shop' && <Shop />}
      {tab === 'services' && <ServicesTab />}
      {tab === 'kennels' && <KennelsTab />}
      {tab === 'appearance' && (
        <div className="space-y-4">
          <Appearance />
          <OnboardingSettingsCard />
        </div>
      )}
      {tab === 'account' && (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <Account />
          <Card title={t('Điều khoản sử dụng và miễn trừ trách nhiệm')}>
            <LegalSummary />
          </Card>
        </div>
      )}
    </div>
  );
}

// ---------- cửa hàng: thông tin, quy tắc nghiệp vụ, chuyển khoản, in phiếu; một nút Lưu cho cả tab
function Shop() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['shop'], queryFn: () => api.get<ShopDto>('/shop') });
  const pq = useQuery({ queryKey: ['policy'], queryFn: () => api.get<Policy>('/policy') });
  const [f, setF] = useState<ShopDto | null>(null);
  const [pol, setPol] = useState<Policy | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (q.data) setF(q.data);
  }, [q.data]);
  useEffect(() => {
    if (pq.data) setPol(pq.data);
  }, [pq.data]);
  if (!f || !pol) return <Loading />;
  const dirty = JSON.stringify(f) !== JSON.stringify(q.data) || JSON.stringify(pol) !== JSON.stringify(pq.data);
  const save = async () => {
    setBusy(true);
    try {
      await Promise.all([api.put('/shop', f), api.put('/policy', pol)]);
      await Promise.all(['shop', 'policy'].map((k) => qc.invalidateQueries({ queryKey: [k] })));
      toast(t('Đã lưu'));
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  const vacc = (sp: 'dog' | 'cat' | 'other') => (
    <Input
      value={pol.requiredVaccines[sp].join(', ')}
      onChange={(e) =>
        setPol({
          ...pol,
          requiredVaccines: {
            ...pol.requiredVaccines,
            [sp]: e.target.value
              .split(',')
              .map((x) => x.trimStart())
              .filter((x, i, a) => x || i === a.length - 1),
          },
        })
      }
    />
  );
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-500">{t('Hiện trên giao diện và phiếu in.')}</p>
        <Button data-tour="settings-save" onClick={save} loading={busy} disabled={!dirty}>
          {dirty ? t('Lưu thay đổi') : t('Đã lưu')}
        </Button>
      </div>
      <div className="grid items-start gap-4 xl:grid-cols-2">
        <div data-tour="settings-shop">
        <Card title={t('Thông tin cửa hàng')}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('Tên cửa hàng')} className="sm:col-span-2">
              <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
            </Field>
            <Field label={t('Địa chỉ')}>
              <Input value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} />
            </Field>
            <Field label={t('Số điện thoại')}>
              <Input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
            </Field>
            <Field label={t('Múi giờ')} hint={t('Dùng để tính ngày của phiếu. Để trống: theo giờ của máy chạy phần mềm.')} className="sm:col-span-2">
              <Input value={f.timezone} placeholder="Asia/Ho_Chi_Minh" onChange={(e) => setF({ ...f, timezone: e.target.value })} />
            </Field>
          </div>
        </Card>
        </div>
        <div data-tour="settings-rules">
        <Card title={t('Quy tắc nghiệp vụ')}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('Ngưỡng hạng cân S, M, L, XL (kg)')} hint={t('Nặng hơn ngưỡng cuối là XXL. Giá và thời lượng dịch vụ theo hạng cân.')} className="sm:col-span-2">
              <div className="grid grid-cols-4 gap-2">
                {pol.sizeLimits.map((g, i) => (
                  <Input
                    key={i}
                    type="number"
                    step="0.5"
                    min={0.1}
                    value={g / 1000}
                    onChange={(e) => {
                      const a = [...pol.sizeLimits];
                      a[i] = Math.round(Number(e.target.value) * 1000);
                      setPol({ ...pol, sizeLimits: a });
                    }}
                  />
                ))}
              </div>
            </Field>
            <Field label={t('Phụ thu lông dài (%)')} hint={t('Cộng vào giá và thời lượng dịch vụ có đánh dấu phụ thu lông.')}>
              <Input type="number" min={0} value={pol.longCoatPct} onChange={(e) => setPol({ ...pol, longCoatPct: Number(e.target.value) || 0 })} />
            </Field>
            <Field label={t('Nhắc tiêm phòng trước (ngày)')}>
              <Input type="number" min={1} value={pol.vaccineRemindDays} onChange={(e) => setPol({ ...pol, vaccineRemindDays: Number(e.target.value) || 1 })} />
            </Field>
            <Field label={t('Giờ mở cửa')}>
              <Input type="time" value={hm(pol.openMinute)} onChange={(e) => setPol({ ...pol, openMinute: mins(e.target.value) })} />
            </Field>
            <Field label={t('Giờ đóng cửa')}>
              <Input type="time" value={hm(pol.closeMinute)} onChange={(e) => setPol({ ...pol, closeMinute: mins(e.target.value) })} />
            </Field>
            <Field label={t('Vắc xin bắt buộc khi lưu trú: chó')} hint={t('Cách nhau dấu phẩy. Thiếu hoặc hết hạn thì không nhận lưu trú.')} className="sm:col-span-2">
              {vacc('dog')}
            </Field>
            <Field label={t('Vắc xin bắt buộc khi lưu trú: mèo')} className="sm:col-span-2">
              {vacc('cat')}
            </Field>
          </div>
        </Card>
        </div>
        <Card title={t('Tài khoản nhận chuyển khoản')}>
          <p className="mb-3 text-sm text-slate-500">{t('Khi khách chuyển khoản, phiếu hiện mã VietQR đúng số tiền. Mã tạo ngay trên máy, không cần mạng.')}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('Ngân hàng')}>
              <Select value={f.bankBin} onChange={(e) => setF({ ...f, bankBin: e.target.value })}>
                <option value="">{t('Chưa chọn')}</option>
                {VN_BANKS.map((b) => (
                  <option key={b.bin} value={b.bin}>
                    {b.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t('Số tài khoản')}>
              <Input value={f.bankAccountNo} onChange={(e) => setF({ ...f, bankAccountNo: e.target.value.trim() })} />
            </Field>
            <Field label={t('Tên chủ tài khoản')} className="sm:col-span-2">
              <Input value={f.bankAccountName} onChange={(e) => setF({ ...f, bankAccountName: e.target.value.toUpperCase() })} />
            </Field>
          </div>
        </Card>
        <Backups />
        <Card title={t('In phiếu')}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('Khổ giấy máy in nhiệt')}>
              <Select value={f.paperWidth} onChange={(e) => setF({ ...f, paperWidth: e.target.value as '80' | '58' })}>
                <option value="80">80 mm (K80)</option>
                <option value="58">58 mm (K58)</option>
              </Select>
            </Field>
            <label className="flex items-center gap-2 self-end pb-2 text-sm">
              <input type="checkbox" checked={f.autoPrint} onChange={(e) => setF({ ...f, autoPrint: e.target.checked })} /> {t('Tự in phiếu sau khi lưu')}
            </label>
            <Field label={t('Lời chào cuối phiếu')} className="sm:col-span-2">
              <Input value={f.receiptFooter} onChange={(e) => setF({ ...f, receiptFooter: e.target.value })} />
            </Field>
          </div>
        </Card>
      </div>
    </div>
  );
}

const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const mins = (s: string) => {
  const [h, m] = s.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};

// ---------- sao lưu: tạo ngay và tải về (ngoài bản tự sao lưu mỗi ngày)
function Backups() {
  const q = useQuery({ queryKey: ['backups'], queryFn: () => api.get<{ name: string; size: number; createdAt: number }[]>('/backups') });
  const [busy, setBusy] = useState(false);
  const make = async () => {
    setBusy(true);
    try {
      const r = await api.post<{ name: string }>('/backups');
      await q.refetch();
      toast(t('Đã sao lưu: {name}', { name: r.name }));
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card
      title={t('Sao lưu dữ liệu')}
      actions={
        <Button size="sm" onClick={make} loading={busy}>
          {t('Sao lưu ngay')}
        </Button>
      }
    >
      <p className="mb-2 text-sm text-slate-500">{t('Phần mềm tự sao lưu mỗi ngày. Tải bản sao lưu về để cất ở nơi khác (USB, ổ mạng).')}</p>
      <div className="max-h-48 overflow-y-auto text-sm">
        {(q.data ?? []).slice(0, 20).map((b) => (
          <div key={b.name} className="flex items-center justify-between gap-2 border-b border-slate-100 py-1">
            <span className="truncate font-mono text-xs">{b.name}</span>
            <span className="shrink-0 text-xs text-slate-500">{fmtDateTime(b.createdAt)}</span>
            <Button size="xs" variant="ghost" onClick={() => void download(`/backups/${b.name}`, b.name).catch((e) => toast(errMsg(e), 'error'))}>
              {t('Tải về')}
            </Button>
          </div>
        ))}
      </div>
    </Card>
  );
}

// ---------- tài khoản
function Account() {
  const me = useApp((s) => s.me)!;
  const [f, setF] = useState({ current: '', next: '', next2: '' });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (f.next !== f.next2) return toast(t('Hai mật khẩu không khớp'), 'error');
    setBusy(true);
    try {
      await api.post('/auth/password', { current: f.current, next: f.next });
      setF({ current: '', next: '', next2: '' });
      toast(t('Đã đổi mật khẩu'));
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card title={t('Đổi mật khẩu · {name}', { name: `${me.fullName} (@${me.username})` })}>
      <div className="space-y-3">
        <Field label={t('Mật khẩu hiện tại')}>
          <Input type="password" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} autoComplete="current-password" />
        </Field>
        <Field label={t('Mật khẩu mới')}>
          <Input type="password" value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} autoComplete="new-password" />
        </Field>
        <Field label={t('Nhập lại mật khẩu mới')}>
          <Input type="password" value={f.next2} onChange={(e) => setF({ ...f, next2: e.target.value })} autoComplete="new-password" />
        </Field>
        <Button onClick={save} loading={busy} disabled={!f.current || f.next.length < 8}>
          {t('Đổi mật khẩu')}
        </Button>
      </div>
    </Card>
  );
}
