// DEVELOPMENT ONLY. Remembers which seeded user the developer is acting as, per browser tab.
// This is not authentication: the backend ignores it unless DEV_IDENTITY_ENABLED=true, and it
// refuses to start with that flag in production. With Cloudflare Access, none of this is used.
const KEY = 'ztf.dev.email';

export const DEV_IDENTITY = import.meta.env.VITE_DEV_IDENTITY === 'true';
export const getDevEmail = () => (DEV_IDENTITY ? sessionStorage.getItem(KEY) : null);
export const setDevEmail = (email) => sessionStorage.setItem(KEY, email);
export const clearDevEmail = () => sessionStorage.removeItem(KEY);
