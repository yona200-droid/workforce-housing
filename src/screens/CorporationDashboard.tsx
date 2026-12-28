import { useState } from 'react';
import type { Corporation, DealDocument, HousingRequest, Offer, Workspace } from '../lib/types';
import {
  formatDateHeb, formatILS, offerPerBed, offerTotal, budgetLabel, sourceLabel,
  distanceLabel, isStale, freshnessLabel, FRESHNESS_HOURS,
} from '../lib/utils';
import { createRequest, distributeRequest, addExternalOffer, closeDeal, markOccupied, updateDealFiles } from '../lib/api';
import FreshnessBadge from '../components/FreshnessBadge';
import Modal from '../components/Modal';
import DealView from '../components/DealView';
import {
  Plus, Upload, LogOut, RefreshCw, ChevronDown, AlertCircle, XCircle, ChevronLeft,
  Copy, Check, MessageCircle, Lock, Loader2,
} from 'lucide-react';

interface Props {
  corporation: Corporation;
  pin: string;
  workspace: Workspace;
  loading: boolean;
  onRefresh: () => Promise<void>;
  onLogout: () => void;
}

type Tab = 'open' | 'closed';
type SortKey = 'price' | 'distance' | 'freshness';

export default function CorporationDashboard({ corporation, pin, workspace, loading, onRefresh, onLogout }: Props) {
  const [tab, setTab] = useState<Tab>('open');
  const [showNewRequest, setShowNewRequest] = useState(false);
  const [distributeCandidate, setDistributeCandidate] = useState<HousingRequest | null>(null);
  const [showDistribute, setShowDistribute] = useState<HousingRequest | null>(null);
  const [showExternalOffer, setShowExternalOffer] = useState<HousingRequest | null>(null);
  const [openDeal, setOpenDeal] = useState<{ deal: DealDocument; offer: Offer; request: HousingRequest } | null>(null);
  const [closingOffer, setClosingOffer] = useState<Offer | null>(null);
  const [occupyCandidate, setOccupyCandidate] = useState<HousingRequest | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>('price');
  const [maxDistance, setMaxDistance] = useState<number>(0); // 0 = no filter
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  const ownRequests = workspace.requests.filter((r) => r.corporation_id === corporation.id);
  const visible = ownRequests.filter((r) => r.status === (tab === 'open' ? 'open' : 'closed'));

  const offersFor = (rid: string) => workspace.offers.filter((o) => o.request_id === rid);
  const dealFor = (rid: string) => workspace.deals.find((d) => d.request_id === rid);

  const run = async (fn: () => Promise<void>, fallback: string) => {
    setBusyAction(true);
    setActionError(null);
    try {
      await fn();
    } catch (err) {
      console.error(err);
      setActionError(fallback);
    } finally {
      setBusyAction(false);
    }
  };

  return (
    <div className="min-h-screen overflow-x-hidden" dir="rtl">
      <header className="sticky top-0 z-10 border-b border-surface-border bg-white">
        <div className="mx-auto max-w-7xl px-4 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 md:flex-nowrap">
            <div className="flex min-w-0 items-center gap-2">
              <h1 className="truncate text-[15px] font-semibold text-accent">דיור מהיר לעובדים</h1>
              <span className="badge hidden border border-surface-border bg-slate-100 text-slate-600 sm:inline-flex">
                {corporation.name}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="badge border border-surface-border bg-slate-100 text-slate-600 sm:hidden">
                {corporation.name}
              </span>
              <button className="btn-secondary flex items-center gap-1.5 px-3" onClick={() => onRefresh()} disabled={loading}>
                {loading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
                <span>רענון</span>
              </button>
              <button className="btn-secondary flex items-center gap-1.5 px-3" onClick={onLogout}>
                <LogOut size={14} />
                <span>יציאה</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl overflow-x-hidden px-4 py-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex overflow-hidden rounded border border-surface-border">
            <button
              className={`px-4 py-1.5 text-[13px] font-medium ${tab === 'open' ? 'bg-accent text-white' : 'bg-white text-slate-600 hover:bg-slate-50'}`}
              onClick={() => setTab('open')}
            >
              פניות פתוחות ({ownRequests.filter((r) => r.status === 'open').length})
            </button>
            <button
              className={`px-4 py-1.5 text-[13px] font-medium ${tab === 'closed' ? 'bg-accent text-white' : 'bg-white text-slate-600 hover:bg-slate-50'}`}
              onClick={() => setTab('closed')}
            >
              פניות סגורות ({ownRequests.filter((r) => r.status === 'closed').length})
            </button>
          </div>
          {tab === 'open' && (
            <button className="btn-primary flex items-center gap-1.5" onClick={() => setShowNewRequest(true)}>
              <Plus size={15} /> פנייה חדשה לדיור
            </button>
          )}
        </div>

        {actionError && (
          <div className="mb-4 flex items-center justify-between rounded border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700">
            <span className="flex items-center gap-2"><AlertCircle size={14} /> {actionError}</span>
            <button onClick={() => setActionError(null)}><XCircle size={14} /></button>
          </div>
        )}

        {visible.length === 0 ? (
          <div className="panel px-4 py-10 text-center text-[13px] text-slate-500">
            {tab === 'open' ? 'אין פניות פתוחות. צרו פנייה חדשה כדי להתחיל.' : 'אין פניות סגורות עדיין.'}
          </div>
        ) : (
          <div className="space-y-3">
            {visible.map((request) => (
              <RequestCard
                key={request.id}
                request={request}
                offers={offersFor(request.id)}
                deal={dealFor(request.id)}
                tab={tab}
                expanded={expanded === request.id}
                onToggle={() => setExpanded(expanded === request.id ? null : request.id)}
                sortKey={sortKey}
                setSortKey={setSortKey}
                maxDistance={maxDistance}
                setMaxDistance={setMaxDistance}
                onAddExternal={() => setShowExternalOffer(request)}
                onDistribute={() => setShowDistribute(request)}
                onOccupy={() => setOccupyCandidate(request)}
                onCloseOffer={(o) => setClosingOffer(o)}
                onOpenDeal={(deal, offer) => setOpenDeal({ deal, offer, request })}
                busy={busyAction}
              />
            ))}
          </div>
        )}
      </main>

      {showNewRequest && (
        <NewRequestModal
          pin={pin}
          onClose={() => setShowNewRequest(false)}
          onCreated={async (created) => {
            setShowNewRequest(false);
            await onRefresh();
            setDistributeCandidate(created);
          }}
        />
      )}

      {distributeCandidate && (
        <DistributeModal
          pin={pin}
          request={distributeCandidate}
          onClose={() => setDistributeCandidate(null)}
          onDone={async () => {
            setDistributeCandidate(null);
            await onRefresh();
          }}
        />
      )}

      {showDistribute && (
        <DistributeModal
          pin={pin}
          request={showDistribute}
          onClose={() => setShowDistribute(null)}
          onDone={async () => {
            setShowDistribute(null);
            await onRefresh();
          }}
        />
      )}

      {showExternalOffer && (
        <ExternalOfferModal
          pin={pin}
          request={showExternalOffer}
          onClose={() => setShowExternalOffer(null)}
          onSaved={async () => {
            setShowExternalOffer(null);
            await onRefresh();
          }}
        />
      )}

      {closingOffer && (
        <CloseDealModal
          offer={closingOffer}
          pin={pin}
          onClose={() => setClosingOffer(null)}
          onConfirm={async (finalPrice, finalDate, notes) => {
            const deal = await closeDeal(pin, closingOffer.id, finalPrice, finalDate, notes);
            const request = ownRequests.find((r) => r.id === closingOffer.request_id);
            setClosingOffer(null);
            setTab('closed');
            await onRefresh();
            if (request) setOpenDeal({ deal, offer: closingOffer, request });
          }}
        />
      )}

      {occupyCandidate && (
        <Modal title="סימון כדירה מאוכלסת" onClose={() => setOccupyCandidate(null)} width="max-w-md">
          <p className="text-[14px] text-slate-700">
            האם לסמן את הפנייה עבור {occupyCandidate.city} כדירה מאוכלסת?
          </p>
          <p className="mt-2 text-[13px] leading-relaxed text-slate-500">
            הפנייה תעבור ל"פניות סגורות", קישור ההפצה למתווכים ינוטרל מיידית, וכל ההצעות והמסמכים יישמרו כארכיון לקריאה בלבד.
          </p>
          <div className="mt-4 flex gap-2">
            <button
              className="btn-primary"
              disabled={busyAction}
              onClick={() =>
                run(async () => {
                  await markOccupied(pin, occupyCandidate.id);
                  setOccupyCandidate(null);
                  setTab('closed');
                  await onRefresh();
                }, 'סימון הדירה כמאוכלסת נכשל, נסו שוב.')
              }
            >
              אישור
            </button>
            <button className="btn-secondary" onClick={() => setOccupyCandidate(null)}>ביטול</button>
          </div>
        </Modal>
      )}

      {openDeal && <DealView deal={openDeal.deal} offer={openDeal.offer} request={openDeal.request} pin={pin} onClose={() => setOpenDeal(null)} />}
    </div>
  );
}

// ============================================================
// Request accordion card
// ============================================================
interface RequestCardProps {
  request: HousingRequest;
  offers: Offer[];
  deal: DealDocument | undefined;
  tab: Tab;
  expanded: boolean;
  onToggle: () => void;
  sortKey: SortKey;
  setSortKey: (k: SortKey) => void;
  maxDistance: number;
  setMaxDistance: (v: number) => void;
  onAddExternal: () => void;
  onDistribute: () => void;
  onOccupy: () => void;
  onCloseOffer: (o: Offer) => void;
  onOpenDeal: (deal: DealDocument, offer: Offer) => void;
  busy: boolean;
}

function RequestCard(p: RequestCardProps) {
  const { request, offers, deal, tab, expanded } = p;
  const filtered = p.maxDistance > 0 ? offers.filter((o) => o.distance_km !== null && o.distance_km <= p.maxDistance) : offers;
  const sorted = [...filtered];
  if (p.sortKey === 'price') sorted.sort((a, b) => offerPerBed(a, request.beds_needed) - offerPerBed(b, request.beds_needed));
  if (p.sortKey === 'distance') sorted.sort((a, b) => (a.distance_km ?? 9999) - (b.distance_km ?? 9999));
  if (p.sortKey === 'freshness') sorted.sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());

  return (
    <div className="panel">
      <button
        onClick={p.onToggle}
        className="flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 text-right hover:bg-slate-50/70"
        aria-expanded={expanded}
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <div>
            <div className="text-[11px] text-slate-500">עיר / אזור</div>
            <div className="text-[14px] font-semibold text-accent">{request.city}</div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">חדרים / מיטות</div>
            <div className="text-[14px] font-medium">{request.rooms_needed} / {request.beds_needed}</div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">כניסה</div>
            <div className="text-[14px] font-medium">{formatDateHeb(request.move_in_date)}</div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">תקציב ({budgetLabel(request.budget_mode)})</div>
            <div className="text-[14px] font-medium">{formatILS(request.budget_amount)}</div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">הצעות</div>
            <div className="text-[14px] font-medium">{offers.length}</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {request.is_occupied ? (
            <span className="badge border border-slate-300 bg-slate-200 text-slate-700">הדירה מאוכלסת</span>
          ) : request.is_distributed ? (
            <span className="badge border border-emerald-200 bg-emerald-50 text-emerald-800">מופץ למתווכים</span>
          ) : (
            <span className="badge border border-surface-border bg-slate-100 text-slate-600">פרטי</span>
          )}
          <ChevronDown size={16} className={`text-slate-400 transition-transform ${expanded ? 'rotate-180' : ''}`} />
        </div>
      </button>

      {expanded && (
        <div className="border-t border-surface-border">
          {tab === 'open' && (
            <div className="flex flex-wrap items-center gap-2 border-b border-surface-border bg-slate-50 px-4 py-2.5">
              <button className="btn-secondary flex items-center gap-1.5" onClick={p.onAddExternal} disabled={p.busy}>
                <Plus size={13} /> הוסף הצעה חיצונית
              </button>
              {!request.is_distributed && (
                <button className="btn-secondary flex items-center gap-1.5" onClick={p.onDistribute} disabled={p.busy}>
                  <Upload size={13} /> הפצה למתווכים
                </button>
              )}
              <button className="btn-secondary flex items-center gap-1.5" onClick={p.onOccupy} disabled={p.busy}>
                <Lock size={13} /> הדירה מאוכלסת
              </button>
            </div>
          )}

          {sorted.length === 0 ? (
            <div className="px-4 py-6 text-center text-[13px] text-slate-500">
              {offers.length === 0 ? 'אין עדיין הצעות לפנייה זו.' : 'אין הצעות בטווח המרחק שנבחר.'}
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-3">
                <h3 className="text-[13px] font-semibold text-slate-700">השוואת הצעות</h3>
                <div className="flex flex-wrap items-center gap-2 text-[12px] text-slate-500">
                  <DistanceFilter maxDistance={p.maxDistance} setMaxDistance={p.setMaxDistance} />
                  <SortControl sortKey={p.sortKey} setSortKey={p.setSortKey} />
                </div>
              </div>

              {/* Mobile: stacked offer cards */}
              <div className="space-y-2 px-4 py-3 md:hidden">
                {sorted.map((offer) => (
                  <OfferCardMobile
                    key={offer.id}
                    offer={offer}
                    bedsNeeded={request.beds_needed}
                    onCloseOffer={() => p.onCloseOffer(offer)}
                  />
                ))}
              </div>

              {/* Desktop: comparison table */}
              <div className="hidden overflow-x-auto px-4 pb-1 pt-2 md:block">
                <table className="table-ops min-w-[760px]">
                  <thead>
                    <tr>
                      <th>מקור</th>
                      <th>כתובת / אזור</th>
                      <th>מחיר למיטה</th>
                      <th>סה״כ ({request.beds_needed} מיטות)</th>
                      <th>חדרים / מיטות</th>
                      <th>מרחק</th>
                      <th>עדכניות</th>
                      <th>פעולה</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sorted.map((offer) => (
                      <tr key={offer.id} className={offer.is_selected ? 'bg-emerald-50/50' : ''}>
                        <td><SourceBadge source={offer.source} /></td>
                        <td className="font-medium">{offer.address_or_area}</td>
                        <td>{formatILS(offerPerBed(offer, request.beds_needed))}</td>
                        <td>{formatILS(offerTotal(offer, request.beds_needed))}</td>
                        <td>{offer.rooms} / {offer.beds}</td>
                        <td>{distanceLabel(offer.distance_km)}</td>
                        <td><FreshnessBadge stale={isStale(offer.updated_at)} label={freshnessLabel(offer.updated_at)} /></td>
                        <td>
                          <div className="flex items-center gap-1.5">
                            {offer.is_selected || request.status === 'closed' ? (
                              <span className="badge border border-emerald-200 bg-emerald-50 text-emerald-800">נבחר</span>
                            ) : (
                              <button className="btn-primary px-2 py-1 text-[12px]" onClick={() => p.onCloseOffer(offer)}>
                                סגור עסקה
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <MobileNotes offers={filtered} />
            </>
          )}

          {tab === 'closed' && deal && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-surface-border bg-slate-50 px-4 py-2.5 text-[13px]">
              <span className="text-slate-600">
                {request.is_occupied ? 'נסגרה כדירה מאוכלסת' : 'עסקה נסגרה'} · {formatDateHeb(deal.closed_at)} · {formatILS(deal.final_price)}
                {deal.file_urls.length > 0 && ` · ${deal.file_urls.length} קבצים בכספת`}
              </span>
              {(() => {
                const offer = offers.find((o) => o.id === deal.offer_id);
                return offer ? (
                  <button className="btn-secondary flex items-center gap-1.5" onClick={() => p.onOpenDeal(deal, offer)}>
                    פתיחת תיק עסקה <ChevronLeft size={13} />
                  </button>
                ) : null;
              })()}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function SourceBadge({ source }: { source: Offer['source'] }) {
  if (source === 'internal') return <span className="badge border border-accent-pale bg-accent-pale text-accent">פנימי</span>;
  if (source === 'external') return <span className="badge border border-amber-200 bg-amber-50 text-amber-800">חיצוני</span>;
  return <span className="badge border border-sky-200 bg-sky-50 text-sky-800">מתווך</span>;
}

function SortControl({ sortKey, setSortKey }: { sortKey: SortKey; setSortKey: (k: SortKey) => void }) {
  return (
    <div className="flex items-center gap-1">
      <span>מיון:</span>
      {([['price', 'מחיר'], ['distance', 'מרחק'], ['freshness', 'עדכניות']] as const).map(([key, label]) => (
        <button
          key={key}
          onClick={() => setSortKey(key)}
          className={`rounded px-2 py-0.5 ${sortKey === key ? 'bg-accent-pale font-medium text-accent' : 'hover:bg-slate-100'}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function DistanceFilter({ maxDistance, setMaxDistance }: { maxDistance: number; setMaxDistance: (v: number) => void }) {
  return (
    <div className="flex items-center gap-2">
      <label className="whitespace-nowrap text-[12px] text-slate-500">סנן לפי מרחק מקסימלי:</label>
      <input
        type="range"
        min={0}
        max={20}
        step={1}
        value={maxDistance}
        onChange={(e) => setMaxDistance(Number(e.target.value))}
        className="w-24 accent-[#1E3A5F]"
        aria-label="סנן לפי מרחק מקסימלי"
      />
      <span className="w-14 text-[12px] font-medium text-slate-700">
        {maxDistance === 0 ? 'הכל' : `עד ${maxDistance} ק״מ`}
      </span>
    </div>
  );
}

function OfferCardMobile({ offer, bedsNeeded, onCloseOffer }: { offer: Offer; bedsNeeded: number; onCloseOffer: () => void }) {
  return (
    <div className={`rounded border border-surface-border bg-white p-3 ${offer.is_selected ? 'border-emerald-300 bg-emerald-50/40' : ''}`}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <SourceBadge source={offer.source} />
        <FreshnessBadge stale={isStale(offer.updated_at)} label={freshnessLabel(offer.updated_at)} />
      </div>
      <div className="mb-2 text-[14px] font-semibold text-accent">{offer.address_or_area}</div>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-[12px]">
        <div>
          <dt className="text-slate-500">מחיר למיטה</dt>
          <dd className="font-medium">{formatILS(offerPerBed(offer, bedsNeeded))}</dd>
        </div>
        <div>
          <dt className="text-slate-500">סה״כ ({bedsNeeded} מיטות)</dt>
          <dd className="font-medium">{formatILS(offerTotal(offer, bedsNeeded))}</dd>
        </div>
        <div>
          <dt className="text-slate-500">חדרים / מיטות</dt>
          <dd className="font-medium">{offer.rooms} / {offer.beds}</dd>
        </div>
        <div>
          <dt className="text-slate-500">מרחק</dt>
          <dd className="font-medium">{distanceLabel(offer.distance_km)}</dd>
        </div>
      </dl>
      {offer.terms_notes?.trim() && (
        <p className="mt-2 border-t border-surface-border pt-2 text-[12px] leading-relaxed text-slate-600">{offer.terms_notes}</p>
      )}
      <div className="mt-2.5">
        {offer.is_selected ? (
          <span className="badge border border-emerald-200 bg-emerald-50 text-emerald-800">נבחר</span>
        ) : (
          <button className="btn-primary w-full py-1.5 text-[12px]" onClick={onCloseOffer}>סגור עסקה</button>
        )}
      </div>
    </div>
  );
}

// Collapsible notes section shared by mobile cards and desktop table
function MobileNotes({ offers }: { offers: Offer[] }) {
  const [openId, setOpenId] = useState<string | null>(null);
  return (
    <div className="hidden md:block">
      {offers.map((offer) =>
        openId === offer.id ? null : null
      )}
      <details className="mx-4 mb-4">
        <summary className="cursor-pointer text-[12px] text-slate-500 hover:text-accent">הצגת הערות תנאים לכל ההצעות</summary>
        <div className="mt-2 space-y-1.5">
          {offers.map((offer) => (
            <div key={offer.id} className="rounded border border-surface-border bg-slate-50 px-3 py-2 text-[12px]">
              <span className="font-medium text-accent">{offer.address_or_area}: </span>
              <span className="text-slate-700">{offer.terms_notes?.trim() ? offer.terms_notes : 'אין הערות נוספות.'}</span>
            </div>
          ))}
        </div>
      </details>
    </div>
  );
}

// ============================================================
// Modals
// ============================================================
function NewRequestModal({
  pin, onClose, onCreated,
}: {
  pin: string;
  onClose: () => void;
  onCreated: (r: HousingRequest) => Promise<void>;
}) {
  const [city, setCity] = useState('');
  const [beds, setBeds] = useState(6);
  const [rooms, setRooms] = useState(3);
  const [date, setDate] = useState('');
  const [mode, setMode] = useState<'per_bed' | 'total'>('per_bed');
  const [amount, setAmount] = useState(1500);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const total = mode === 'per_bed' ? amount * beds : amount;
  const perBed = mode === 'total' && beds > 0 ? amount / beds : amount;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!city.trim() || !date || beds < 1 || rooms < 1 || amount <= 0) {
      setError('נא למלא את כל השדות בערכים תקינים.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const created = await createRequest(pin, {
        city: city.trim(), beds_needed: beds, rooms_needed: rooms,
        move_in_date: date, budget_mode: mode, budget_amount: amount,
      });
      await onCreated(created);
    } catch (err) {
      console.error(err);
      setError('שמירת הפנייה נכשלה, נסו שוב.');
      setBusy(false);
    }
  };

  return (
    <Modal title="פנייה חדשה לדיור" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="field-label">עיר / אזור או קרבה לאתר</label>
            <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="לדוגמה: פתח תקווה" className="w-full" />
          </div>
          <div>
            <label className="field-label">תאריך כניסה</label>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full" />
          </div>
          <div>
            <label className="field-label">מספר מיטות נדרש</label>
            <input type="number" min={1} value={beds} onChange={(e) => setBeds(Number(e.target.value))} className="w-full" />
          </div>
          <div>
            <label className="field-label">מספר חדרים נדרש</label>
            <input type="number" min={1} value={rooms} onChange={(e) => setRooms(Number(e.target.value))} className="w-full" />
          </div>
          <div>
            <label className="field-label">אופן תמחור</label>
            <div className="flex overflow-hidden rounded border border-surface-border">
              <button type="button" className={`flex-1 px-3 py-2 text-[13px] ${mode === 'per_bed' ? 'bg-accent text-white' : 'bg-white text-slate-600'}`} onClick={() => setMode('per_bed')}>
                מחיר למיטה
              </button>
              <button type="button" className={`flex-1 px-3 py-2 text-[13px] ${mode === 'total' ? 'bg-accent text-white' : 'bg-white text-slate-600'}`} onClick={() => setMode('total')}>
                מחיר לדירה
              </button>
            </div>
          </div>
          <div>
            <label className="field-label">{mode === 'per_bed' ? 'תקציב למיטה (₪)' : 'תקציב לכל הדירה (₪)'}</label>
            <input type="number" min={1} value={amount} onChange={(e) => setAmount(Number(e.target.value))} className="w-full" />
          </div>
        </div>
        <div className="rounded border border-surface-border bg-slate-50 px-3 py-2 text-[13px]">
          <span className="text-slate-500">סה״כ חישוב: </span>
          <span className="font-semibold text-accent">{formatILS(total)}</span>
          <span className="text-slate-500"> ({formatILS(perBed)} למיטה)</span>
        </div>
        {error && <p className="text-[13px] text-red-700">{error}</p>}
        <button type="submit" className="btn-primary w-full" disabled={busy}>{busy ? 'שומר…' : 'שמירת פנייה (פרטי)'}</button>
      </form>
    </Modal>
  );
}

function buildDistributeMessage(request: HousingRequest, token: string): string {
  const baseUrl = window.location.origin + window.location.pathname;
  const link = `${baseUrl}#/broker-offer/${token}`;
  return [
    `דרוש דיור לעובדים — ${request.city}`,
    `מיטות: ${request.beds_needed} | חדרים: ${request.rooms_needed}`,
    `כניסה: ${formatDateHeb(request.move_in_date)}`,
    `תקציב: ${formatILS(request.budget_amount)} (${budgetLabel(request.budget_mode)})`,
    '',
    'להגשת הצעה בקישור:',
    link,
  ].join('\n');
}

function DistributeModal({
  pin, request, onClose, onDone,
}: {
  pin: string;
  request: HousingRequest;
  onClose: () => void;
  onDone: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const message = token ? buildDistributeMessage(request, token) : '';

  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      const t = await distributeRequest(pin, request.id);
      setToken(t);
      await onDone();
    } catch (err) {
      console.error(err);
      setError('ההפצה נכשלה, נסו שוב.');
      setBusy(false);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('העתקה נכשלה. סמנו את הטקסט ידנית.');
    }
  };

  const whatsapp = () => {
    window.open('https://wa.me/?text=' + encodeURIComponent(message), '_blank', 'noopener');
  };

  return (
    <Modal title="הפצה למתווכים" onClose={onClose} width="max-w-lg">
      {!token ? (
        <>
          <p className="text-[14px] leading-relaxed text-slate-700">האם להפיץ למתווכים עכשיו?</p>
          <p className="mt-2 text-[13px] leading-relaxed text-slate-500">
            ייווצר קישור הגשה ייחודי וחד־פעמי עבור הפנייה זו. שם התאגיד ופרטי ההתקשרות שלכם <strong>אינם מועברים</strong> למתווכים ויישארים חסויים.
          </p>
          {error && <p className="mt-3 text-[13px] text-red-700">{error}</p>}
          <div className="mt-4 flex gap-2">
            <button className="btn-primary" onClick={confirm} disabled={busy}>{busy ? 'מפיץ…' : 'אישור והפצה'}</button>
            <button className="btn-secondary" onClick={onClose} disabled={busy}>ביטול</button>
          </div>
        </>
      ) : (
        <>
          <p className="text-[13px] leading-relaxed text-slate-600">
            הפנייה הופצה. הודעה מוכנה לשיתוף בוואטסאפ — היא מכילה פרטים אנונימיים בלבד:
          </p>
          <pre className="mt-3 whitespace-pre-wrap rounded border border-surface-border bg-slate-50 p-3 text-[13px] leading-relaxed text-slate-800" dir="rtl">
{message}
          </pre>
          {error && <p className="mt-2 text-[13px] text-red-700">{error}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            <button className="btn-primary flex items-center gap-1.5" onClick={whatsapp}>
              <MessageCircle size={14} /> פתח בוואטסאפ
            </button>
            <button className="btn-secondary flex items-center gap-1.5" onClick={copy}>
              {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'הועתק' : 'העתקת ההודעה'}
            </button>
            <button className="btn-secondary" onClick={onClose}>סגירה</button>
          </div>
        </>
      )}
    </Modal>
  );
}

function ExternalOfferModal({
  pin, request, onClose, onSaved,
}: {
  pin: string;
  request: HousingRequest;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [address, setAddress] = useState('');
  const [workAddress, setWorkAddress] = useState(request.city);
  const [price, setPrice] = useState(1400);
  const [mode, setMode] = useState<'per_bed' | 'total'>('per_bed');
  const [rooms, setRooms] = useState(3);
  const [beds, setBeds] = useState(request.beds_needed);
  const [distanceKm, setDistanceKm] = useState(0); // 0 = not entered
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const bothEntered = address.trim() !== '' && workAddress.trim() !== '';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!address.trim() || price <= 0 || rooms < 1 || beds < 1) {
      setError('נא למלא את כל השדות בערכים תקינים.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await addExternalOffer(pin, {
        request_id: request.id, address_or_area: address.trim(), price,
        budget_mode: mode, rooms, beds,
        distance_km: distanceKm > 0 ? distanceKm : null,
        terms_notes: notes.trim(),
      });
      await onSaved();
    } catch (err) {
      console.error(err);
      setError('שמירת ההצעה נכשלה, נסו שוב.');
      setBusy(false);
    }
  };

  return (
    <Modal title="הוספת הצעה חיצונית" onClose={onClose} width="max-w-lg">
      <form onSubmit={submit} className="space-y-3">
        <div>
          <label className="field-label">כתובת / עיר של הנכס</label>
          <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="לדוגמה: רח׳ הרצל 12, לוד" className="w-full" />
        </div>
        <div className="rounded border border-surface-border bg-slate-50 p-3">
          <div className="mb-2 text-[12px] font-medium text-slate-600">מרחק וקרבה לאתר העבודה</div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div>
              <label className="field-label">כתובת מקום העבודה</label>
              <input value={workAddress} onChange={(e) => setWorkAddress(e.target.value)} className="w-full" />
            </div>
            <div className="flex items-end">
              <p className="text-[12px] text-slate-500">כתובת הנכס שהוזנה למעלה משמשת להערכת המרחק.</p>
            </div>
          </div>
          <div className="mt-2.5">
            {bothEntered ? (
              <div>
                <div className="mb-1.5 flex items-center justify-between text-[12px]">
                  <span className="text-slate-600">הערכת מרחק (ידני — לא חישוב מפות):</span>
                  <span className="font-medium text-slate-800">{distanceKm > 0 ? `${distanceKm} ק״מ` : 'לא הוזן'}</span>
                </div>
                <input
                  type="range" min={0} max={50} step={1} value={distanceKm}
                  onChange={(e) => setDistanceKm(Number(e.target.value))}
                  className="w-full accent-[#1E3A5F]"
                  aria-label="הערכת מרחק בקילומטרים"
                />
                <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                  המרחק מוזן ידנית לפי היכרות עם האזור — המערכת אינה ממציאה נתון שלא הוזן.
                </p>
              </div>
            ) : (
              <p className="text-[12px] text-slate-500">הזינו את שתי הכתובות כדי להגדיר את המרחק.</p>
            )}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="field-label">מחיר</label>
            <input type="number" min={1} value={price} onChange={(e) => setPrice(Number(e.target.value))} className="w-full" />
          </div>
          <div>
            <label className="field-label">אופן תמחור</label>
            <div className="flex overflow-hidden rounded border border-surface-border">
              <button type="button" className={`flex-1 px-2 py-2 text-[12px] ${mode === 'per_bed' ? 'bg-accent text-white' : 'bg-white text-slate-600'}`} onClick={() => setMode('per_bed')}>למיטה</button>
              <button type="button" className={`flex-1 px-2 py-2 text-[12px] ${mode === 'total' ? 'bg-accent text-white' : 'bg-white text-slate-600'}`} onClick={() => setMode('total')}>לדירה</button>
            </div>
          </div>
          <div>
            <label className="field-label">חדרים</label>
            <input type="number" min={1} value={rooms} onChange={(e) => setRooms(Number(e.target.value))} className="w-full" />
          </div>
          <div>
            <label className="field-label">מיטות</label>
            <input type="number" min={1} value={beds} onChange={(e) => setBeds(Number(e.target.value))} className="w-full" />
          </div>
        </div>
        <div>
          <label className="field-label">הערות חופשיות (שם מתווך / תנאי כניסה)</label>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} className="w-full" placeholder="לדוגמה: מתווך דוד לוי, כניסה מיידית, ערבות חודשיים" />
        </div>
        {error && <p className="text-[13px] text-red-700">{error}</p>}
        <button type="submit" className="btn-primary w-full" disabled={busy}>{busy ? 'שומר…' : 'שמירת הצעה'}</button>
      </form>
    </Modal>
  );
}

function CloseDealModal({
  offer, pin, onClose, onConfirm,
}: {
  offer: Offer;
  pin: string;
  onClose: () => void;
  onConfirm: (finalPrice: number, finalDate: string, notes: string) => Promise<void>;
}) {
  const [price, setPrice] = useState(offer.price);
  const [date, setDate] = useState('');
  const [notes, setNotes] = useState(offer.terms_notes ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!date || price <= 0) {
      setError('נא למלא מחיר ותאריך כניסה.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onConfirm(price, date, notes.trim());
    } catch (err) {
      console.error(err);
      setError('סגירת העסקה נכשלה, נסו שוב.');
      setBusy(false);
    }
  };

  return (
    <Modal title="סגירת עסקה — נעילת תנאים" onClose={onClose} width="max-w-md">
      <form onSubmit={submit} className="space-y-3">
        <div className="rounded border border-surface-border bg-slate-50 px-3 py-2 text-[13px] text-slate-600">
          נכס: <strong className="text-accent">{offer.address_or_area}</strong>
        </div>
        <div>
          <label className="field-label">מחיר סופי מוסכם (₪)</label>
          <input type="number" min={1} value={price} onChange={(e) => setPrice(Number(e.target.value))} className="w-full" />
        </div>
        <div>
          <label className="field-label">תאריך כניסה מוסכם</label>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full" />
        </div>
        <div>
          <label className="field-label">הערות לתיעוד</label>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} className="w-full" />
        </div>
        {error && <p className="text-[13px] text-red-700">{error}</p>}
        <button type="submit" className="btn-primary w-full" disabled={busy}>{busy ? 'סוגר…' : 'אישור ונעילת עסקה'}</button>
      </form>
    </Modal>
  );
}
