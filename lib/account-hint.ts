// Is somebody signed in? Known before anything has loaded, so a bar never shows „Start for free“ first
// and swaps it for the account a moment later. Clerk keeps the time of the last sign-in in a cookie
// that scripts may read (`__client_uat`, also with the instance's suffix); it is 0 or missing when
// signed out. It decides only which half of the bar is drawn: who it is and what they may do is always
// asked on the server (components/cream/account-store.ts, /api/account).
const COOKIE = '(?:^|;\\s*)__client_uat(?:_[\\w-]+)?=([1-9]\\d*)'

/** Run while <head> is parsed (app/layout.tsx): marks <html data-account="in">. */
export const ACCOUNT_SCRIPT = `(function(){if(/${COOKIE}/.test(document.cookie))document.documentElement.setAttribute('data-account','in')})()`

/** When the browser's account last signed in or out; null = signed out. Changes with every sign-in. */
export const signedInAt = (cookies: string): string | null => new RegExp(COOKIE).exec(cookies)?.[1] ?? null
