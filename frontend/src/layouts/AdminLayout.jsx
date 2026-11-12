import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { useAuth } from '../context/AuthContext.jsx';

const NAV = [
  { to: '/admin', label: 'Overview', icon: 'home', end: true },
  { to: '/admin/users', label: 'Users', icon: 'users' },
  { to: '/admin/groups', label: 'Groups', icon: 'users' },
  { to: '/admin/files', label: 'Files', icon: 'file' },
  { to: '/admin/permissions', label: 'Permissions', icon: 'key' },
  { to: '/admin/logs', label: 'Access Logs', icon: 'list' },
  { to: '/admin/security', label: 'Security Events', icon: 'alert' },
  { to: '/admin/settings', label: 'Settings', icon: 'settings' },
];

const link = ({ isActive }) =>
  `flex items-center gap-3 border-l-4 px-4 py-2 text-[13px] font-medium ${isActive ? 'border-amber-400 bg-slate-800 text-white' : 'border-transparent text-slate-300 hover:bg-slate-800 hover:text-white'}`;

// Deliberately a different look from the user app: dark rail, dense tables, monospaced figures.
export default function AdminLayout() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const location = useLocation();
  useEffect(() => setOpen(false), [location.pathname]);

  const rail = (
    <nav className="flex h-full flex-col py-3" aria-label="Administration">
      <ul>{NAV.map((n) => <li key={n.to}><NavLink to={n.to} end={n.end} className={link}><Icon name={n.icon} className="h-4 w-4" />{n.label}</NavLink></li>)}</ul>
      <div className="mt-auto border-t border-slate-700 pt-2">
        <Link to="/app" className="flex items-center gap-3 px-4 py-2 text-[13px] text-slate-300 hover:text-white"><Icon name="back" className="h-4 w-4" />My files</Link>
        <button onClick={logout} className="flex w-full items-center gap-3 px-4 py-2 text-[13px] text-slate-300 hover:text-white"><Icon name="logout" className="h-4 w-4" />Logout</button>
      </div>
    </nav>
  );

  return (
    <div className="flex min-h-screen flex-col bg-slate-100">
      <header className="sticky top-0 z-30 flex h-12 items-center justify-between bg-slate-900 px-4 text-white">
        <div className="flex items-center gap-3">
          <button className="rounded p-1 hover:bg-slate-800 md:hidden" onClick={() => setOpen((o) => !o)} aria-label="Toggle navigation"><Icon name="menu" /></button>
          <Icon name="shield" className="h-5 w-5 text-amber-400" />
          <span className="text-sm font-semibold">ZeroTrustFiles</span>
          <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-900">Administration</span>
        </div>
        <span className="hidden text-xs text-slate-300 sm:block">{user.name} · {user.email}</span>
      </header>
      <div className="flex flex-1">
        <aside className="sticky top-12 hidden h-[calc(100vh-3rem)] w-52 shrink-0 bg-slate-900 md:block">{rail}</aside>
        {open && (
          <div className="fixed inset-0 top-12 z-20 md:hidden">
            <div className="absolute inset-0 bg-slate-900/50" onClick={() => setOpen(false)} />
            <aside className="relative h-full w-60 bg-slate-900">{rail}</aside>
          </div>
        )}
        <main className="min-w-0 flex-1 p-4 md:p-6"><Outlet /></main>
      </div>
    </div>
  );
}
