import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { useAuth } from '../context/AuthContext.jsx';

const NAV = [
  { to: '/app', label: 'Dashboard', icon: 'home', end: true },
  { to: '/app/files', label: 'My Files', icon: 'folder' },
  { to: '/app/shared', label: 'Shared With Me', icon: 'users' },
  { to: '/app/recent', label: 'Recent Files', icon: 'clock' },
  { to: '/app/activity', label: 'Activity', icon: 'activity' },
  { to: '/app/settings', label: 'Settings', icon: 'settings' },
];

const linkClass = ({ isActive }) =>
  `flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium ${isActive ? 'bg-[#e9e5f8] text-[#3a3c6c] dark:bg-[#202a49] dark:text-[#e5e7ff]' : 'text-[#5b6478] hover:bg-[#f1f4f9] dark:text-slate-300 dark:hover:bg-slate-800'}`;

export default function AppLayout() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const location = useLocation();
  useEffect(() => setOpen(false), [location.pathname]);

  const nav = (
    <nav className="flex h-full flex-col p-3" aria-label="Main">
      <div className="px-3 pb-2 pt-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6b7280] dark:text-slate-400">Workspace</div>
      <ul className="space-y-1">
        {NAV.map((n) => (
          <li key={n.to}><NavLink to={n.to} end={n.end} className={linkClass}><Icon name={n.icon} className="h-[18px] w-[18px]" />{n.label}</NavLink></li>
        ))}
      </ul>
      <div className="mt-auto" />
      {user.role === 'admin' && (
        <NavLink to="/admin" className={linkClass}><Icon name="shield" className="h-[18px] w-[18px]" />Administration</NavLink>
      )}
      <button onClick={logout} className="flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-[#5b6478] hover:bg-[#f1f4f9] dark:text-slate-300 dark:hover:bg-slate-800">
        <Icon name="logout" className="h-[18px] w-[18px]" />Logout
      </button>
    </nav>
  );

  return (
    <div className="flex min-h-screen flex-col bg-[#eef3f9] text-slate-800 dark:bg-[#041426] dark:text-slate-200">
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-[#dfe5ee] bg-[#f8fafc] px-4 dark:border-[#1c2d46] dark:bg-[#071a2b]">
        <div className="flex items-center gap-2">
          <button className="btn-ghost !p-1.5 md:hidden" onClick={() => setOpen((o) => !o)} aria-label="Toggle navigation"><Icon name="menu" /></button>
          <NavLink to="/app" className="flex items-center gap-2 font-semibold text-[#1b2333] dark:text-white">
            <span className="flex h-6 w-6 items-center justify-center rounded-full border border-[#d7d9e8] bg-white text-[11px] text-[#5b6478] shadow-sm dark:border-[#2c3a54] dark:bg-[#0e2237] dark:text-[#dfe9ff]">
              <Icon name="shield" className="h-3.5 w-3.5" />
            </span>
            <span className="text-[15px] tracking-[-0.02em]">ZeroTrustFiles</span>
          </NavLink>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <span className="hidden text-right sm:block">
            <span className="block text-[13px] font-medium text-[#1b2333] dark:text-white">{user.name}</span>
            <span className="block text-[11px] text-[#7b8396] dark:text-slate-400">{user.groups.map((g) => g.name).join(', ') || 'No groups'}</span>
          </span>
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#5f6ae3] text-[13px] font-semibold text-white shadow-sm" title={user.email}>
            {user.name.charAt(0).toUpperCase()}
          </span>
        </div>
      </header>

      <div className="flex flex-1">
        <aside className="sticky top-16 hidden h-[calc(100vh-4rem)] w-56 shrink-0 border-r border-[#dfe5ee] bg-[#f8fafc] dark:border-[#1c2d46] dark:bg-[#071a2b] md:block">{nav}</aside>
        {open && (
          <div className="fixed inset-0 top-16 z-20 md:hidden">
            <div className="absolute inset-0 bg-slate-900/30" onClick={() => setOpen(false)} />
            <aside className="relative h-full w-64 border-r border-[#dfe5ee] bg-[#f8fafc] dark:border-[#1c2d46] dark:bg-[#071a2b]">{nav}</aside>
          </div>
        )}
        <main className="min-w-0 flex-1 px-4 py-6 md:px-8"><div className="mx-auto max-w-5xl"><Outlet /></div></main>
      </div>
    </div>
  );
}
