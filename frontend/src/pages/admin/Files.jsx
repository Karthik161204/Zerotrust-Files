import { useState } from 'react';
import { ErrorState, Spinner } from '../../components/ui.jsx';
import { Pager, SectionNote, Table } from '../../components/admin/AdminUI.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { api } from '../../services/api.js';
import { formatBytes, formatDate } from '../../utils/format.js';
import AdminHeader from './AdminHeader.jsx';

const LIMIT = 25;

export default function Files() {
  const [q, setQ] = useState('');
  const [applied, setApplied] = useState('');
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useFetch(() => api.admin.files({ q: applied, page, limit: LIMIT }), [applied, page]);

  const search = (e) => { e.preventDefault(); setPage(1); setApplied(q.trim()); };

  return (
    <>
      <AdminHeader title="Files" subtitle="Inventory of stored files." />
      <SectionNote>Administrators see file metadata only. Being an administrator does not grant access to file contents; downloads still require file permissions.</SectionNote>
      <form onSubmit={search} className="mb-3 flex gap-2">
        <input className="input max-w-xs" placeholder="Search by file name" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search by file name" />
        <button className="btn-secondary">Search</button>
      </form>
      {error ? <ErrorState error={error} subject="file list" onRetry={reload} /> : !data ? <Spinner /> : (
        <div className={loading ? 'opacity-70' : ''}>
          <Table head={['Name', 'Type', 'Size', 'Owner', 'Location', 'Created']}
            empty={data.items.length === 0 && <p className="p-4 text-[13px] text-slate-500">No files found.</p>}>
            {data.items.map((f) => (
              <tr key={f.id} className="hover:bg-slate-50">
                <td className="px-3 py-2 font-medium">{f.name}</td>
                <td className="px-3 py-2 uppercase text-slate-600">{f.extension}</td>
                <td className="px-3 py-2 font-mono text-xs text-slate-600">{formatBytes(f.size)}</td>
                <td className="px-3 py-2 text-slate-600" title={f.ownerEmail || ''}>{f.owner}</td>
                <td className="px-3 py-2 text-slate-600">{f.location || '—'}</td>
                <td className="px-3 py-2 font-mono text-xs text-slate-500">{formatDate(f.createdAt)}</td>
              </tr>
            ))}
          </Table>
          <Pager page={data.page} limit={data.limit} total={data.total} onPage={setPage} />
        </div>
      )}
    </>
  );
}
