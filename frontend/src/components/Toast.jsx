import { createContext, useCallback, useContext, useState } from 'react';
import Icon from './Icon.jsx';
import { errorBody, errorTitle } from '../utils/errors.js';

const ToastContext = createContext(null);
const STYLES = {
  success: 'border-green-200 text-green-800',
  error: 'border-red-200 text-red-800',
  info: 'border-slate-200 text-slate-800',
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const push = useCallback((toast) => {
    const id = crypto.randomUUID();
    setToasts((t) => [...t, { id, type: 'info', ...toast }]);
    setTimeout(() => dismiss(id), 6000);
  }, [dismiss]);

  const api = {
    success: (title, message) => push({ type: 'success', title, message }),
    error: (error, subject) => push({ type: 'error', title: errorTitle(error, subject), message: errorBody(error, subject) }),
  };

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4 sm:items-end sm:px-6" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-lg border bg-white p-3 shadow-md ${STYLES[t.type]}`}>
            <Icon name={t.type === 'success' ? 'check' : 'alert'} className="mt-0.5 h-5 w-5 shrink-0" />
            <div className="min-w-0 flex-1 text-sm">
              <p className="font-semibold">{t.title}</p>
              {t.message && <p className="mt-0.5 text-slate-600">{t.message}</p>}
            </div>
            <button onClick={() => dismiss(t.id)} className="text-slate-400 hover:text-slate-600" aria-label="Dismiss">
              <Icon name="x" className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
