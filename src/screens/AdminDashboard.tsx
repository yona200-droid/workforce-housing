import { useMemo, useState } from 'react';
import type { Corporation, DealDocument, HousingRequest, Offer } from '../lib/types';
import { formatDateHeb, formatDateTimeHeb, formatILS } from '../lib/utils';
import DealView from '../components/DealView';
import { LogOut, RefreshCw, FolderOpen, Building2 } from 'lucide-react';

interface Props {
  workspace: Workspace;
  corporations: Corporation[];
  onRefresh: () => Promise<void>;
  onLogout: () => void;
}

import { loadWorkspace, type Workspace } from '../lib/data';

export default function AdminDashboard({ workspace, corporations, onRefresh, onLogout }: Props) {
  const [openDeal, setOpenDeal] = useState<{ deal: DealDocument; offer: Offer; request: HousingRequest } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const corpName = (id: string) => corporations.find((c) => c.id === id)?.name ?? 'לא ידוע';

  // Admin sees internal deals only — external offers stay private to the corporation.
  const internalDeals = useMemo(
    () =>
      workspace.deals
        .map((deal) => {
          const request = workspace.requests.find((r) => r.id === deal.request_id);
          const offer = workspace.offers.find((o) => o.id === deal.offer_id);
          return { deal, request, offer };
        })
        .filter((row): row is { deal: DealDocument; request: HousingRequest; offer: Offer } => !!row.request && !!row.offer)
        .filter((row) => row.offer.source === 'internal'),
    [workspace]
  );

  const distributed = workspace.requests.filter((r) => r.is_distributed && r.status === 'open');
  const totalDeals = internalDeals.length;
  const totalFiles = internalDeals.reduce((sum, row) => sum + row.deal.file_urls.length, 0);

  return (
    <div className="min-h-screen" dir="rtl">
      <header className="sticky top-0 z-10 border-b border-surface-border bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3">
          <div className="flex items-center gap-3">
            <h1 className="text-[15px] font-semibold text-accent">דיור מהיר לעובדים — ניהול מערכת</h1>
            <span className="badge border border-accent/20 bg-accent-pale text-accent">מנהל מערכת</span>
          </div>
          <div className="flex items-center gap-2">
            <button className="btn-secondary flex items-center gap-1.5" onClick={() => onRefresh().catch(() => setError('רענון הנתונים נכשל.'))}>
              <RefreshCw size={14} /> רענון
            </button>
            <button className="btn-secondary flex items-center gap-1.5" onClick={onLogout}>
              <LogOut size={14} /> יציאה
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-5">
        {error && <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700">{error}</div>}

        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatCard label="תאגידים רשומים" value={String(corporations.length)} />
          <StatCard label="פניות מופצות (פתוחות)" value={String(distributed.length)} />
          <StatCard label="עסקאות פנימיות סגורות" value={String(totalDeals)} />
          <StatCard label="קבצים בכספת" value={String(totalFiles)} />
        </section>

        <section className="panel">
          <div className="border-b border-surface-border px-4 py-3">
            <h2 className="text-[14px] font-semibold text-accent">פניות מופצות למתווכים</h2>
            <p className="mt-0.5 text-[12px] text-slate-500">פניות פתוחות שהתאגידים אישרו להפצה. פניות פרטיות אינן מוצגות כאן.</p>
          </div>
          <div className="overflow-x-auto px-4 py-2">
            {distributed.length === 0 ? (
              <p className="py-6 text-center text-[13px] text-slate-500">אין פניות מופצות כרגע.</p>
            ) : (
              <table className="table-ops min-w-[640px]">
                <thead>
                  <tr>
                    <th>עיר / אזור</th>
                    <th>תאגיד</th>
                    <th>מיטות</th>
                    <th>כניסה</th>
                    <th>תקציב</th>
                    <th>הצעות</th>
                  </tr>
                </thead>
                <tbody>
                  {distributed.map((request) => (
                    <tr key={request.id}>
                      <td className="font-medium">{request.city}</td>
                      <td>{corpName(request.corporation_id)}</td>
                      <td>{request.beds_needed}</td>
                      <td>{formatDateHeb(request.move_in_date)}</td>
                      <td>
                        {formatILS(request.budget_amount)} ({request.budget_mode === 'per_bed' ? 'למיטה' : 'לדירה'})
                      </td>
                      <td>{workspace.offers.filter((o) => o.request_id === request.id).length}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>

        <section className="panel">
          <div className="border-b border-surface-border px-4 py-3">
            <h2 className="text-[14px] font-semibold text-accent">עסקאות פנימיות סגורות</h2>
            <p className="mt-0.5 text-[12px] text-slate-500">כולל חוזים חתומים ותמונות צ׳ק שהועלו לכספת. הצעות חיצוניות אינן חשופות כאן.</p>
          </div>
          <div className="overflow-x-auto px-4 py-2">
            {internalDeals.length === 0 ? (
              <p className="py-6 text-center text-[13px] text-slate-500">אין עסקאות פנימיות סגורות עדיין.</p>
            ) : (
              <table className="table-ops min-w-[820px]">
                <thead>
                  <tr>
                    <th>עיר / אזור</th>
                    <th>תאגיד</th>
                    <th>נכס</th>
                    <th>מחיר סופי</th>
                    <th>כניסה</th>
                    <th>נסגר</th>
                    <th>קבצים</th>
                    <th>פעולה</th>
                  </tr>
                </thead>
                <tbody>
                  {internalDeals.map(({ deal, request, offer }) => (
                    <tr key={deal.id}>
                      <td className="font-medium">{request.city}</td>
                      <td><span className="flex items-center gap-1"><Building2 size={12} className="text-slate-400" />{corpName(request.corporation_id)}</span></td>
                      <td>{offer.address_or_area}</td>
                      <td>{formatILS(deal.final_price)}</td>
                      <td>{formatDateHeb(deal.final_move_in_date)}</td>
                      <td>{formatDateTimeHeb(deal.closed_at)}</td>
                      <td>{deal.file_urls.length > 0 ? `${deal.file_urls.length} קבצים` : '—'}</td>
                      <td>
                        <button
                          className="btn-secondary flex items-center gap-1.5 px-2 py-1 text-[12px]"
                          onClick={() => setOpenDeal({ deal, offer, request })}
                        >
                          <FolderOpen size={13} /> פתיחת תיק
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      </main>

      {openDeal && <DealView {...openDeal} onClose={() => setOpenDeal(null)} />}
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="panel px-4 py-3">
      <div className="text-[11px] text-slate-500">{label}</div>
      <div className="text-[20px] font-semibold text-accent">{value}</div>
    </div>
  );
}
