import { useState } from 'react';
import { ErrorState, ResultBadge, Spinner } from '../../components/ui.jsx';
import { Pager, Table } from '../../components/admin/AdminUI.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { api } from '../../services/api.js';
import { reasonText } from '../../utils/audit.js';
import AdminHeader from './AdminHeader.jsx';

const LIMIT = 50;
const ACTIONS = ['UPLOAD', 'DOWNLOAD', 'DELETE', 'RENAME', 'SHARE', 'VIEW', 'CREATE_FOLDER', 'ADMIN_ACCESS', 'ADMIN_CHANGE'];
const EMPTY = { user: '', resource: '', action: '', result: '', date: '' };

const dayRange = (date) => (date ? { from: new Date(`${date}T00:00:00`).toISOString(), to: new Date(`${date}T23:59:59.999`).toISOString() } : {});
const time = (iso) => new Date(iso).toLocaleString(undefined, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' });

export default function Logs() {
  const [draft, setDraft] = useState(EMPTY);
  const [applied, setApplied] = useState(EMPTY);
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useFetch(
    () => api.admin.logs({ user: applied.user, resource: applied.resource, action: applied.action, result: applied.result, ...dayRange(applied.date), page, limit: LIMIT }),
    [applied, page]
  );

  const set = (k) => (e) => setDraft((d) => ({ ...d, [k]: e.target.value }));
  const apply = (e) => { e.preventDefault(); setPage(1); setApplied(draft); };
  const clear = () => { setDraft(EMPTY); setApplied(EMPTY); setPage(1); };

  return (
    <>
      <AdminHeader title="Access Logs" subtitle="Append-only record of operations and authorization decisions." />
      <form onSubmit={apply} className="mb-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
        <input className="input" placeholder="User (email)" value={draft.user} onChange={set('user')} aria-label="User" />
        <input className="input" placeholder="Resource" value={draft.resource} onChange={set('resource')} aria-label="Resource" />
        <select className="input" value={draft.action} onChange={set('action')} aria-label="Action"><option value="">All actions</option>{ACTIONS.map((a) => <option key={a} value={a}>{a}</option>)}</select>
        <select className="input" value={draft.result} onChange={set('result')} aria-label="Result"><option value="">All results</option><option value="SUCCESS">SUCCESS</option><option value="DENIED">DENIED</option><option value="FAILED">FAILED</option></select>
        <input className="input" type="date" value={draft.date} onChange={set('date')} aria-label="Date" />
        <span className="flex gap-2"><button className="btn-primary flex-1">Filter</button><button type="button" className="btn-secondary" onClick={clear}>Clear</button></span>
      </form>
      {error ? <ErrorState error={error} subject="log" onRetry={reload} /> : !data ? <Spinner /> : (
        <div className={loading ? 'opacity-70' : ''}>
          <Table head={['Time', 'User', 'Resource', 'Action', 'Result', 'Reason']}
            empty={data.items.length === 0 && <p className="p-4 text-[13px] text-slate-500">No log entries match these filters.</p>}>
            {data.items.map((l) => (
              <tr key={l.id} className="hover:bg-slate-50">
                <td className="whitespace-nowrap px-3 py-2 font-mono text-xs text-slate-600">{time(l.createdAt)}</td>
                <td className="px-3 py-2">{l.actorEmail || '—'}</td>
                <td className="max-w-[16rem] truncate px-3 py-2" title={l.resourceName}>{l.resourceName || '—'}</td>
                <td className="px-3 py-2 font-mono text-xs">{l.action}</td>
                <td className="px-3 py-2"><ResultBadge result={l.result} /></td>
                <td className="px-3 py-2 text-xs text-slate-500">{reasonText(l.reason) || (l.reason ? l.reason : '')}</td>
              </tr>
            ))}
          </Table>
          <Pager page={data.page} limit={data.limit} total={data.total} onPage={setPage} />
        </div>
      )}
    </>
  );
}
