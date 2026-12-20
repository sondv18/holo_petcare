// SPDX-License-Identifier: GPL-3.0-or-later
// Hôm nay: số liệu nhanh và nhắc lịch (grooming sắp tới, nhận/trả chuồng, quá hạn, tiêm phòng sắp hết hạn).
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { BedDouble, Bell, Scissors, Syringe, Wallet } from 'lucide-react';
import type { ReminderDto } from '@petcare/shared';
import { api } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { fmtDate, fmtVnd } from '../lib/format.ts';
import { hhmm } from '../lib/pet.ts';
import { Card, Loading, PageHeader } from '../components/ui.tsx';
import { OnboardingChecklist } from '../onboarding/index.ts';
import { OrderDetail } from '../components/OrderDetail.tsx';
import { PetDialog } from './Pets.tsx';

interface Today {
  day: string;
  groomOpen: number;
  groomBooked: number;
  inHouse: number;
  kennels: number;
  /** null: vai trò không có quyền xem (máy chủ không gửi số). */
  revenue: number | null;
  collected: number | null;
  reminders: ReminderDto[];
}

const KIND_LABEL: Record<ReminderDto['kind'], string> = {
  groom_soon: 'Lịch grooming sắp tới',
  checkin_today: 'Nhận chuồng hôm nay',
  checkout_today: 'Trả chuồng hôm nay',
  overdue: 'Quá ngày trả chuồng',
  vaccine: 'Tiêm phòng sắp hết hạn',
  unpaid: 'Còn nợ',
};

export default function TodayPage() {
  const q = useQuery({ queryKey: ['today'], queryFn: () => api.get<Today>('/today'), refetchInterval: 60_000 });
  const [order, setOrder] = useState<string | null>(null);
  const [pet, setPet] = useState<string | null>(null);
  if (!q.data) return <Loading />;
  const d = q.data;
  const groups = (Object.keys(KIND_LABEL) as ReminderDto['kind'][]).map((k) => ({ k, items: d.reminders.filter((r) => r.kind === k) })).filter((g) => g.items.length);
  return (
    <div>
      <PageHeader title={t('Hôm nay')} subtitle={fmtDate(d.day)} />
      <OnboardingChecklist />
      <div data-tour="today-stats" className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat to="/groom" icon={<Scissors size={18} />} label={t('Grooming đang làm')} value={String(d.groomOpen)} hint={t('{n} lịch đã đặt', { n: d.groomBooked })} />
        <Stat to="/stays" icon={<BedDouble size={18} />} label={t('Đang lưu trú')} value={`${d.inHouse}/${d.kennels}`} hint={t('chuồng có thú')} />
        {d.revenue !== null && <Stat to="/orders" icon={<Wallet size={18} />} label={t('Doanh thu chốt hôm nay')} value={fmtVnd(d.revenue)} />}
        {d.collected !== null && <Stat to="/cash" icon={<Wallet size={18} />} label={t('Tiền đã thu hôm nay')} value={fmtVnd(d.collected)} hint={t('gồm cọc, trừ hoàn')} />}
      </div>
      <div data-tour="today-reminders">
      <Card title={t('Nhắc lịch')}>
        {!groups.length && <div className="text-sm text-slate-400">{t('Không có việc cần nhắc')}</div>}
        <div className="grid gap-4 lg:grid-cols-2">
          {groups.map((g) => (
            <div key={g.k}>
              <div className="mb-1 flex items-center gap-2 text-sm font-semibold">
                {g.k === 'vaccine' ? <Syringe size={14} /> : <Bell size={14} />} {t(KIND_LABEL[g.k])} ({g.items.length})
              </div>
              <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                {g.items.map((r, i) => (
                  <button
                    key={i}
                    className="flex w-full justify-between gap-2 px-3 py-1.5 text-left text-sm hover:bg-slate-50"
                    onClick={() => (r.orderId ? setOrder(r.orderId) : r.petId && setPet(r.petId))}
                  >
                    <span className={g.k === 'overdue' ? 'text-red-700' : ''}>{r.text}</span>
                    <span className="shrink-0 text-xs text-slate-500">{r.at ? `${hhmm(r.at)} ${fmtDate(r.day)}` : fmtDate(r.day)}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Card>
      </div>
      {order && <OrderDetail id={order} onClose={() => setOrder(null)} />}
      {pet && <PetDialog id={pet} onClose={() => setPet(null)} />}
    </div>
  );
}

function Stat({ to, icon, label, value, hint }: { to: string; icon: React.ReactNode; label: string; value: string; hint?: string }) {
  return (
    <Link to={to} className="rounded-xl border border-slate-200 bg-white p-4 hover:border-brand-400">
      <div className="flex items-center gap-2 text-sm text-slate-500">
        {icon} {label}
      </div>
      <div className="mt-1 text-2xl font-semibold">{value}</div>
      {hint && <div className="text-xs text-slate-500">{hint}</div>}
    </Link>
  );
}
