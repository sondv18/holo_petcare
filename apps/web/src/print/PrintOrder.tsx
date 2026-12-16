// SPDX-License-Identifier: GPL-3.0-or-later
// Phiếu in khổ máy in nhiệt 80mm hoặc 58mm: phiếu grooming, lưu trú, bán hàng.
import { useEffect } from 'react';
import { useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { ORDER_KIND_LABELS, PAY_METHOD_LABELS, type OrderDto, type ShopDto } from '@petcare/shared';
import { api } from '../lib/api.ts';
import { autoPrint } from '../lib/print.ts';
import { t } from '../lib/i18n.ts';
import { fmtDate, fmtNum } from '../lib/format.ts';
import { QrImage } from '../components/QrImage.tsx';

const Line = ({ l, r, b }: { l: string; r: string; b?: boolean }) => (
  <div className={`row ${b ? 'b' : ''}`}>
    <span>{l}</span>
    <span>{r}</span>
  </div>
);

export default function PrintOrder() {
  const { id } = useParams();
  const shop = useQuery({ queryKey: ['shop'], queryFn: () => api.get<ShopDto>('/shop') });
  const q = useQuery({ queryKey: ['order', id], queryFn: () => api.get<OrderDto>(`/orders/${id}`) });
  const due = Math.max(0, q.data?.due ?? 0);
  const qr = useQuery({ queryKey: ['vietqr', due], queryFn: () => api.get<{ payload: string | null }>(`/vietqr?amount=${due}`), enabled: due > 0 });
  const ready = !!shop.data && !!q.data && (due === 0 || !!qr.data);
  useEffect(() => {
    if (ready) autoPrint();
  }, [ready]);
  if (!shop.data || !q.data) return null;
  const s = shop.data;
  const d = q.data;
  const w = s.paperWidth === '58' ? 58 : 80;
  const lines = d.lines.filter((l) => l.billable);
  return (
    <div className="receipt" style={{ width: `${w - 6}mm` }}>
      <style>{`
        @page { size: ${w}mm auto; margin: 0; }
        html, body, #root { height: auto; background: #fff; }
        body { margin: 0; }
        .receipt { margin: 0 auto; padding: 2mm 3mm; font-family: Arial, 'Segoe UI', sans-serif; font-size: ${w === 58 ? 10 : 12}px; color: #000; line-height: 1.3; }
        .receipt .c { text-align: center; }
        .receipt .b { font-weight: bold; }
        .receipt .big { font-size: ${w === 58 ? 13 : 16}px; font-weight: bold; }
        .receipt hr { border: 0; border-top: 1px dashed #000; margin: 4px 0; }
        .receipt .row { display: flex; justify-content: space-between; gap: 4px; }
        .receipt .muted { font-size: 0.9em; }
        @media screen { body { background: #e2e8f0; } .receipt { background: #fff; margin: 16px auto; box-shadow: 0 1px 4px rgba(0,0,0,.2); } }
      `}</style>
      <div className="c">
        <div className="big">{s.name}</div>
        {s.address && <div>{s.address}</div>}
        {s.phone && <div>{t('ĐT: {phone}', { phone: s.phone })}</div>}
      </div>
      <hr />
      <div className="c b">{t(ORDER_KIND_LABELS[d.kind]).toUpperCase()}</div>
      <div className="c">{d.code}</div>
      {(d.status === 'cancelled' || d.status === 'no_show') && <div className="c b">{t('ĐÃ HỦY')}</div>}
      <div>{new Date(d.createdAt).toLocaleString()}</div>
      {d.customerId && (
        <div>
          {t('Khách')}: {d.customerName || d.customerPhone}
        </div>
      )}
      {d.petName && (
        <div className="b">
          {t('Thú cưng')}: {d.petName}
          {d.biteWarning ? ` · ${t('CẢNH BÁO CẮN')}` : ''}
        </div>
      )}
      {d.stay && (
        <div>
          {t('Chuồng')}: {d.stay.kennelName} · {fmtDate(d.stay.startDay)} → {fmtDate(d.stay.endDay)}
        </div>
      )}
      {d.groom?.groomerName && (
        <div>
          {t('Người làm')}: {d.groom.groomerName}
        </div>
      )}
      <hr />
      {lines.map((l) => (
        <div key={l.id}>
          <div>{l.name}</div>
          <Line l={`${l.qty} × ${fmtNum(l.price)}`} r={fmtNum(l.amount)} />
        </div>
      ))}
      <hr />
      {d.discount > 0 && <Line l={t('Giảm giá')} r={`-${fmtNum(d.discount)}`} />}
      <Line l={t('Tổng')} r={fmtNum(d.total)} b />
      {d.payments.map((p) => (
        <Line key={p.id} l={`${p.kind === 'deposit' ? t('Cọc') : p.kind === 'refund' ? t('Hoàn') : t('Thu')} · ${t(PAY_METHOD_LABELS[p.method])}`} r={(p.kind === 'refund' ? '-' : '') + fmtNum(p.amount)} />
      ))}
      {d.due !== 0 && <Line l={d.due > 0 ? t('Còn phải thu') : t('Phải hoàn khách')} r={fmtNum(Math.abs(d.due))} b />}
      {qr.data?.payload && (
        <div className="c" style={{ marginTop: 6 }}>
          <QrImage text={qr.data.payload} size={w === 58 ? 130 : 170} />
          <div className="muted">
            {s.bankAccountName} · {s.bankAccountNo}
          </div>
        </div>
      )}
      <hr />
      {s.receiptFooter && <div className="c">{s.receiptFooter}</div>}
    </div>
  );
}
