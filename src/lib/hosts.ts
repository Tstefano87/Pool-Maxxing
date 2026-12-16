// Hosts listed under Firebase Authentication → Settings → Authorized domains.
// Google sign-in and links in auth emails only work from these. PR preview links
// (pool-maxxing--<channel>.web.app) aren't listed, so they get fallbacks.
const AUTH_HOSTS = ['localhost', 'pool-maxxing.web.app', 'pool-maxxing.firebaseapp.com'];
const LIVE_ORIGIN = 'https://pool-maxxing.web.app';

export const isAuthHost = (host = window.location.hostname) => AUTH_HOSTS.includes(host);

/** Where links in verification and password-reset emails send people afterwards. */
export const authContinueUrl = () => ({
  url: (isAuthHost() ? window.location.origin : LIVE_ORIGIN) + '/login',
});
