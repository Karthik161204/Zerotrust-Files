import { Link } from 'react-router-dom';
import Icon from './Icon.jsx';
import { useToast } from './Toast.jsx';
import { useState } from 'react';
import { downloadFile } from '../services/api.js';
import { formatBytes, formatDate } from '../utils/format.js';

/** Compact file list used by the dashboard, Shared With Me and Recent Files. */
export default function FileRows({ files, showOwnerHint = false }) {
  const toast = useToast();
  const [busy, setBusy] = useState(null);
  const download = async (f) => {
    setBusy(f.id);
    try { await downloadFile(f.id); } catch (e) { toast.error(e, 'file'); } finally { setBusy(null); }
  };

  return (
    <ul className="divide-y divide-slate-100">
      {files.map((f) => (
        <li key={f.id} className="flex items-center gap-3 px-4 py-3">
          <Icon name="file" className="h-5 w-5 shrink-0 text-slate-500" />
          <Link to={`/app/file/${f.id}`} className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-slate-900 hover:underline">{f.name}</span>
            <span className="block text-xs text-slate-500">{formatBytes(f.size)} · Modified {formatDate(f.updatedAt)}{showOwnerHint ? ' · Shared with you' : ''}</span>
          </Link>
          {f.permissions.includes('READ') && (
            <button className="btn-ghost !p-2" onClick={() => download(f)} disabled={busy === f.id} aria-label={`Download ${f.name}`}>
              <Icon name="download" className="h-4 w-4" />
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
