import { useState } from 'react';
import { KeyRound, Building2 } from 'lucide-react';

interface Props {
  onCorpLogin: (pin: string) => Promise<void>;
  onAdminLogin: (pin: string) => Promise<void>;
  loading: boolean;
  error: string | null;
}

export default function Login({ onCorpLogin, onAdminLogin, loading, error }: Props) {
  const [pin, setPin] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = pin.trim();
    if (!code) return;
    if (code === '9999') {
      await onAdminLogin(code);
    } else {
      await onCorpLogin(code);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface-bg p-4" dir="rtl">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded bg-accent text-white">
            <Building2 size={22} />
          </div>
          <h1 className="text-[18px] font-semibold text-accent">דיור מהיר לעובדים</h1>
          <p className="mt-1 text-[13px] text-slate-500">מערכת ניהול מגורים לתאגידים — כניסה בקוד גישה</p>
        </div>
        <form onSubmit={submit} className="panel p-5">
          <label className="field-label" htmlFor="pin">קוד גישה</label>
          <input
            id="pin"
            type="password"
            inputMode="numeric"
            autoFocus
            placeholder="••••"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            className="w-full text-center text-lg tracking-[0.4em]"
          />
          {error && <p className="mt-2 text-[13px] text-red-700">{error}</p>}
          <button type="submit" className="btn-primary mt-4 flex w-full items-center justify-center gap-2" disabled={loading}>
            <KeyRound size={15} />
            {loading ? 'טוען…' : 'כניסה למערכת'}
          </button>
          <div className="mt-4 border-t border-surface-border pt-3 text-[12px] leading-relaxed text-slate-500">
            לניסיון: תאגיד א׳ — 1234 · תאגיד ב׳ — 2345 · מנהל מערכת — 9999
          </div>
        </form>
      </div>
    </div>
  );
}
