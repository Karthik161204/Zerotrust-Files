import FileRows from '../components/FileRows.jsx';
import { EmptyState, ErrorState, PageHeader, Spinner } from '../components/ui.jsx';
import { useFetch } from '../hooks/useFetch.js';
import { api } from '../services/api.js';

export function SharedWithMe() {
  return <FileListPage view="shared" title="Shared With Me" subtitle="Files owned by others that you have been given access to."
    empty="Nothing has been shared with you yet." icon="users" shared />;
}

export function RecentFiles() {
  return <FileListPage view="recent" title="Recent Files" subtitle="Files you can access, most recently changed first."
    empty="No files to show yet." icon="clock" />;
}

function FileListPage({ view, title, subtitle, empty, icon, shared = false }) {
  const { data, error, reload } = useFetch(() => api.listFiles(view, 50), [view]);
  return (
    <>
      <PageHeader title={title} subtitle={subtitle} />
      {error ? <ErrorState error={error} subject="file list" onRetry={reload} /> : !data ? <Spinner /> : (
        <div className="card overflow-hidden">
          {data.files.length === 0 ? <EmptyState icon={icon} title={empty} /> : <FileRows files={data.files} showOwnerHint={shared} />}
        </div>
      )}
    </>
  );
}
