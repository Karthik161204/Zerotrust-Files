import { Navigate, Route, Routes } from 'react-router-dom';
import { ErrorState, Spinner } from './components/ui.jsx';
import { useAuth } from './context/AuthContext.jsx';
import AdminLayout from './layouts/AdminLayout.jsx';
import AppLayout from './layouts/AppLayout.jsx';
import Activity from './pages/Activity.jsx';
import AdminSettings from './pages/admin/AdminSettings.jsx';
import AdminFiles from './pages/admin/Files.jsx';
import AdminGroups from './pages/admin/Groups.jsx';
import AdminLogs from './pages/admin/Logs.jsx';
import AdminOverview from './pages/admin/Overview.jsx';
import AdminPermissions from './pages/admin/Permissions.jsx';
import AdminSecurity from './pages/admin/Security.jsx';
import AdminUsers from './pages/admin/Users.jsx';
import Dashboard from './pages/Dashboard.jsx';
import DevSignIn from './pages/DevSignIn.jsx';
import FileDetails from './pages/FileDetails.jsx';
import FileManager from './pages/FileManager.jsx';
import { RecentFiles, SharedWithMe } from './pages/FileListPage.jsx';
import Landing from './pages/Landing.jsx';
import ManageAccess from './pages/ManageAccess.jsx';
import NotFound from './pages/NotFound.jsx';
import Settings from './pages/Settings.jsx';
import { DEV_IDENTITY } from './services/devIdentity.js';

function Notice({ title, children, action }) {
  return (
    <div className="mx-auto max-w-md px-4 py-24 text-center">
      <h1 className="text-xl font-semibold">{title}</h1>
      <p className="mt-2 text-sm text-slate-600">{children}</p>
      {action}
    </div>
  );
}

/**
 * Everything under /app needs an identity from the backend. This only decides what to SHOW;
 * the backend still authorizes every request on its own.
 */
function RequireIdentity({ children }) {
  const { status, error, refresh, logout } = useAuth();
  if (status === 'loading') return <Spinner />;
  if (status === 'unauthenticated') {
    return DEV_IDENTITY
      ? <Navigate to="/signin" replace />
      : <Notice title="Not Signed In">You need to sign in to use ZeroTrustFiles. Your organization's sign-in should appear automatically; try reloading the page.</Notice>;
  }
  if (status === 'forbidden') {
    return (
      <Notice
        title="Access Not Granted"
        action={<button className="btn-secondary mt-6" onClick={logout}>Sign out</button>}
      >
        {error?.message || 'You are signed in, but you have not been granted access to this application.'}
      </Notice>
    );
  }
  if (status === 'error') {
    return <Notice title="Something Went Wrong" action={<button className="btn-secondary mt-6" onClick={refresh}>Try again</button>}>{error?.message}</Notice>;
  }
  return children;
}

/** UI hint only: the backend independently refuses every /api/admin call from non-admins (and records it). */
function RequireAdminRole({ children }) {
  const { user } = useAuth();
  if (user.role === 'admin') return children;
  return (
    <div className="p-8">
      <ErrorState recorded={false} subject="page" error={{ code: 'FORBIDDEN', message: 'Administrator access is required.' }} />
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/signin" element={<DevSignIn />} />
      <Route path="/app" element={<RequireIdentity><AppLayout /></RequireIdentity>}>
        <Route index element={<Dashboard />} />
        <Route path="files" element={<FileManager />} />
        <Route path="files/:folderId" element={<FileManager />} />
        <Route path="shared" element={<SharedWithMe />} />
        <Route path="recent" element={<RecentFiles />} />
        <Route path="activity" element={<Activity />} />
        <Route path="settings" element={<Settings />} />
        <Route path="file/:id" element={<FileDetails />} />
        <Route path="access/:type/:id" element={<ManageAccess />} />
        <Route path="*" element={<NotFound />} />
      </Route>
      <Route path="/admin" element={<RequireIdentity><RequireAdminRole><AdminLayout /></RequireAdminRole></RequireIdentity>}>
        <Route index element={<AdminOverview />} />
        <Route path="users" element={<AdminUsers />} />
        <Route path="groups" element={<AdminGroups />} />
        <Route path="files" element={<AdminFiles />} />
        <Route path="permissions" element={<AdminPermissions />} />
        <Route path="logs" element={<AdminLogs />} />
        <Route path="security" element={<AdminSecurity />} />
        <Route path="settings" element={<AdminSettings />} />
        <Route path="*" element={<NotFound />} />
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
