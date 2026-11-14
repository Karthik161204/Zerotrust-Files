import { ErrorState, Spinner } from '../../components/ui.jsx';
import { SectionNote } from '../../components/admin/AdminUI.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { api } from '../../services/api.js';
import { formatBytes } from '../../utils/format.js';
import AdminHeader from './AdminHeader.jsx';

const yesNo = (v) => (v ? 'Yes' : 'No');

function Card({ title, rows, note }) {
  return (
    <section className="border border-slate-200 bg-white">
      <h2 className="border-b border-slate-200 bg-slate-100 px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-600">{title}</h2>
      <dl className="divide-y divide-slate-100 text-[13px]">
        {rows.map(([k, v]) => <div key={k} className="flex justify-between gap-4 px-3 py-2"><dt className="text-slate-500">{k}</dt><dd className="text-right font-medium">{v}</dd></div>)}
      </dl>
      {note && <p className="border-t border-slate-100 px-3 py-2 text-xs text-slate-500">{note}</p>}
    </section>
  );
}

export default function AdminSettings() {
  const { data: s, error, reload } = useFetch(() => api.admin.settings(), []);
  if (error) return <ErrorState error={error} subject="settings" onRetry={reload} />;
  if (!s) return <Spinner />;

  return (
    <>
      <AdminHeader title="Settings" subtitle="Read-only view of how this deployment is configured." />
      <SectionNote>Settings come from environment variables on the server. Secret values are never shown, only whether they are set.</SectionNote>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Identity" rows={[
          ['Source', s.identity.source === 'development' ? 'Development identity (not Cloudflare Access)' : s.identity.source === 'cloudflare-access' ? 'Cloudflare Access' : 'None'],
          ['Cloudflare Access enabled', yesNo(s.identity.cloudflareAccessEnabled)],
          ['Team domain configured', yesNo(s.identity.teamDomainConfigured)],
          ['Audience (AUD) configured', yesNo(s.identity.audienceConfigured)],
        ]} note="Cloudflare Access verification is an integration point and is not implemented in this application yet." />
        <Card title="Storage" rows={[
          ['Provider', s.storage.provider === 'local-dev' ? 'Local development storage (not R2)' : s.storage.provider],
          ['R2 bucket configured', yesNo(s.storage.r2BucketConfigured)],
          ['Maximum upload', formatBytes(s.storage.maxUploadBytes)],
        ]} />
        <Card title="Downloads" rows={[
          ['Mechanism', s.downloads.mechanism === 'dev-local' ? 'Development (issued by this app)' : s.downloads.mechanism],
          ['Request lifetime', `${s.downloads.ttlSeconds} seconds`],
          ['Worker URL configured', yesNo(s.worker.urlConfigured)],
        ]} note="The Cloudflare Worker download flow is an integration point and is not implemented in this application yet." />
        <Card title="Environment" rows={[['Mode', s.environment]]} />
      </div>
    </>
  );
}
