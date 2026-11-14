import { useState } from 'react';
import { ErrorState, Spinner } from '../../components/ui.jsx';
import { Pager, SectionNote, Table } from '../../components/admin/AdminUI.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { api } from '../../services/api.js';
import { formatDate, permissionText } from '../../utils/format.js';
import AdminHeader from './AdminHeader.jsx';

const LIMIT = 25;

export default function Permissions() {
  const [type, setType] = useState('');
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useFetch(() => api.admin.permissions({ resourceType: type, page, limit: LIMIT }), [type, page]);

  return (
    <>
      <AdminHeader title="Permissions" subtitle="Every grant and denial currently in force." />
      <SectionNote>This view is read-only. Access is changed by people who hold the Share permission on the file or folder, from its Manage Access page.</SectionNote>
      <select className="input mb-3 !w-auto" value={type} onChange={(e) => { setType(e.target.value); setPage(1); }} aria-label="Filter by resource type">
        <option value="">Files and folders</option><option value="file">Files</option><option value="folder">Folders</option>
      </select>
      {error ? <ErrorState error={error} subject="permission list" onRetry={reload} /> : !data ? <Spinner /> : (
        <div className={loading ? 'opacity-70' : ''}>
          <Table head={['Resource', 'Subject', 'Effect', 'Actions', 'Granted by', 'Date']}
            empty={data.items.length === 0 && <p className="p-4 text-[13px] text-slate-500">No permissions found.</p>}>
            {data.items.map((p) => (
              <tr key={p.id} className="hover:bg-slate-50">
                <td className="px-3 py-2"><span className="font-medium">{p.resourceName}</span> <span className="text-xs text-slate-500">{p.resourceType}</span></td>
                <td className="px-3 py-2"><span className="font-medium">{p.subjectName}</span> <span className="text-xs text-slate-500">{p.subjectType}</span></td>
                <td className="px-3 py-2"><span className={`text-xs font-bold ${p.effect === 'DENY' ? 'text-red-700' : 'text-green-700'}`}>{p.effect}</span></td>
                <td className="px-3 py-2 text-slate-600">{permissionText(p.actions)}</td>
                <td className="px-3 py-2 text-slate-600">{p.grantedBy || '—'}</td>
                <td className="px-3 py-2 font-mono text-xs text-slate-500">{formatDate(p.createdAt)}</td>
              </tr>
            ))}
          </Table>
          <Pager page={data.page} limit={data.limit} total={data.total} onPage={setPage} />
        </div>
      )}
    </>
  );
}
