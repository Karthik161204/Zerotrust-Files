import { useRef, useState } from 'react';
import { Modal } from './ui.jsx';
import Icon from './Icon.jsx';
import { uploadFile } from '../services/api.js';
import { ALLOWED_EXTENSIONS, extensionOf } from '../utils/fileTypes.js';
import { formatBytes } from '../utils/format.js';

let seq = 0;

export default function UploadModal({ folder, maxBytes, onClose, onUploaded }) {
  const [items, setItems] = useState([]);
  const [running, setRunning] = useState(false);
  const [dragging, setDragging] = useState(false);
  const input = useRef(null);
  const anyDone = useRef(false);

  const patch = (id, change) => setItems((list) => list.map((i) => (i.id === id ? { ...i, ...change } : i)));

  const add = (fileList) => {
    const next = [...fileList].map((file) => {
      const ext = extensionOf(file.name);
      let error = null;
      if (!ALLOWED_EXTENSIONS.includes(ext)) error = `".${ext || '?'}" files are not allowed.`;
      else if (maxBytes && file.size > maxBytes) error = `Larger than the ${formatBytes(maxBytes)} limit.`;
      else if (file.size === 0) error = 'The file is empty.';
      return { id: ++seq, file, status: error ? 'error' : 'queued', progress: 0, error };
    });
    setItems((list) => [...list, ...next]);
  };

  const start = async () => {
    setRunning(true);
    for (const item of items.filter((i) => i.status === 'queued')) {
      patch(item.id, { status: 'uploading', progress: 0 });
      try {
        await uploadFile(folder.id, item.file, (p) => patch(item.id, { progress: p }));
        anyDone.current = true;
        patch(item.id, { status: 'done', progress: 1 });
      } catch (e) {
        patch(item.id, { status: 'error', error: e.message });
      }
    }
    setRunning(false);
  };

  const close = () => (anyDone.current ? onUploaded() : onClose());
  const queued = items.some((i) => i.status === 'queued');

  return (
    <Modal title="Upload files" wide onClose={running ? () => {} : close} footer={<>
      <button className="btn-secondary" onClick={close} disabled={running}>{anyDone.current ? 'Done' : 'Cancel'}</button>
      <button className="btn-primary" onClick={start} disabled={running || !queued}>{running ? 'Uploading…' : 'Upload'}</button>
    </>}>
      <p className="mb-3 text-sm text-slate-600">Target folder: <strong>{folder.name}</strong></p>

      <div
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); add(e.dataTransfer.files); }}
        className={`flex flex-col items-center rounded-lg border-2 border-dashed px-4 py-8 text-center ${dragging ? 'border-blue-600 bg-blue-50' : 'border-slate-300'}`}
      >
        <Icon name="upload" className="mb-2 h-7 w-7 text-slate-400" />
        <p className="text-sm text-slate-700">Drag and drop files here, or</p>
        <button className="btn-secondary mt-2" onClick={() => input.current.click()} disabled={running}>Choose files</button>
        <input ref={input} type="file" multiple hidden onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
        <p className="mt-3 text-xs text-slate-500">
          {ALLOWED_EXTENSIONS.join(', ')}{maxBytes ? ` · up to ${formatBytes(maxBytes)} each` : ''}
        </p>
      </div>

      {items.length > 0 && (
        <ul className="mt-4 divide-y divide-slate-100 rounded-md border border-slate-200">
          {items.map((i) => (
            <li key={i.id} className="px-3 py-2.5 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="min-w-0 truncate font-medium">{i.file.name}</span>
                <span className="shrink-0 text-xs text-slate-500">
                  {(extensionOf(i.file.name) || 'file').toUpperCase()} · {formatBytes(i.file.size)}
                </span>
              </div>
              {(i.status === 'uploading' || i.status === 'done') && (
                <div className="mt-2 flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={Math.round(i.progress * 100)} aria-valuemin={0} aria-valuemax={100}>
                    <div className={`h-full ${i.status === 'done' ? 'bg-green-600' : 'bg-blue-700'}`} style={{ width: `${Math.round(i.progress * 100)}%` }} />
                  </div>
                  <span className="w-10 text-right text-xs text-slate-500">{i.status === 'done' ? 'Done' : `${Math.round(i.progress * 100)}%`}</span>
                </div>
              )}
              {i.status === 'queued' && <p className="mt-1 text-xs text-slate-500">Ready to upload</p>}
              {i.status === 'error' && <p className="mt-1 text-xs text-red-700">{i.error}</p>}
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
