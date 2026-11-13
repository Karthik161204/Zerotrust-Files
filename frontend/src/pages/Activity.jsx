import { useEffect, useState } from 'react';
import Icon from '../components/Icon.jsx';
import { EmptyState, ErrorState, PageHeader, ResultBadge, Spinner } from '../components/ui.jsx';
import { api } from '../services/api.js';
import { describeActivity, reasonText } from '../utils/audit.js';
import { formatDateTime } from '../utils/format.js';

const ICON = { SUCCESS: ['check', 'text-green-700 bg-green-50'], DENIED: ['x', 'text-red-700 bg-red-50'], FAILED: ['alert', 'text-amber-700 bg-amber-50'] };

export default function Activity() {
  const [filters, setFilters] = useState({ result: '', action: '' });
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [state, setState] = useState({ loading: true, error: null });

  const load = async (nextPage, replace) => {
    setState({ loading: true, error: null });
    try {
      const res = await api.activity({ ...filters, page: nextPage, limit: 20 });
      setItems((cur) => (replace ? res.items : [...cur, ...res.items]));
      setTotal(res.total);
      setPage(nextPage);
      setState({ loading: false, error: null });
    } catch (error) {
      setState({ loading: false, error });
    }
  };

  useEffect(() => { load(1, true); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [filters]);

  const set = (key) => (e) => setFilters((f) => ({ ...f, [key]: e.target.value }));

  return (
    <>
      <PageHeader title="Recent Activity" subtitle="Your own operations, including attempts that were denied." />
      <div className="mb-4 flex flex-wrap gap-3">
        <select className="input !w-auto" value={filters.result} onChange={set('result')} aria-label="Filter by result">
          <option value="">All results</option>
          <option value="SUCCESS">Successful</option>
          <option value="DENIED">Denied</option>
          <option value="FAILED">Failed</option>
        </select>
        <select className="input !w-auto" value={filters.action} onChange={set('action')} aria-label="Filter by action">
          <option value="">All actions</option>
          {['UPLOAD', 'DOWNLOAD', 'DELETE', 'RENAME', 'SHARE', 'VIEW', 'CREATE_FOLDER'].map((a) => <option key={a} value={a}>{a.replace('_', ' ').toLowerCase()}</option>)}
        </select>
      </div>

      {state.error ? <ErrorState error={state.error} subject="activity" onRetry={() => load(1, true)} /> : (
        <div className="card overflow-hidden">
          {items.length === 0 && !state.loading && <EmptyState icon="activity" title="No activity yet">Operations you perform will appear here.</EmptyState>}
          <ul className="divide-y divide-slate-100">
            {items.map((a) => {
              const [icon, tone] = ICON[a.result] || ICON.FAILED;
              const why = a.result !== 'SUCCESS' ? reasonText(a.reason) : '';
              return (
                <li key={a.id} className="flex items-start gap-3 px-4 py-3">
                  <span className={`mt-0.5 rounded-full p-1.5 ${tone}`}><Icon name={icon} className="h-3.5 w-3.5" strokeWidth={2.5} /></span>
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-sm font-medium text-slate-900">{describeActivity(a)}</p>
                    <p className="text-xs text-slate-500">{formatDateTime(a.createdAt)}{why ? ` · ${why}` : ''}</p>
                  </div>
                  <span className="hidden sm:block"><ResultBadge result={a.result} /></span>
                </li>
              );
            })}
          </ul>
          {state.loading && <Spinner />}
        </div>
      )}
      {!state.loading && items.length < total && (
        <div className="mt-4 text-center"><button className="btn-secondary" onClick={() => load(page + 1, false)}>Load more</button></div>
      )}
    </>
  );
}
