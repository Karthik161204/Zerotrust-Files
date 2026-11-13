import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { useToast } from '../components/Toast.jsx';
import { ErrorState, PageHeader, Spinner } from '../components/ui.jsx';
import { useFetch } from '../hooks/useFetch.js';
import { api } from '../services/api.js';
import { permissionText } from '../utils/format.js';

const ALL = ['READ', 'WRITE', 'DELETE', 'SHARE'];
const LEVELS = [
  { key: 'none', label: 'No direct access' },
  { key: 'read', label: 'Read', effect: 'ALLOW', actions: ['READ'] },
  { key: 'write', label: 'Read & write', effect: 'ALLOW', actions: ['READ', 'WRITE'] },
  { key: 'full', label: 'Full control', effect: 'ALLOW', actions: ALL },
  { key: 'deny', label: 'Deny all', effect: 'DENY', actions: ALL },
];

const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));

/** Maps a subject's DIRECT grants on this resource to one of the simple levels above. */
function levelOf(direct) {
  const deny = direct.find((g) => g.effect === 'DENY');
  if (deny) return sameSet(deny.actions, ALL) ? 'deny' : 'custom';
  const allow = direct.find((g) => g.effect === 'ALLOW');
  if (!allow) return 'none';
  return LEVELS.find((l) => l.effect === 'ALLOW' && sameSet(l.actions, allow.actions))?.key ?? 'custom';
}

export default function ManageAccess() {
  const { type, id } = useParams();
  const toast = useToast();
  const { data, error, reload } = useFetch(() => api.getPermissions(type, id), [type, id]);
  const [choices, setChoices] = useState({});
  const [saving, setSaving] = useState(false);

  const direct = useMemo(() => (data ? data.grants.filter((g) => !g.inherited) : []), [data]);
  const inherited = useMemo(() => (data ? data.grants.filter((g) => g.inherited) : []), [data]);
  const directFor = (st, sid) => direct.filter((g) => g.subjectType === st && g.subjectId === sid);

  if (error) return <ErrorState error={error} subject={type} onRetry={reload} />;
  if (!data) return <Spinner />;

  const keyOf = (st, sid) => `${st}:${sid}`;
  const initial = (st, sid) => levelOf(directFor(st, sid));
  const current = (st, sid) => choices[keyOf(st, sid)] ?? initial(st, sid);
  const subjects = [
    ...data.directory.users.map((u) => ({ st: 'user', sid: u.id, name: u.name, sub: u.email })),
    ...data.directory.groups.map((g) => ({ st: 'group', sid: g.id, name: g.name, sub: g.description })),
  ];
  const dirty = subjects.filter((s) => current(s.st, s.sid) !== initial(s.st, s.sid));

  const save = async () => {
    setSaving(true);
    try {
      for (const s of dirty) {
        const existing = directFor(s.st, s.sid);
        const level = LEVELS.find((l) => l.key === current(s.st, s.sid));
        if (level.key === 'none') {
          for (const g of existing) await api.revokePermission(g.id);
        } else {
          await api.setPermission({ resourceType: type, resourceId: id, subjectType: s.st, subjectId: s.sid, actions: level.actions, effect: level.effect });
          // Remove leftovers of the opposite effect so the subject has one clear setting.
          for (const g of existing.filter((x) => x.effect !== level.effect)) {
            try { await api.revokePermission(g.id); } catch (e) { if (e.status !== 404) throw e; }
          }
        }
      }
      toast.success('Permissions saved');
    } catch (e) {
      toast.error(e, type);
    } finally {
      setChoices({});
      setSaving(false);
      reload();
    }
  };

  const renderSection = (title, kind) => (
    <section className="mb-6">
      <h2 className="mb-2 text-sm font-semibold text-slate-700">{title}</h2>
      <div className="card divide-y divide-slate-100">
        {subjects.filter((s) => s.st === kind).map((s) => {
          const val = current(s.st, s.sid);
          const custom = initial(s.st, s.sid) === 'custom';
          return (
            <div key={s.sid} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{s.name}</p>
                {s.sub && <p className="truncate text-xs text-slate-500">{s.sub}</p>}
              </div>
              <select className="input !w-48" value={val} onChange={(e) => setChoices((c) => ({ ...c, [keyOf(s.st, s.sid)]: e.target.value }))} aria-label={`Access for ${s.name}`}>
                {custom && <option value="custom" disabled>Custom ({directFor(s.st, s.sid).map((g) => permissionText(g.actions)).join('; ')})</option>}
                {LEVELS.map((l) => <option key={l.key} value={l.key}>{l.label}</option>)}
              </select>
            </div>
          );
        })}
      </div>
    </section>
  );

  return (
    <>
      <PageHeader
        title="Manage Access"
        subtitle={<>Resource: <strong className="break-all text-slate-800">{data.resource.name}</strong> ({type})</>}
        actions={<Link to={type === 'file' ? `/app/file/${id}` : `/app/files/${id}`} className="btn-ghost"><Icon name="back" className="h-4 w-4" />Back</Link>}
      />

      <p className="mb-6 rounded-md bg-slate-100 px-4 py-3 text-sm text-slate-600">
        Access is denied unless it is granted. Access set on a folder is inherited by what is inside it, and the closest setting wins.
        An explicit deny always overrides a grant at the same level. You can only grant permissions you hold yourself.
      </p>

      {renderSection('Users', 'user')}
      {renderSection('Groups', 'group')}

      {inherited.length > 0 && (
        <section className="mb-6">
          <h2 className="mb-2 text-sm font-semibold text-slate-700">Inherited from parent folders (change these on the folder)</h2>
          <ul className="card divide-y divide-slate-100 text-sm">
            {inherited.map((g) => (
              <li key={g.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                <span><span className="font-medium">{g.subjectName}</span> <span className="text-xs text-slate-500">({g.subjectType}) via {g.resourceName}</span></span>
                <span className={`text-xs font-semibold ${g.effect === 'DENY' ? 'text-red-700' : 'text-slate-700'}`}>{g.effect === 'DENY' ? 'Denied: ' : ''}{permissionText(g.actions)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="sticky bottom-0 -mx-4 flex items-center justify-end gap-3 border-t border-slate-200 bg-slate-50/95 px-4 py-3 md:-mx-8 md:px-8">
        {dirty.length > 0 && <span className="text-sm text-slate-500">{dirty.length} unsaved change{dirty.length > 1 ? 's' : ''}</span>}
        <button className="btn-secondary" onClick={() => setChoices({})} disabled={saving || dirty.length === 0}>Reset</button>
        <button className="btn-primary" onClick={save} disabled={saving || dirty.length === 0}>{saving ? 'Saving…' : 'Save Permissions'}</button>
      </div>
    </>
  );
}
