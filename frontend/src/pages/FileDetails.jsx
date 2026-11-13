import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { useToast } from '../components/Toast.jsx';
import { ErrorState, PageHeader, PermissionBadges, ResultBadge, Spinner } from '../components/ui.jsx';
import { useFetch } from '../hooks/useFetch.js';
import { api, downloadFile } from '../services/api.js';
import { describeActivity } from '../utils/audit.js';
import { formatBytes, formatDate, formatDateTime, permissionText, typeLabel } from '../utils/format.js';

export default function FileDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { data: f, error, reload } = useFetch(() => api.getFile(id), [id]);
  const [busy, setBusy] = useState(false);

  if (error) return <ErrorState error={error} subject="file" onRetry={reload} />;
  if (!f) return <Spinner />;

  const download = async () => {
    setBusy(true);
    try { await downloadFile(f.id); reload(); } catch (e) { toast.error(e, 'file'); } finally { setBusy(false); }
  };

  const Row = ({ label, children }) => (
    <div className="grid gap-1 px-5 py-3 sm:grid-cols-[10rem_1fr]">
      <dt className="text-sm text-slate-500">{label}</dt>
      <dd className="min-w-0 break-words text-sm text-slate-900">{children}</dd>
    </div>
  );

  const location = f.breadcrumbs.map((c) => c.name).join(' / ');
  const folder = f.breadcrumbs[f.breadcrumbs.length - 1];

  return (
    <>
      <PageHeader
        title="File Details"
        actions={<>
          {folder && <Link className="btn-ghost" to={`/app/files/${folder.id}`}><Icon name="back" className="h-4 w-4" />Back to folder</Link>}
          {f.permissions.includes('READ') && <button className="btn-primary" onClick={download} disabled={busy}><Icon name="download" className="h-4 w-4" />{busy ? 'Preparing…' : 'Download'}</button>}
          {f.permissions.includes('SHARE') && <button className="btn-secondary" onClick={() => navigate(`/app/access/file/${f.id}`)}><Icon name="key" className="h-4 w-4" />Manage Access</button>}
        </>}
      />

      <dl className="card mb-6 divide-y divide-slate-100">
        <Row label="Name">{f.name}</Row>
        <Row label="Type">{typeLabel(f)}</Row>
        <Row label="Size">{formatBytes(f.size)}</Row>
        <Row label="Owner">{f.owner ? `${f.owner.name} (${f.owner.email})` : '—'}</Row>
        <Row label="Location">{location || '—'}</Row>
        <Row label="Created">{formatDate(f.createdAt)}</Row>
        <Row label="Last modified">{formatDate(f.updatedAt)}</Row>
        <Row label="Your permissions"><PermissionBadges actions={f.permissions} /></Row>
        {f.access && (
          <Row label="Who has access">
            {f.access.length === 0 ? <span className="text-slate-500">Only the owner.</span> : (
              <ul className="space-y-1">
                {f.access.map((g) => (
                  <li key={g.id} className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{g.subjectName}</span>
                    <span className="text-xs text-slate-500">{g.subjectType}</span>
                    <span className={`text-xs font-semibold ${g.effect === 'DENY' ? 'text-red-700' : 'text-slate-700'}`}>{g.effect === 'DENY' ? 'Denied: ' : ''}{permissionText(g.actions)}</span>
                    {g.inherited && <span className="text-xs text-slate-500">via {g.resourceName}</span>}
                  </li>
                ))}
              </ul>
            )}
          </Row>
        )}
      </dl>

      <h2 className="mb-2 text-sm font-semibold text-slate-700">Recent activity</h2>
      <div className="card overflow-hidden">
        {f.recentActivity.length === 0 ? <p className="p-4 text-sm text-slate-500">No activity recorded for this file.</p> : (
          <ul className="divide-y divide-slate-100">
            {f.recentActivity.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                <span className="min-w-0">
                  <span className="block truncate text-slate-900">{describeActivity(a)}</span>
                  <span className="block text-xs text-slate-500">{a.actorEmail} · {formatDateTime(a.createdAt)}</span>
                </span>
                <ResultBadge result={a.result} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
