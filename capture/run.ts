import { accountSummary } from '../web/tests/fixtures';
const server = Bun.serve({ port: 4599, async fetch(req) {
  const path = new URL(req.url).pathname;
  const file = Bun.file(`dist${path}`);
  return new Response(path !== '/' && await file.exists() ? file : Bun.file('dist/index.html'));
} });
const chrome = Bun.spawn(['google-chrome', '--headless=new', '--no-sandbox', '--remote-debugging-port=9333', '--hide-scrollbars', '--lang=fr-FR', 'about:blank'], { stderr: 'ignore', stdout: 'ignore' });
let target: any;
for (let i = 0; i < 60 && !target; i++) { await Bun.sleep(500); try { target = (await (await fetch('http://127.0.0.1:9333/json')).json()).find((t: any) => t.type === 'page'); } catch {} }
const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
let id = 0; const waiting = new Map<number, (v: any) => void>();
ws.onmessage = (e) => { const m = JSON.parse(String(e.data)); if (m.id) waiting.get(m.id)?.(m.result ?? m.error); else if (m.method === 'Runtime.exceptionThrown') console.log('PAGE', m.params.exceptionDetails.exception?.description?.slice(0, 300)); };
const send = (method: string, params: any = {}) => new Promise<any>((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const run = async (expression: string) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value;
const until = async (expression: string, what: string) => { for (let i = 0; i < 80; i++) { if (await run(expression)) return; await Bun.sleep(250); } console.log('MISSING', what, (await run('document.body.innerText'))?.slice(0, 600)); };
const summary = (lang: string) => ({ ...accountSummary, impersonation: null,
  user: { ...accountSummary.user, email: 'aicha@example.com', fullName: 'Aïcha Nguemo' },
  profile: { ...accountSummary.profile, email: 'aicha@example.com', fullName: 'Aïcha Nguemo', firstName: 'Aïcha', lastName: 'Nguemo', preferredLanguage: lang } });
const b64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');
const exp = Math.floor(Date.now() / 1000) + 36000;
const user = { id: accountSummary.user.id, aud: 'authenticated', role: 'authenticated', email: 'aicha@example.com', app_metadata: { provider: 'email' }, user_metadata: {}, identities: [], created_at: '2026-12-19T09:00:00Z' };
const session = { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: user.id, exp, role: 'authenticated', aal: 'aal1', session_id: user.id, amr: [] })}.c2ln`, refresh_token: 'r', token_type: 'bearer', expires_in: 36000, expires_at: exp, user };
const inject = (lang: string, asked: boolean) => `(() => {
  localStorage.setItem('sb-example-auth-token', ${JSON.stringify(JSON.stringify(session))});
  let asked = ${asked}; const real = window.fetch;
  const reply = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
  window.fetch = async (input, init) => {
    const url = decodeURIComponent(String(input instanceof Request ? input.url : input));
    if (!url.includes('example.supabase.co')) return url.startsWith('/') || url.startsWith(location.origin) ? real(input, init) : reply({}, 404);
    if (url.includes('/auth/v1/user')) return reply(${JSON.stringify(user)});
    if (url.includes('/account/summary')) return reply(${JSON.stringify(summary(lang))});
    if (url.includes('/account/deletion/status')) return reply({ exists: true, eligible: false, minimumAgeDays: 60, reRegistrationWaitDays: 90, createdAt: '2026-12-19T09:00:00Z', eligibleAt: '2027-02-17T09:00:00Z', accountAgeDays: 10, creditMicros: 4200000, outstandingDebtMicros: 0, activeServiceCount: 0, blockers: [], ...(asked ? { requestedAt: '2026-12-29T09:00:00Z', scheduledFor: '2027-02-17T09:00:00Z' } : {}) });
    return reply({ items: [], notifications: [], data: [] });
  };
})()`;
const shot = async (name: string) => { const { data } = await send('Page.captureScreenshot', { format: 'png' }); console.log(`PICTURE ${name}`); for (let i = 0; i < data.length; i += 4000) console.log(`BYTES ${data.slice(i, i + 4000)}`); };
await send('Page.enable'); await send('Runtime.enable');
for (const [size, width, height] of [['ordinateur', 1280, 900], ['telephone', 390, 844]] as const) {
  for (const lang of ['fr', 'en']) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: size === 'telephone' ? 2 : 1.5, mobile: size === 'telephone' });
    await send('Emulation.setLocaleOverride', { locale: lang }); await send('Emulation.setTimezoneOverride', { timezoneId: 'Africa/Lagos' });
    for (const asked of [false, true]) {
      const { identifier } = await send('Page.addScriptToEvaluateOnNewDocument', { source: inject(lang, asked) });
      await send('Page.navigate', { url: 'http://127.0.0.1:4599/?view=account' });
      await until(`document.querySelectorAll('.account-settings [role="tab"]').length === 7`, 'tabs');
      await run(`document.querySelectorAll('.account-settings [role="tab"]')[6].click()`);
      await until(`document.querySelector('#account-deletion .acct-actions:last-child button:not([disabled])') && document.querySelector('#account-deletion dl')`, 'status');
      await Bun.sleep(1500);
      await run(`document.querySelectorAll('#account-deletion .acct-group')[2].scrollIntoView({ block: 'end' }); window.scrollBy(0, 40)`);
      await Bun.sleep(500);
      await shot(`${size}-${lang}-${asked ? 'enregistree' : 'avant'}`);
      if (!asked) {
        await run(`[...document.querySelectorAll('#account-deletion .acct-group')[2].querySelectorAll('button')].pop().click()`);
        await until(`document.querySelector('#account-delete-confirmation')?.getBoundingClientRect().height > 0`, 'modal');
        await Bun.sleep(1200); await shot(`${size}-${lang}-fenetre`);
      }
      await send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    }
  }
}
chrome.kill(); server.stop(true); process.exit(0);
