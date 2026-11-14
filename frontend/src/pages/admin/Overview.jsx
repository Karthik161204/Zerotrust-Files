import { Link } from 'react-router-dom';
import { ErrorState, Spinner } from '../../components/ui.jsx';
import { SeverityBadge, StatCard } from '../../components/admin/AdminUI.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { api } from '../../services/api.js';
import { formatBytes, formatDateTime } from '../../utils/format.js';
import AdminHeader from './AdminHeader.jsx';

const n = (v) => v.toLocaleString();

export default function Overview() {
  const { data, error, reload } = useFetch(() => api.admin.overview(), []);
  if (error) return <ErrorState error={error} subject="overview" onRetry={reload} />;
  if (!data) return <Spinner />;

  return (
    <>
      <AdminHeader title="Overview" subtitle="Current state of the system." />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard label="Total Users" value={n(data.totalUsers)} />
        <StatCard label="Total Files" value={n(data.totalFiles)} />
        <StatCard label="Total Storage" value={formatBytes(data.totalStorageBytes)} />
        <StatCard label="Access Requests" value={n(data.accessRequests)} hint="Every authorization-checked operation recorded in the audit log" />
        <StatCard label="Denied Requests" value={n(data.deniedRequests)} tone={data.deniedRequests ? 'danger' : 'default'} />
      </div>
      <p className="-mt-3 mb-6 text-xs text-slate-500">Access requests count every operation that passed through an authorization check and was recorded in the audit log.</p>

      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-bold uppercase tracking-wide text-slate-700">Recent Security Activity</h2>
        <Link to="/admin/security" className="text-xs text-blue-700 hover:underline">All security events</Link>
      </div>
      <div className="border border-slate-200 bg-white">
        {data.recentSecurityEvents.length === 0 ? <p className="p-4 text-[13px] text-slate-500">No security events in the last 7 days.</p> : (
          <ul className="divide-y divide-slate-100">
            {data.recentSecurityEvents.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-3 px-3 py-2.5 text-[13px]">
                <span className="min-w-0">
                  <span className="block font-medium text-slate-900">{e.title}{e.count > 1 ? ` (${e.count})` : ''}</span>
                  <span className="block truncate text-xs text-slate-500">{e.actorEmail || 'unknown user'}{e.resourceName ? ` → ${e.resourceName}` : ''}</span>
                </span>
                <span className="flex shrink-0 items-center gap-3"><SeverityBadge severity={e.severity} /><span className="hidden font-mono text-xs text-slate-500 sm:block">{formatDateTime(e.at)}</span></span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
