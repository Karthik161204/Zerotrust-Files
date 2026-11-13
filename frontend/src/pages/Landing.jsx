import { Link } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { DEV_IDENTITY } from '../services/devIdentity.js';

export default function Landing() {
  const signIn = DEV_IDENTITY ? '/signin' : '/app';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-20 max-w-5xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 ring-1 ring-blue-100">
              <Icon name="shield" className="h-4 w-4 text-blue-700" />
            </div>
            <span className="text-base font-semibold text-slate-900">ZeroTrustFiles</span>
          </div>

          <Link to={signIn} className="btn-secondary border-slate-200 bg-white px-4 py-2 text-sm text-slate-700 hover:bg-slate-50">
            Sign In
          </Link>
        </div>
      </header>

      <main className="mx-auto flex min-h-[calc(100vh-5rem)] w-full max-w-5xl flex-col justify-center px-4 py-10 sm:px-6">
        <section className="text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3 py-1.5 text-[11px] font-medium uppercase tracking-[0.18em] text-blue-700">
            <span className="h-2 w-2 rounded-full bg-blue-600" />
            Zero Trust Storage
          </div>

          <h1 className="mx-auto mt-5 max-w-3xl text-4xl font-semibold tracking-tight text-slate-900 sm:text-5xl">
            Secure file access without implicit trust.
          </h1>

          <div className="mt-7 flex justify-center">
            <Link to={signIn} className="btn-primary !rounded-lg !px-5 !py-2.5 !text-sm">
              Access Portal
            </Link>
          </div>
        </section>

        <section className="mt-10 grid gap-4 sm:grid-cols-3">
          {[
            ['Granular policy', 'Folder and file-level access rules'],
            ['Default deny', 'No match means no access'],
            ['Audit trail', 'Every decision is logged'],
          ].map(([title, text]) => (
            <div key={title} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <p className="text-sm font-semibold text-blue-700">{title}</p>
              <p className="mt-2 text-sm leading-6 text-slate-600">{text}</p>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
