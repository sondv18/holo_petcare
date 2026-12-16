// SPDX-License-Identifier: GPL-3.0-or-later
// Báo cáo: doanh thu grooming, lưu trú, bán hàng; công suất chuồng; thu chi; lợi nhuận gộp.
import { t } from '../lib/i18n.ts';
import { useApp } from '../lib/store.ts';
import { Card, PageHeader } from '../components/ui.tsx';
import { ReportSection } from './Reports.tsx';

export default function Dashboard() {
  const can = useApp((s) => s.can);
  return (
    <div className="space-y-4">
      <PageHeader title={t('Báo cáo')} subtitle={t('Doanh thu tính theo ngày chốt phiếu, cộng cọc giữ lại khi hủy, trừ tiền trả lại khách.')} />
      {can('report.view') ? <ReportSection /> : <Card>{t('Bạn không có quyền xem báo cáo.')}</Card>}
    </div>
  );
}
