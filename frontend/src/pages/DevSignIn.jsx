import { useNavigate } from 'react-router-dom';
import { Link } from 'react-router-dom';
import { Spinner } from '../components/ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useFetch } from '../hooks/useFetch.js';
import { api } from '../services/api.js';
import { DEV_IDENTITY, setDevEmail } from '../services/devIdentity.js';

/**
 * DEVELOPMENT sign-in. It only chooses which seeded user the backend's dev identity header carries.
 * It is NOT Cloudflare Access and not SSO. Production sign-in happens at Cloudflare Access, before this app loads.
 */
export default function DevSignIn() {
  const navigate = useNavigate();
  const { refresh } = useAuth();
  const { data, error, loading, reload } = useFetch(() => (DEV_IDENTITY ? api.devUsers() : Promise.resolve([])), []);

  const choose = async (email) => {
    setDevEmail(email);
    await refresh();
    navigate('/app');
  };

  return (
    <div className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-4 py-10">
      <h1 className="text-xl font-semibold">Development sign-in</h1>
      <p className="mt-2 text-sm text-slate-600">
        Choose a demo user. This is a development-only identity switcher, not Cloudflare Access.
        In production, identity comes from Cloudflare Access.
      </p>

      {!DEV_IDENTITY && <p className="mt-6 rounded-md bg-amber-50 p-3 text-sm text-amber-800">The development identity switcher is disabled in this build.</p>}
      {DEV_IDENTITY && loading && <Spinner />}
      {DEV_IDENTITY && error && (
        <div className="mt-6 rounded-md bg-red-50 p-3 text-sm text-red-700">
          {error.message} <button className="underline" onClick={reload}>Retry</button>
          <p className="mt-1 text-xs">Is the backend running with DEV_IDENTITY_ENABLED=true and the database seeded?</p>
        </div>
      )}
      <ul className="mt-6 space-y-3">
        {(data || []).map((u) => (
          <li key={u.email}>
            <button onClick={() => choose(u.email)} className="card flex w-full items-center justify-between p-4 text-left hover:border-blue-600">
              <span>
                <span className="block font-medium">{u.name}</span>
                <span className="block text-sm text-slate-500">{u.email}</span>
              </span>
              <span className="text-right text-xs text-slate-500">
                {u.groups.join(', ') || 'No groups'}
                {u.role === 'admin' && <span className="mt-1 block font-medium text-slate-700">Admin role</span>}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <Link to="/" className="mt-8 text-sm text-slate-500 hover:text-slate-800">← Back to home</Link>
    </div>
  );
}
