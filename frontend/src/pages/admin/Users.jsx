import { useState } from 'react';
import { Modal, ErrorState, Spinner } from '../../components/ui.jsx';
import { Table } from '../../components/admin/AdminUI.jsx';
import { useToast } from '../../components/Toast.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { api } from '../../services/api.js';
import { formatDate } from '../../utils/format.js';
import AdminHeader from './AdminHeader.jsx';

function UserModal({ user, groups, isSelf, onClose, onDone }) {
  const editing = Boolean(user);
  const [form, setForm] = useState({ name: user?.name ?? '', email: user?.email ?? '', role: user?.role ?? 'user', status: user?.status ?? 'active' });
  const [groupIds, setGroupIds] = useState(new Set(user?.groups.map((g) => g.id) ?? []));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const toggle = (id) => setGroupIds((cur) => { const next = new Set(cur); next.has(id) ? next.delete(id) : next.add(id); return next; });
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      let id = user?.id;
      if (editing) {
        const changes = {};
        for (const k of ['name', 'role', 'status']) if (form[k] !== user[k]) changes[k] = form[k];
        if (Object.keys(changes).length) await api.admin.updateUser(id, changes);
      } else {
        id = (await api.admin.createUser({ name: form.name, email: form.email, role: form.role })).id;
      }
      const before = new Set(user?.groups.map((g) => g.id) ?? []);
      const changed = before.size !== groupIds.size || [...groupIds].some((g) => !before.has(g));
      if (changed) await api.admin.setUserGroups(id, [...groupIds]);
      onDone(editing ? 'User updated' : 'User created');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={editing ? 'Edit user' : 'Add user'} onClose={onClose} footer={<>
      <button className="btn-secondary" onClick={onClose}>Cancel</button>
      <button className="btn-primary" form="user-form" disabled={busy || !form.name.trim() || !form.email.trim()}>{busy ? 'Saving…' : 'Save'}</button>
    </>}>
      <form id="user-form" onSubmit={submit} className="space-y-4">
        <div><label className="mb-1 block text-sm font-medium" htmlFor="u-name">Name</label><input id="u-name" className="input" value={form.name} onChange={set('name')} maxLength={120} autoFocus /></div>
        <div>
          <label className="mb-1 block text-sm font-medium" htmlFor="u-email">Email</label>
          <input id="u-email" className="input" type="email" value={form.email} onChange={set('email')} disabled={editing} />
          {editing && <p className="mt-1 text-xs text-slate-500">The email links this record to the sign-in identity, so it cannot be changed.</p>}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="mb-1 block text-sm font-medium" htmlFor="u-role">Role</label>
            <select id="u-role" className="input" value={form.role} onChange={set('role')} disabled={isSelf}><option value="user">User</option><option value="admin">Admin</option></select></div>
          {editing && <div><label className="mb-1 block text-sm font-medium" htmlFor="u-status">Status</label>
            <select id="u-status" className="input" value={form.status} onChange={set('status')} disabled={isSelf}><option value="active">Active</option><option value="suspended">Suspended</option></select></div>}
        </div>
        {isSelf && <p className="text-xs text-slate-500">You cannot change your own role or status.</p>}
        <fieldset>
          <legend className="mb-1 text-sm font-medium">Groups</legend>
          <div className="space-y-1.5">
            {groups.map((g) => (
              <label key={g.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={groupIds.has(g.id)} onChange={() => toggle(g.id)} />{g.name}</label>
            ))}
            {groups.length === 0 && <p className="text-sm text-slate-500">No groups exist yet.</p>}
          </div>
        </fieldset>
        {error && <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
      </form>
    </Modal>
  );
}

export default function Users() {
  const { user: me } = useAuth();
  const toast = useToast();
  const users = useFetch(() => api.admin.users(), []);
  const groups = useFetch(() => api.admin.groups(), []);
  const [modal, setModal] = useState(null);

  if (users.error) return <ErrorState error={users.error} subject="user list" onRetry={users.reload} />;
  if (!users.data || !groups.data) return <Spinner />;

  const done = (msg) => { setModal(null); toast.success(msg); users.reload(); groups.reload(); };

  return (
    <>
      <AdminHeader title="Users" subtitle="Application-level user and group metadata. Sign-in itself is handled by the identity provider."
        actions={<button className="btn-primary" onClick={() => setModal({})}>Add user</button>} />
      <Table head={['User', 'Email', 'Role', 'Groups', 'Status', 'Created', '']}>
        {users.data.users.map((u) => (
          <tr key={u.id} className="hover:bg-slate-50">
            <td className="px-3 py-2 font-medium">{u.name}</td>
            <td className="px-3 py-2 text-slate-600">{u.email}</td>
            <td className="px-3 py-2">{u.role === 'admin' ? <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] font-semibold text-white">ADMIN</span> : 'User'}</td>
            <td className="px-3 py-2 text-slate-600">{u.groups.map((g) => g.name).join(', ') || '—'}</td>
            <td className="px-3 py-2"><span className={u.status === 'active' ? 'text-green-700' : 'text-red-700'}>{u.status === 'active' ? 'Active' : 'Suspended'}</span></td>
            <td className="px-3 py-2 font-mono text-xs text-slate-500">{formatDate(u.createdAt)}</td>
            <td className="px-3 py-2 text-right"><button className="text-blue-700 hover:underline" onClick={() => setModal({ user: u })}>Edit</button></td>
          </tr>
        ))}
      </Table>
      {modal && <UserModal user={modal.user} groups={groups.data.groups} isSelf={modal.user?.id === me.id} onClose={() => setModal(null)} onDone={done} />}
    </>
  );
}
