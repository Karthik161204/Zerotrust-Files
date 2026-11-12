import { useEffect, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import { errorBody, errorTitle } from '../utils/errors.js';
import { permissionText } from '../utils/format.js';

export function Spinner({ label = 'Loading…' }) {
  return (
    <div className="flex items-center justify-center gap-3 py-16 text-sm text-slate-500" role="status">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-slate-300 border-t-blue-700" />
      {label}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h1 className="truncate text-xl font-semibold text-slate-900 dark:text-slate-100">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({ icon = 'folder', title, children }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <span className="mb-3 rounded-full bg-slate-100 p-3 text-slate-500"><Icon name={icon} className="h-6 w-6" /></span>
      <p className="font-medium text-slate-800">{title}</p>
      {children && <p className="mt-1 max-w-sm text-sm text-slate-500">{children}</p>}
    </div>
  );
}

/** Full-width error panel. Uses the product wording for denied / missing / expired. */
export function ErrorState({ error, subject = 'resource', onRetry, recorded = true }) {
  const denied = error?.code === 'FORBIDDEN';
  return (
    <div className="card mx-auto max-w-lg px-6 py-10 text-center">
      <span className={`mx-auto mb-3 inline-flex rounded-full p-3 ${denied ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700'}`}>
        <Icon name={denied ? 'lock' : 'alert'} className="h-6 w-6" />
      </span>
      <h2 className="text-lg font-semibold">{errorTitle(error, subject)}</h2>
      <p className="mt-2 text-sm text-slate-600">{errorBody(error, subject)}</p>
      {denied && recorded && <p className="mt-2 text-xs text-slate-500">This attempt has been recorded in the access history.</p>}
      {onRetry && error?.code !== 'FORBIDDEN' && <button className="btn-secondary mt-5" onClick={onRetry}>Try again</button>}
    </div>
  );
}

export function Modal({ title, onClose, children, footer, wide = false }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-900/40 p-0 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className={`flex max-h-[90vh] w-full flex-col rounded-t-xl bg-white shadow-xl sm:rounded-xl ${wide ? 'sm:max-w-xl' : 'sm:max-w-md'}`}>
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <h2 className="font-semibold">{title}</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600" aria-label="Close"><Icon name="x" /></button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

const RESULT = {
  SUCCESS: ['bg-green-50 text-green-700 ring-green-600/20', 'check', 'Success'],
  DENIED: ['bg-red-50 text-red-700 ring-red-600/20', 'x', 'Denied'],
  FAILED: ['bg-amber-50 text-amber-800 ring-amber-600/20', 'alert', 'Failed'],
};

export function ResultBadge({ result }) {
  const [cls, icon, label] = RESULT[result] || RESULT.FAILED;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${cls}`}>
      <Icon name={icon} className="h-3 w-3" strokeWidth={2.5} />{label}
    </span>
  );
}

export function PermissionBadges({ actions }) {
  if (!actions?.length) return <span className="text-slate-400">—</span>;
  return (
    <span className="flex flex-wrap gap-1">
      {actions.map((a) => (
        <span key={a} className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-700">{permissionText([a])}</span>
      ))}
    </span>
  );
}

/** Kebab menu. Only the items you pass are shown, so the UI never offers an action the user lacks. */
export function RowMenu({ items }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => !ref.current?.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button className="btn-ghost !p-1.5" onClick={() => setOpen((o) => !o)} aria-label="More actions" aria-expanded={open}>
        <Icon name="more" className="h-4 w-4" />
      </button>
      {open && (
        <ul className="absolute right-0 z-20 mt-1 w-48 overflow-hidden rounded-md border border-slate-200 bg-white py-1 text-sm shadow-lg">
          {items.map((it) => (
            <li key={it.label}>
              <button
                className={`flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-slate-50 ${it.danger ? 'text-red-700' : 'text-slate-700'}`}
                onClick={() => { setOpen(false); it.onClick(); }}
              >
                <Icon name={it.icon} className="h-4 w-4" />{it.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
