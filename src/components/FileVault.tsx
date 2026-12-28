import { useRef, useState } from 'react';
import { Upload, FileText, Trash2, Loader2 } from 'lucide-react';

interface Props {
  files: string[];
  onChange: (files: string[]) => void;
}

// כספת דיגיטלית — uploads files as data URLs stored in the deal's file_urls array.
// Keeps the 4-table schema intact; contracts/photos live inline in the row.
export default function FileVault({ files, onChange }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleUpload = (list: FileList | null) => {
    if (!list || list.length === 0) return;
    setBusy(true);
    setError(null);
    const readers = Array.from(list).map(
      (file) =>
        new Promise<string>((resolve, reject) => {
          const r = new FileReader();
          r.onload = () => resolve(r.result as string);
          r.onerror = () => reject(new Error('קריאת הקובץ נכשלה'));
          r.readAsDataURL(file);
        })
    );
    Promise.all(readers)
      .then((urls) => onChange([...files, ...urls]))
      .catch(() => setError('העלאת הקבצים נכשלה, נסו שוב'))
      .finally(() => setBusy(false));
  };

  return (
    <div>
      <div
        className="flex flex-col items-center justify-center gap-2 border border-dashed border-surface-border rounded px-4 py-6 text-center cursor-pointer hover:border-accent-light hover:bg-accent-pale/30 transition-colors"
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          handleUpload(e.dataTransfer.files);
        }}
      >
        {busy ? <Loader2 size={20} className="animate-spin text-accent" /> : <Upload size={20} className="text-slate-400" />}
        <span className="text-[13px] text-slate-600">גררו קבצים לכאן או לחצו להעלאה (חוזים, תמונות צ׳ק, ערבויות)</span>
        <input
          ref={inputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => {
            handleUpload(e.target.files);
            e.target.value = '';
          }}
        />
      </div>
      {error && <p className="mt-2 text-[12px] text-red-700">{error}</p>}
      {files.length > 0 && (
        <ul className="mt-3 divide-y divide-surface-border border border-surface-border rounded">
          {files.map((url, i) => {
            const name = decodeDataUrlName(url, i);
            return (
              <li key={i} className="flex items-center justify-between gap-2 px-3 py-2">
                <a
                  href={url}
                  download={name}
                  className="flex min-w-0 items-center gap-2 text-[13px] text-accent hover:underline"
                >
                  <FileText size={14} className="shrink-0" />
                  <span className="truncate">{name}</span>
                </a>
                <button
                  onClick={() => onChange(files.filter((_, j) => j !== i))}
                  className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                  aria-label="הסרת קובץ"
                >
                  <Trash2 size={14} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function decodeDataUrlName(url: string, index: number): string {
  if (!url.startsWith('data:')) return url.split('/').pop() || 'קובץ';
  try {
    const meta = url.slice(5, url.indexOf(','));
    const namePart = meta.split(';').find((p) => p.startsWith('name='));
    if (namePart) return decodeURIComponent(namePart.slice(5));
  } catch {
    // fall through
  }
  return 'מסמך ' + (index + 1);
}
