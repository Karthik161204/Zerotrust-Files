import { useState } from 'react';
import { ErrorState, Spinner } from '../../components/ui.jsx';
import { SectionNote, SeverityBadge } from '../../components/admin/AdminUI.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { api } from '../../services/api.js';
import { reasonText } from '../../utils/audit.js';
import { formatDateTime } from '../../utils/format.js';
import AdminHeader from './AdminHeader.jsx';

const TYPES = [
  ['', 'All event types'],
  ['MULTIPLE_DENIED', 'Multiple denied attempts'],
  ['UNAUTHORIZED_ACCESS', 'Unauthorized file access'],
  ['EXPIRED_DOWNLOAD', 'Expired download request'],
  ['INVALID_REQUEST', 'Invalid resource request'],
  ['UNAUTHORIZED_ADMIN', 'Unauthorized admin access attempt'],
];

export default function Security() {
  const [type, setType] = useState('');
  const [days, setDays] = useState(7);
  const { data, error, loading, reload } = useFetch(() => api.admin.securityEvents({ type, days }), [type, days]);

  return (
    <>
      <AdminHeader title="Security Events" subtitle="Derived from denied requests in the audit log." />
      <SectionNote>Events are computed from recorded denials: unauthorized access, expired or invalid download requests, and three or more denials by one user within 15 minutes.</SectionNote>
      <div className="mb-3 flex flex-wrap gap-2">
        <select className="input !w-auto" value={type} onChange={(e) => setType(e.target.value)} aria-label="Event type">{TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        <select className="input !w-auto" value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Time range">
          <option value={1}>Last 24 hours</option><option value={7}>Last 7 days</option><option value={30}>Last 30 days</option>
        </select>
      </div>
      {error ? <ErrorState error={error} subject="security events" onRetry={reload} /> : !data ? <Spinner /> : (
        <div className={`border border-slate-200 bg-white ${loading ? 'opacity-70' : ''}`}>
          {data.events.length === 0 ? <p className="p-4 text-[13px] text-slate-500">No security events in this period.</p> : (
            <ul className="divide-y divide-slate-100">
              {data.events.map((e) => (
                <li key={e.id} className="flex flex-wrap items-start justify-between gap-2 px-3 py-3 text-[13px]">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900">{e.title}{e.count > 1 ? ` — ${e.count} denials` : ''}</p>
                    <p className="mt-0.5 break-words text-slate-600">
                      {e.actorEmail || 'unknown user'}
                      {e.resourceName ? ` → ${e.resourceName}` : ''}
                      {e.action ? ` (${e.action})` : ''}
                    </p>
                    {e.reason && <p className="text-xs text-slate-500">{reasonText(e.reason) || e.reason}</p>}
                  </div>
                  <div className="flex items-center gap-3"><SeverityBadge severity={e.severity} /><span className="font-mono text-xs text-slate-500">{formatDateTime(e.at)}</span></div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </>
  );
}
