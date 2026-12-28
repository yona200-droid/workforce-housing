export default function FreshnessBadge({ stale, label }: { stale: boolean; label: string }) {
  if (stale) {
    return <span className="badge bg-amber-50 text-amber-800 border border-amber-200">{label}</span>;
  }
  return <span className="badge bg-slate-100 text-slate-600 border border-surface-border">{label}</span>;
}
