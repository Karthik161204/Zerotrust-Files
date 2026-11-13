import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { DeleteModal, NewFolderModal, RenameModal } from '../components/FolderModals.jsx';
import UploadModal from '../components/UploadModal.jsx';
import { useToast } from '../components/Toast.jsx';
import { EmptyState, ErrorState, PageHeader, RowMenu, Spinner } from '../components/ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useFetch } from '../hooks/useFetch.js';
import { api, downloadFile } from '../services/api.js';
import { accessLabel, formatBytes, formatDate, typeLabel } from '../utils/format.js';

export default function FileManager() {
  const { folderId } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const { data, error, loading, reload } = useFetch(() => (folderId ? api.getFolder(folderId) : api.listRoot()), [folderId]);
  const storage = useFetch(() => api.storage(), []);
  const [modal, setModal] = useState(null);
  const [busyId, setBusyId] = useState(null);

  if (error) return <ErrorState error={error} subject="folder" onRetry={reload} />;
  if (!data) return <Spinner />;

  const folder = data.folder;
  const perms = folder?.permissions ?? [];
  const canCreate = !folder || perms.includes('WRITE');
  const canUpload = folder && perms.includes('WRITE');
  const items = [...data.folders, ...data.files];
  const crumbs = data.breadcrumbs;
  const back = crumbs.length > 1 ? `/app/files/${crumbs[crumbs.length - 2].id}` : '/app/files';

  const done = (message) => { setModal(null); if (message) toast.success(message); reload(); };
  const open = (item) => navigate(item.type === 'folder' ? `/app/files/${item.id}` : `/app/file/${item.id}`);
  const download = async (item) => {
    setBusyId(item.id);
    try { await downloadFile(item.id); } catch (e) { toast.error(e, 'file'); } finally { setBusyId(null); }
  };

  const menu = (item) => [
    { label: 'Open', icon: item.type === 'folder' ? 'folder' : 'file', onClick: () => open(item) },
    item.type === 'file' && { label: 'View details', icon: 'info', onClick: () => navigate(`/app/file/${item.id}`) },
    item.type === 'file' && item.permissions.includes('READ') && { label: 'Download', icon: 'download', onClick: () => download(item) },
    item.permissions.includes('WRITE') && { label: 'Rename', icon: 'pencil', onClick: () => setModal({ type: 'rename', item }) },
    item.permissions.includes('SHARE') && { label: 'Manage access', icon: 'key', onClick: () => navigate(`/app/access/${item.type}/${item.id}`) },
    item.permissions.includes('DELETE') && { label: 'Delete', icon: 'trash', danger: true, onClick: () => setModal({ type: 'delete', item }) },
  ].filter(Boolean);

  return (
    <>
      <PageHeader
        title={folder ? folder.name : 'My Files'}
        actions={<>
          {canCreate && <button className="btn-secondary" onClick={() => setModal({ type: 'folder' })}><Icon name="plus" className="h-4 w-4" />New Folder</button>}
          {canUpload && <button className="btn-primary" onClick={() => setModal({ type: 'upload' })}><Icon name="upload" className="h-4 w-4" />Upload File</button>}
          {folder?.permissions.includes('SHARE') && <button className="btn-secondary" onClick={() => navigate(`/app/access/folder/${folder.id}`)}><Icon name="key" className="h-4 w-4" />Manage access</button>}
        </>}
      />

      <div className="mb-3 flex items-center gap-2 text-sm">
        {folder && <Link to={back} className="btn-ghost !px-2 !py-1"><Icon name="back" className="h-4 w-4" />Back</Link>}
        <nav aria-label="Breadcrumb" className="flex min-w-0 flex-wrap items-center gap-1 text-slate-500">
          <Link to="/app/files" className="hover:text-slate-900">Home</Link>
          {crumbs.map((c, i) => (
            <span key={c.id} className="flex items-center gap-1">
              <Icon name="chevron" className="h-3.5 w-3.5" />
              {i === crumbs.length - 1 ? <span className="font-medium text-slate-900">{c.name}</span> : <Link to={`/app/files/${c.id}`} className="hover:text-slate-900">{c.name}</Link>}
            </span>
          ))}
        </nav>
      </div>

      <div className={`card overflow-hidden ${loading ? 'opacity-70' : ''}`}>
        {items.length === 0 ? (
          <EmptyState icon="folder" title={folder ? 'This folder is empty' : 'No folders yet'}>
            {folder
              ? canUpload ? 'Upload a file to get started.' : 'There is nothing here that you can access.'
              : 'Create a folder to start storing files, or ask a teammate to share one with you.'}
          </EmptyState>
        ) : (
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200 bg-slate-50">
              <tr>
                <th className="th">Name</th>
                <th className="th hidden md:table-cell">Type</th>
                <th className="th hidden md:table-cell">Size</th>
                <th className="th hidden lg:table-cell">Modified</th>
                <th className="th hidden sm:table-cell">Access</th>
                <th className="th w-12"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((item) => (
                <tr key={`${item.type}-${item.id}`} className="hover:bg-slate-50">
                  <td className="td">
                    <button onClick={() => open(item)} className="flex max-w-full items-center gap-3 text-left">
                      <Icon name={item.type === 'folder' ? 'folder' : 'file'} className={`h-5 w-5 shrink-0 ${item.type === 'folder' ? 'text-blue-700' : 'text-slate-500'}`} />
                      <span className="min-w-0">
                        <span className="block truncate font-medium text-slate-900">{item.name}</span>
                        <span className="block text-xs text-slate-500 md:hidden">{typeLabel(item)}{item.type === 'file' ? ` · ${formatBytes(item.size)}` : ''}</span>
                      </span>
                    </button>
                  </td>
                  <td className="td hidden text-slate-600 md:table-cell">{typeLabel(item)}</td>
                  <td className="td hidden text-slate-600 md:table-cell">{item.type === 'file' ? formatBytes(item.size) : '--'}</td>
                  <td className="td hidden text-slate-600 lg:table-cell">{formatDate(item.updatedAt)}</td>
                  <td className="td hidden text-slate-600 sm:table-cell">{accessLabel(item, user.id)}</td>
                  <td className="td text-right">{busyId === item.id ? <span className="text-xs text-slate-500">…</span> : <RowMenu items={menu(item)} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {modal?.type === 'folder' && <NewFolderModal parentId={folder?.id ?? null} onClose={() => setModal(null)} onDone={done} />}
      {modal?.type === 'rename' && <RenameModal item={modal.item} onClose={() => setModal(null)} onDone={done} />}
      {modal?.type === 'delete' && <DeleteModal item={modal.item} onClose={() => setModal(null)} onDone={done} />}
      {modal?.type === 'upload' && <UploadModal folder={folder} maxBytes={storage.data?.maxUploadBytes} onClose={() => setModal(null)} onUploaded={() => done()} />}
    </>
  );
}
