import { useState } from 'react';
import { ErrorState, Modal, Spinner } from '../../components/ui.jsx';
import { Table } from '../../components/admin/AdminUI.jsx';
import { useToast } from '../../components/Toast.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { api } from '../../services/api.js';
import AdminHeader from './AdminHeader.jsx';

function GroupModal({ group, onClose, onDone }) {
  const [name, setName] = useState(group?.name ?? '');
  const [description, setDescription] = useState(group?.description ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (group) await api.admin.updateGroup(group.id, { name, description });
      else await api.admin.createGroup({ name, description });
      onDone(group ? 'Group updated' : 'Group created');
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  return (
    <Modal title={group ? 'Edit group' : 'Add group'} onClose={onClose} footer={<>
      <button className="btn-secondary" onClick={onClose}>Cancel</button>
      <button className="btn-primary" form="group-form" disabled={busy || !name.trim()}>{busy ? 'Saving…' : 'Save'}</button>
    </>}>
      <form id="group-form" onSubmit={submit} className="space-y-4">
        <div><label className="mb-1 block text-sm font-medium" htmlFor="g-name">Name</label><input id="g-name" className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoFocus /></div>
        <div><label className="mb-1 block text-sm font-medium" htmlFor="g-desc">Description</label><input id="g-desc" className="input" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} /></div>
        {error && <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
      </form>
    </Modal>
  );
}

function DeleteGroupModal({ group, onClose, onDone }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const confirm = async () => {
    setBusy(true);
    try { await api.admin.deleteGroup(group.id); onDone('Group deleted'); } catch (err) { setError(err.message); setBusy(false); }
  };
  return (
    <Modal title="Delete group" onClose={onClose} footer={<>
      <button className="btn-secondary" onClick={onClose}>Cancel</button>
      <button className="btn-danger" onClick={confirm} disabled={busy}>{busy ? 'Deleting…' : 'Delete'}</button>
    </>}>
      <p className="text-sm">Delete <strong>{group.name}</strong>? Its {group.memberCount} {group.memberCount === 1 ? 'member loses' : 'members lose'} membership, and every permission granted to this group is removed. This cannot be undone.</p>
      {error && <p className="mt-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
    </Modal>
  );
}

export default function Groups() {
  const toast = useToast();
  const { data, error, reload } = useFetch(() => api.admin.groups(), []);
  const [modal, setModal] = useState(null);

  if (error) return <ErrorState error={error} subject="group list" onRetry={reload} />;
  if (!data) return <Spinner />;
  const done = (msg) => { setModal(null); toast.success(msg); reload(); };

  return (
    <>
      <AdminHeader title="Groups" subtitle="Users can belong to several groups. Assign members from the Users screen."
        actions={<button className="btn-primary" onClick={() => setModal({ type: 'edit' })}>Add group</button>} />
      <Table head={['Group', 'Description', 'Members', '']}>
        {data.groups.map((g) => (
          <tr key={g.id} className="hover:bg-slate-50">
            <td className="px-3 py-2 font-medium">{g.name}</td>
            <td className="px-3 py-2 text-slate-600">{g.description || '—'}</td>
            <td className="px-3 py-2 text-slate-600"><span className="font-mono">{g.memberCount}</span>{g.memberCount > 0 && <span className="ml-2 text-xs text-slate-500">{g.members.map((m) => m.name).join(', ')}</span>}</td>
            <td className="space-x-3 px-3 py-2 text-right">
              <button className="text-blue-700 hover:underline" onClick={() => setModal({ type: 'edit', group: g })}>Edit</button>
              <button className="text-red-700 hover:underline" onClick={() => setModal({ type: 'delete', group: g })}>Delete</button>
            </td>
          </tr>
        ))}
      </Table>
      {modal?.type === 'edit' && <GroupModal group={modal.group} onClose={() => setModal(null)} onDone={done} />}
      {modal?.type === 'delete' && <DeleteGroupModal group={modal.group} onClose={() => setModal(null)} onDone={done} />}
    </>
  );
}
