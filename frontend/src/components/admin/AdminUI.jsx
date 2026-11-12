import Icon from '../Icon.jsx';

export function Pager({ page, limit, total, onPage }) {
  const pages = Math.max(1, Math.ceil(total / limit));
  if (total <= limit) return <p className="mt-3 text-xs text-slate-500">{total} {total === 1 ? 'record' : 'records'}</p>;
  return (
    <div className="mt-3 flex items-center justify-between text-xs text-slate-600">
      <span>{(page - 1) * limit + 1}–{Math.min(page * limit, total)} of {total}</span>
      <span className="flex items-center gap-2">
        <button className="btn-secondary !px-2 !py-1" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</button>
        <span>Page {page} / {pages}</span>
        <button className="btn-secondary !px-2 !py-1" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</button>
      </span>
    </div>
  );
}

export function StatCard({ label, value, tone = 'default', hint }) {
  const tones = { default: 'text-slate-900', danger: 'text-red-700' };
  return (
    <div className="border border-slate-200 bg-white p-4" title={hint}>
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`mt-2 font-mono text-2xl font-semibold ${tones[tone]}`}>{value}</p>
    </div>
  );
}

const SEVERITY = {
  high: 'bg-red-100 text-red-800',
  medium: 'bg-amber-100 text-amber-800',
  low: 'bg-slate-100 text-slate-700',
};

export const SeverityBadge = ({ severity }) => (
  <span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${SEVERITY[severity] || SEVERITY.low}`}>{severity}</span>
);

export function SectionNote({ children }) {
  return (
    <p className="mb-4 flex items-start gap-2 border-l-4 border-amber-400 bg-amber-50 px-3 py-2 text-[13px] text-amber-900">
      <Icon name="info" className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

/** Dense table shell shared by the admin screens. */
export function Table({ head, children, empty }) {
  return (
    <div className="overflow-x-auto border border-slate-200 bg-white">
      <table className="w-full text-[13px]">
        <thead className="border-b border-slate-200 bg-slate-100">
          <tr>{head.map((h) => <th key={h} className="whitespace-nowrap px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-600">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-slate-100">{children}</tbody>
      </table>
      {empty}
    </div>
  );
}
