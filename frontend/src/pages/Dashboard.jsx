import { Link } from 'react-router-dom';
import FileRows from '../components/FileRows.jsx';
import Icon from '../components/Icon.jsx';
import { EmptyState, PageHeader, Spinner } from '../components/ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useFetch } from '../hooks/useFetch.js';
import { api } from '../services/api.js';
import { formatBytes } from '../utils/format.js';

export default function Dashboard() {
  const { user } = useAuth();
  const storage = useFetch(() => api.storage(), []);
  const recent = useFetch(() => api.listFiles('recent', 5), []);

  return (
    <>
      <PageHeader title={`Welcome back, ${user.name}`} subtitle="Here is an overview of your files." />

      <h2 className="mb-2 text-sm font-semibold text-slate-700">Storage overview</h2>
      <div className="mb-8 grid gap-3 sm:grid-cols-3">
        <Stat label="Files you own" value={storage.data ? storage.data.fileCount : '…'} />
        <Stat label="Space used by your files" value={storage.data ? formatBytes(storage.data.usedBytes) : '…'} />
        <Stat label="Largest upload allowed" value={storage.data ? formatBytes(storage.data.maxUploadBytes) : '…'} />
      </div>

      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-700">Recent files</h2>
        <Link to="/app/recent" className="text-sm text-blue-700 hover:underline">View all</Link>
      </div>
      <div className="card mb-8 overflow-hidden">
        {recent.error ? <p className="p-4 text-sm text-red-700">{recent.error.message}</p>
          : !recent.data ? <Spinner />
          : recent.data.files.length === 0 ? <EmptyState icon="file" title="No files yet">Open My Files to create a folder and upload something.</EmptyState>
          : <FileRows files={recent.data.files} />}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Shortcut to="/app/files" icon="folder" title="My Files" text="Browse folders and upload." />
        <Shortcut to="/app/shared" icon="users" title="Shared With Me" text="Files others gave you access to." />
        <Shortcut to="/app/activity" icon="activity" title="Activity" text="Your recent operations and denials." />
      </div>
    </>
  );
}

const Stat = ({ label, value }) => (
  <div className="card p-4"><p className="text-2xl font-semibold">{value}</p><p className="mt-1 text-xs text-slate-500">{label}</p></div>
);

const Shortcut = ({ to, icon, title, text }) => (
  <Link to={to} className="card flex items-start gap-3 p-4 hover:border-blue-600">
    <Icon name={icon} className="mt-0.5 h-5 w-5 text-blue-700" />
    <span><span className="block font-medium">{title}</span><span className="block text-sm text-slate-500">{text}</span></span>
  </Link>
);
