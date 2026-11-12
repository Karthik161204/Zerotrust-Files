import { useState } from 'react';
import { Modal } from './ui.jsx';
import { api } from '../services/api.js';

function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const run = async (fn) => {
    setBusy(true);
    setError(null);
    try { await fn(); return true; } catch (e) { setError(e.message); return false; } finally { setBusy(false); }
  };
  return { busy, error, run };
}

const ErrorText = ({ text }) => text && <p className="mt-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{text}</p>;

export function NewFolderModal({ parentId, onClose, onDone }) {
  const [name, setName] = useState('');
  const { busy, error, run } = useAction();
  const submit = async (e) => {
    e.preventDefault();
    if (await run(() => api.createFolder(name, parentId))) onDone('Folder created');
  };
  return (
    <Modal title="New folder" onClose={onClose} footer={<>
      <button className="btn-secondary" onClick={onClose}>Cancel</button>
      <button className="btn-primary" form="new-folder" disabled={busy || !name.trim()}>{busy ? 'Creating…' : 'Create'}</button>
    </>}>
      <form id="new-folder" onSubmit={submit}>
        <label className="mb-1 block text-sm font-medium" htmlFor="folder-name">Folder name</label>
        <input id="folder-name" className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoFocus />
        <ErrorText text={error} />
      </form>
    </Modal>
  );
}

export function RenameModal({ item, onClose, onDone }) {
  const [name, setName] = useState(item.name);
  const { busy, error, run } = useAction();
  const submit = async (e) => {
    e.preventDefault();
    const call = item.type === 'folder' ? api.renameFolder : api.renameFile;
    if (await run(() => call(item.id, name))) onDone('Renamed');
  };
  return (
    <Modal title={`Rename ${item.type}`} onClose={onClose} footer={<>
      <button className="btn-secondary" onClick={onClose}>Cancel</button>
      <button className="btn-primary" form="rename" disabled={busy || !name.trim() || name === item.name}>{busy ? 'Saving…' : 'Rename'}</button>
    </>}>
      <form id="rename" onSubmit={submit}>
        <label className="mb-1 block text-sm font-medium" htmlFor="rename-input">New name</label>
        <input id="rename-input" className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={255} autoFocus onFocus={(e) => e.target.select()} />
        {item.type === 'file' && <p className="mt-2 text-xs text-slate-500">The file extension cannot be changed.</p>}
        <ErrorText text={error} />
      </form>
    </Modal>
  );
}

export function DeleteModal({ item, onClose, onDone }) {
  const { busy, error, run } = useAction();
  const [recursive, setRecursive] = useState(false);
  const confirm = async () => {
    const call = item.type === 'folder' ? () => api.deleteFolder(item.id, recursive) : () => api.deleteFile(item.id);
    if (await run(call)) onDone(`${item.type === 'folder' ? 'Folder' : 'File'} deleted`);
  };
  return (
    <Modal title={`Delete ${item.type}`} onClose={onClose} footer={<>
      <button className="btn-secondary" onClick={onClose}>Cancel</button>
      <button className="btn-danger" onClick={confirm} disabled={busy}>{busy ? 'Deleting…' : 'Delete'}</button>
    </>}>
      <p className="text-sm text-slate-700">Delete <strong className="break-all">{item.name}</strong>? This cannot be undone.</p>
      {item.type === 'folder' && (
        <label className="mt-3 flex items-start gap-2 text-sm text-slate-700">
          <input type="checkbox" className="mt-0.5" checked={recursive} onChange={(e) => setRecursive(e.target.checked)} />
          <span>
            Also delete everything inside it
            <span className="block text-xs text-slate-500">
              {recursive ? 'All files and folders inside will be deleted. This works only if you are allowed to delete every one of them; otherwise nothing is deleted.' : 'Without this, only an empty folder can be deleted.'}
            </span>
          </span>
        </label>
      )}
      <ErrorText text={error} />
    </Modal>
  );
}
