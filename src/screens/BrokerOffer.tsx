import { useEffect, useRef, useState } from 'react';
import { getBrokerRequest, submitBrokerOffer, type BrokerRequestInfo } from '../lib/api';
import { budgetLabel, formatILS, formatDateHeb, budgetPerBed } from '../lib/utils';
import { CheckCircle2, Building2, Loader2, ShieldAlert } from 'lucide-react';

const COOLDOWN_MS = 30_000;

export default function BrokerOffer({ token }: { token: string }) {
  const [info, setInfo] = useState<BrokerRequestInfo | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'unavailable' | 'sent'>('loading');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(false);
  const honeypot = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let alive = true;
    getBrokerRequest(token)
      .then((res) => {
        if (!alive) return;
        if (res) {
          setInfo(res);
          setState('ready');
        } else {
          setState('unavailable');
        }
      })
      .catch(() => alive && setState('unavailable'));
    return () => {
      alive = false;
    };
  }, [token]);

  if (state === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface-bg" dir="rtl">
        <Loader2 className="animate-spin text-accent" size={24} />
      </div>
    );
  }

  if (state === 'unavailable' || !info) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface-bg p-4" dir="rtl">
        <div className="panel max-w-md p-6 text-center">
          <ShieldAlert className="mx-auto mb-3 text-slate-400" size={28} />
          <h1 className="text-[15px] font-semibold text-accent">הפנייה נסגרה או שהקישור אינו פעיל</h1>
          <p className="mt-2 text-[13px] text-slate-500">הקישור שקיבלתם אינו זמין יותר להגשת הצעות. פנו לגורם ששיתף אתכם את הקישור.</p>
        </div>
      </div>
    );
  }

  if (state === 'sent') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface-bg p-4" dir="rtl">
        <div className="panel max-w-md p-6 text-center">
          <CheckCircle2 className="mx-auto mb-3 text-emerald-600" size={28} />
          <h1 className="text-[15px] font-semibold text-accent">ההצעה נשלחה בהצלחה</h1>
          <p className="mt-2 text-[13px] text-slate-500">
            ההצעה תיבחן מול הפנייה ותועבר לתאגיד לאחר אישור. אין צורך לשלוח אותה שוב.
          </p>
        </div>
      </div>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cooldown || submitting) return;
    const form = e.currentTarget;
    const data = new FormData(form);
    const address = String(data.get('address') ?? '').trim();
    const price = Number(data.get('price') ?? 0);
    const mode = String(data.get('mode') ?? 'per_bed') as 'per_bed' | 'total';
    const rooms = Number(data.get('rooms') ?? 0);
    const beds = Number(data.get('beds') ?? 0);
    const notes = String(data.get('notes') ?? '').trim();
    const brokerName = String(data.get('broker_name') ?? '').trim();
    const brokerPhone = String(data.get('broker_phone') ?? '').trim();

    if (!address || price <= 0 || rooms < 1 || beds < 1 || !brokerName || !brokerPhone) {
      setError('נא למלא את כל השדות בערכים תקינים.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const ok = await submitBrokerOffer(token, {
        address, price, budget_mode: mode, rooms, beds, notes,
        broker_name: brokerName, broker_phone: brokerPhone,
        honeypot: String(data.get('company_website') ?? ''),
      });
      if (ok) {
        setState('sent');
      } else {
        setError('הגשת ההצעה נכשלה. ייתכן שהקישור כבר לא פעיל.');
        setSubmitting(false);
      }
    } catch (err) {
      console.error(err);
      setError('שגיאת תקשורת. נסו שוב בעוד רגע.');
      setSubmitting(false);
      setCooldown(true);
      setTimeout(() => setCooldown(false), COOLDOWN_MS);
    }
  };

  return (
    <div className="min-h-screen bg-surface-bg" dir="rtl">
      <header className="border-b border-surface-border bg-white">
        <div className="mx-auto max-w-2xl px-4 py-3 flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded bg-accent text-white">
            <Building2 size={16} />
          </div>
          <h1 className="text-[15px] font-semibold text-accent">הגשת הצעה — דיור מהיר לעובדים</h1>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-5">
        <div className="panel mb-4 p-4">
          <h2 className="mb-3 text-[13px] font-semibold text-slate-700">פרטי הפנייה (ללא פרטי מזהים)</h2>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-[13px] sm:grid-cols-3">
            <div>
              <dt className="text-[11px] text-slate-500">עיר / אזור</dt>
              <dd className="font-medium text-accent">{info.city}</dd>
            </div>
            <div>
              <dt className="text-[11px] text-slate-500">מיטות נדרשות</dt>
              <dd className="font-medium">{info.beds_needed}</dd>
            </div>
            <div>
              <dt className="text-[11px] text-slate-500">חדרים נדרשים</dt>
              <dd className="font-medium">{info.rooms_needed}</dd>
            </div>
            <div>
              <dt className="text-[11px] text-slate-500">כניסה</dt>
              <dd className="font-medium">{formatDateHeb(info.move_in_date)}</dd>
            </div>
            <div>
              <dt className="text-[11px] text-slate-500">תקציב</dt>
              <dd className="font-medium">
                {formatILS(info.budget_amount)} ({budgetLabel(info.budget_mode)})
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-slate-500">מקבילה למיטה</dt>
              <dd className="font-medium">{formatILS(budgetPerBed(info.budget_amount, info.budget_mode, info.beds_needed))}</dd>
            </div>
          </dl>
        </div>

        <form onSubmit={submit} className="panel p-4">
          <h2 className="mb-3 text-[13px] font-semibold text-slate-700">פרטי הנכס</h2>
          <div className="space-y-3">
            <div>
              <label className="field-label" htmlFor="address">כתובת / אזור</label>
              <input id="address" name="address" className="w-full" placeholder="לדוגמה: רח׳ הרצל 12, לוד" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="field-label" htmlFor="price">מחיר</label>
                <input id="price" name="price" type="number" min={1} defaultValue={1400} className="w-full" />
              </div>
              <div>
                <label className="field-label" htmlFor="mode">אופן תמחור</label>
                <select id="mode" name="mode" className="w-full">
                  <option value="per_bed">מחיר למיטה</option>
                  <option value="total">מחיר לכל הדירה</option>
                </select>
              </div>
              <div>
                <label className="field-label" htmlFor="rooms">חדרים</label>
                <input id="rooms" name="rooms" type="number" min={1} defaultValue={3} className="w-full" />
              </div>
              <div>
                <label className="field-label" htmlFor="beds">מיטות</label>
                <input id="beds" name="beds" type="number" min={1} defaultValue={info.beds_needed} className="w-full" />
              </div>
            </div>
            <div>
              <label className="field-label" htmlFor="notes">הערות (תנאי כניסה וכו׳)</label>
              <textarea id="notes" name="notes" rows={2} className="w-full" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="field-label" htmlFor="broker_name">שם המתווך</label>
                <input id="broker_name" name="broker_name" className="w-full" placeholder="שם מלא" />
              </div>
              <div>
                <label className="field-label" htmlFor="broker_phone">טלפון</label>
                <input id="broker_phone" name="broker_phone" inputMode="tel" className="w-full" placeholder="050-0000000" />
              </div>
            </div>
            <p className="text-[12px] leading-relaxed text-slate-500">
              שמכם ומספר הטלפון שלכם יימסרו לבדיקה פנימית בלבד ולא יוצגו לתאגידים אחרים.
            </p>
            <div className="absolute -left-[9999px]" aria-hidden="true">
              <label htmlFor="company_website">company_website</label>
              <input id="company_website" name="company_website" tabIndex={-1} autoComplete="off" />
            </div>
          </div>
          {error && <p className="mt-3 text-[13px] text-red-700">{error}</p>}
          <button type="submit" className="btn-primary mt-4 w-full flex items-center justify-center gap-2" disabled={submitting || cooldown}>
            {submitting ? <Loader2 size={14} className="animate-spin" /> : null}
            {submitting ? 'שולח…' : cooldown ? 'נסו שוב בעוד רגע' : 'שליחת הצעה'}
          </button>
        </form>

        {honeypot.current && null}
      </main>
    </div>
  );
}
