import { PageHeader } from '../components/ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';

export default function Settings() {
  const { user, theme, setTheme } = useAuth();
  const rows = [
    ['Name', user.name],
    ['Email', user.email],
    ['Role', user.role],
    ['Groups', user.groups.map((g) => g.name).join(', ') || 'None'],
    ['Identity source', user.identitySource === 'dev' ? 'Development identity (not Cloudflare Access)' : user.identitySource],
  ];

  const options = [
    { key: 'light', label: 'Light' },
    { key: 'dark', label: 'Dark' },
    { key: 'system', label: 'System' },
  ];

  return (
    <>
      <PageHeader title="Settings" subtitle="Personalize your experience and review your account details." />

      <div className="grid gap-5 xl:grid-cols-[1.15fr_0.85fr]">
        <section className="rounded-xl border border-[#dfe5ee] bg-[#f5f7fb] p-5 shadow-[0_1px_0_rgba(15,23,42,0.02)] dark:border-[#22314d] dark:bg-[#0b1d2e]">
          <h2 className="text-[17px] font-semibold text-[#161d2d] dark:text-white">Appearance</h2>
          <p className="mt-2 text-sm text-[#676f83] dark:text-slate-400">Choose a theme for your account. Your choice is saved separately for each user on this browser.</p>

          <div className="mt-5">
            <div className="text-sm font-medium text-[#2d3748] dark:text-slate-200">Theme</div>
            <div className="mt-3 flex w-full rounded-lg border border-[#d3dbe8] bg-[#edf1f7] p-1 dark:border-[#2d3f5d] dark:bg-[#101f34]">
              {options.map((option) => {
                const selected = theme === option.key;
                return (
                  <button
                    key={option.key}
                    type="button"
                    onClick={() => setTheme(option.key)}
                    className={`flex-1 rounded-md px-3 py-2 text-sm font-medium transition-all ${selected
                      ? 'border border-[#7aa9ff] bg-[#dfeafc] text-[#1d4ed8] shadow-[inset_0_0_0_1px_rgba(95,145,255,0.18)] dark:border-[#4d8cff] dark:bg-[#172c4b] dark:text-[#dfeaff]'
                      : 'text-[#455066] hover:bg-white dark:text-slate-300 dark:hover:bg-[#172c4b]'}`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-[#dfe5ee] bg-[#f5f7fb] p-5 shadow-[0_1px_0_rgba(15,23,42,0.02)] dark:border-[#22314d] dark:bg-[#0b1d2e]">
          <h2 className="text-[17px] font-semibold text-[#161d2d] dark:text-white">Account</h2>
          <p className="mt-2 text-sm text-[#676f83] dark:text-slate-400">Your identity and access are managed by your provider and administrators.</p>
        </section>
      </div>

      <section className="mt-5 rounded-xl border border-[#dfe5ee] bg-[#f5f7fb] dark:border-[#22314d] dark:bg-[#0b1d2e]">
        <div className="border-b border-[#dfe5ee] px-5 py-3 text-[17px] font-semibold text-[#161d2d] dark:border-[#22314d] dark:text-white">Identity details</div>
        <dl>
          {rows.map(([k, v]) => (
            <div key={k} className="grid grid-cols-[1fr_2fr] border-b border-[#dfe5ee] px-5 py-3 text-sm last:border-b-0 dark:border-[#22314d]">
              <dt className="font-medium text-[#465163] dark:text-slate-300">{k}</dt>
              <dd className="text-[#1a2333] dark:text-slate-100">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <p className="mt-5 text-center text-sm text-[#687385] dark:text-slate-400">
        Your name, email and groups are managed by your administrator and the identity provider, so they cannot be edited here.
      </p>
    </>
  );
}
