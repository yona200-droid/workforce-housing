import { useEffect, useState } from 'react';
import Modal from './Modal';
import FileVault from './FileVault';
import type { DealDocument, HousingRequest, Offer } from '../lib/types';
import { formatDateTimeHeb, formatDateHeb, formatILS, sourceLabel } from '../lib/utils';
import { supabase } from '../lib/supabase';
import { Save, CheckCircle2 } from 'lucide-react';

interface Props {
  deal: DealDocument;
  offer: Offer;
  request: HousingRequest;
  onClose: () => void;
}

export default function DealView({ deal, offer, request, onClose }: Props) {
  const [files, setFiles] = useState<string[]>(deal.file_urls ?? []);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setFiles(deal.file_urls ?? []);
    setSaved(false);
  }, [deal.id, deal.file_urls]);

  const saveFiles = async () => {
    setSaving(true);
    const { error } = await supabase.from('deals_documents').update({ file_urls: files }).eq('id', deal.id);
    setSaving(false);
    if (!error) setSaved(true);
  };

  return (
    <Modal title="סיכום עסקה — כספת דיגיטלית" onClose={onClose} width="max-w-2xl">
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-x-4 gap-y-2 rounded border border-surface-border bg-slate-50 p-4 text-[13px] sm:grid-cols-3">
          <div>
            <div className="text-[11px] text-slate-500">עיר / אזור</div>
            <div className="font-medium">{request.city}</div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">נכס נבחר</div>
            <div className="font-medium">{offer.address_or_area}</div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">מקור ההצעה</div>
            <div className="font-medium">{sourceLabel(offer.source)}</div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">מחיר סופי</div>
            <div className="font-medium">{formatILS(deal.final_price)} ({deal.offer_id ? '' : ''}{offer.budget_mode === 'per_bed' ? 'למיטה' : 'לדירה'})</div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">תאריך כניסה</div>
            <div className="font-medium">{formatDateHeb(deal.final_move_in_date)}</div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">נסגר בתאריך</div>
            <div className="font-medium">{formatDateTimeHeb(deal.closed_at)}</div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">חדרים / מיטות</div>
            <div className="font-medium">{offer.rooms} / {offer.beds}</div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">מרחק מהאתר</div>
            <div className="font-medium">{offer.distance_km} ק״מ</div>
          </div>
          {deal.notes && (
            <div className="col-span-2 sm:col-span-3">
              <div className="text-[11px] text-slate-500">הערות</div>
              <div>{deal.notes}</div>
            </div>
          )}
        </div>

        <div>
          <h3 className="mb-2 text-[13px] font-semibold text-slate-700">כספת דיגיטלית — חוזים חתומים, תמונות צ׳ק וערבויות</h3>
          <FileVault files={files} onChange={(f) => { setFiles(f); setSaved(false); }} />
          <div className="mt-3 flex items-center gap-3">
            <button onClick={saveFiles} className="btn-primary flex items-center gap-2" disabled={saving}>
              <Save size={14} />
              {saving ? 'שומר…' : 'שמירת קבצים'}
            </button>
            {saved && (
              <span className="flex items-center gap-1 text-[13px] text-emerald-700">
                <CheckCircle2 size={14} /> נשמר
              </span>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}

