import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import { accountSummary } from './fixtures';

const session = { access_token: 'member-session', user: { id: 'me', email: 'me@example.com' } };
let signedIn = true;
vi.mock('@/lib/supabase-browser', () => ({
  storedSession: () => 'current',
  currentSupabaseSession: async () => session,
  currentSupabaseAccessToken: async () => session.access_token,
  supabaseBrowser: {
    auth: {
      getClaims: async () => ({ data: signedIn ? { claims: { sub: 'me' } } : null, error: null }),
      getSession: async () => ({ data: { session: null }, error: null }),
      getUserIdentities: async () => ({ data: { identities: [] }, error: null }),
      signOut: async () => ({ error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }),
      mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: { nextLevel: 'aal1', currentLevel: 'aal1' }, error: null }), listFactors: async () => ({ data: { all: [], totp: [] }, error: null }) },
    },
    removeChannel: async () => 'ok',
  },
}));

import { App } from '@/app/app';
import { dashAuth, dashTeam, partnerProgramAccount } from '@/lib/dash-auth-api';
import { setUiLocale } from '@/lib/ui-i18n';
import { may, mayView, memberAccount, memberHeaders, PERMISSIONS, reloadMemberAccount, roleOf, ROLES } from '@/lib/member-account';

const OWNER = '11111111-1111-4111-8111-111111111111';
const key = 'kmerhosting_dash_member_account';
type Call = { url: string; account: string | null; body: Record<string, unknown> };
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const invitation = { id: 'inv-1', account: { id: OWNER, name: 'Ngo SARL', email: 'owner@example.com' }, role: 'technical', permissions: [...ROLES.technical], expiresAt: '2027-01-05T00:00:00Z' };

describe('team', { timeout: 60_000 }, () => {
  let calls: Call[] = [];
  let answers: Record<string, () => Response> = {};
  let dispose: (() => void) | undefined;
  let assign: ReturnType<typeof vi.spyOn>;

  const enter = (permissions: readonly string[]) => {
    window.sessionStorage.setItem(key, JSON.stringify({ id: OWNER, name: 'Ngo SARL', email: 'owner@example.com', permissions }));
    reloadMemberAccount();
    answers['?path=%2Faccount%2Fsummary'] = () => reply({ ...accountSummary, impersonation: null, member: { id: 'me', email: 'me@example.com', fullName: 'Obi Eze', permissions, role: roleOf(permissions) } });
  };
  const open = (path: string) => {
    window.history.replaceState(null, '', path);
    const root = document.createElement('div');
    document.body.append(root);
    dispose = render(() => <App />, root);
  };
  const text = () => document.body.textContent || '';
  const shown = (value: string) => vi.waitFor(() => expect(text()).toContain(value), { timeout: 40_000 });
  const button = (label: string) => [...document.querySelectorAll<HTMLElement>('button, a')].find((element) => element.textContent?.trim() === label);
  const called = (end: string) => calls.filter((call) => call.url.endsWith(end));

  beforeEach(() => {
    signedIn = true;
    calls = [];
    answers = {
      '?path=%2Faccount%2Fsummary': () => reply({ ...accountSummary, impersonation: null }),
      'dashboard-team/overview': () => reply({ accounts: [], invitations: [] }),
    };
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      calls.push({ url, account: new Headers(init?.headers).get('x-kmerhosting-account'), body: typeof init?.body === 'string' ? JSON.parse(init.body) : {} });
      const answer = Object.entries(answers).find(([end]) => url.endsWith(end))?.[1];
      return answer ? answer() : reply({ error: { code: 'not_ready', message: 'offline' } }, 409);
    }));
    assign = vi.spyOn(window.location, 'assign').mockImplementation(() => undefined);
    window.sessionStorage.clear();
    reloadMemberAccount();
  });
  afterEach(() => {
    dispose?.();
    dispose = undefined;
    document.body.innerHTML = '';
    window.localStorage.clear();
    window.sessionStorage.clear();
    reloadMemberAccount();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('knows roles, permissions and views', () => {
    expect(roleOf(ROLES.billing)).toBe('billing');
    expect(roleOf(['services.view', 'support'])).toBe('custom');
    expect([may('billing.spend'), mayView('account-security'), memberHeaders('dashboard-stripe', '/methods')]).toEqual([true, true, {}]);
    enter(ROLES.viewer);
    expect(PERMISSIONS.filter((permission) => may(permission))).toEqual(['services.view']);
    expect(['services', 'lxc-services', 'account-service:service:1', 'pricing-lxc'].every(mayView)).toBe(true);
    for (const view of ['account', 'account-security', 'keys', 'referral', 'free-vps', 'pricing-free-hosting', 'notifications', 'credit', 'support-requests', 'team', 'constructor', 'some-new-view']) expect(mayView(view), view).toBe(false);
  });

  it('sends the account with its calls, never with personal ones, and refuses what is not for members', async () => {
    enter(PERMISSIONS);
    answers['/account/support/list'] = () => reply({ tickets: [] });
    answers['/authorize'] = () => reply({});
    await dashAuth('/account/support/list', {});
    await dashTeam('/overview');
    await dashAuth('/oauth/authorize', {});
    expect(calls.map((call) => call.account)).toEqual([OWNER, null, null]);
    calls = [];
    await expect(dashAuth('/account/stripe/methods', {})).rejects.toMatchObject({ code: 'member_route_not_allowed' });
    await expect(partnerProgramAccount({ action: 'account_agreements' })).resolves.toBeNull();
    expect(calls).toEqual([]);
  });

  it('goes back to the own account when the access ended', async () => {
    enter(ROLES.viewer);
    answers['/account/support/list'] = () => reply({ error: { code: 'member_access_ended', message: 'x' } }, 403);
    await expect(dashAuth('/account/support/list', {})).rejects.toMatchObject({ code: 'member_access_ended' });
    expect(memberAccount()).toBeNull();
    expect(window.sessionStorage.getItem(key)).toBeNull();
    expect(assign).toHaveBeenCalledWith('/');
    open('/');
    await shown('Your access to the account of Ngo SARL has ended');
  });

  it('shows a member whose account it is and only their pages', async () => {
    enter(ROLES.viewer);
    open('/?view=account-security');
    await shown('You are working on the account of Ngo SARL');
    await vi.waitFor(() => expect(document.querySelector('#dash-side-nav')?.textContent).toContain('My services'));
    const menu = document.querySelector('#dash-side-nav')!.textContent!;
    for (const label of ['Security', 'API keys', 'Referral program', 'Credit and payments', 'Support requests', 'Free VPS Server', 'Team']) expect(menu).not.toContain(label);
    expect(document.querySelector('.portal-create-action')).toBeNull();
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(called('?path=%2Faccount%2Fanalysis')).toEqual([]);
    expect(calls.filter((call) => /partner-program|review-invite|profile\/update|sessions/.test(call.url))).toEqual([]);
    expect(called('?path=%2Faccount%2Fsummary').every((call) => call.account === OWNER)).toBe(true);
    button('Back to my account')!.click();
    expect(memberAccount()).toBeNull();
  });

  it('invites a person with a role', async () => {
    answers['dashboard-team/members'] = () => reply({ limit: 10, members: [{ id: 'm1', name: 'Obi Eze', email: 'obi@example.com', role: 'viewer', permissions: ['services.view'], since: '2026-12-01', canChange: true }], invitations: [] });
    answers['dashboard-team/invite'] = () => reply({ emailSent: true });
    open('/?view=team');
    await shown('obi@example.com');
    expect(text()).toContain('1 of 10 places used');
    button('Invite a person')!.click();
    const email = await vi.waitFor(() => { const input = document.querySelector<HTMLInputElement>('#team-invite-email'); expect(input).not.toBeNull(); return input!; });
    email.value = ' New@example.com ';
    for (const type of ['input', 'change']) email.dispatchEvent(new Event(type, { bubbles: true }));
    const role = document.querySelector<HTMLSelectElement>('#team-role')!;
    role.value = 'technical';
    role.dispatchEvent(new Event('change', { bubbles: true }));
    await shown('Give this only to people you trust');
    expect(text()).not.toContain('No spending limit');
    await vi.waitFor(() => expect((button('Send invitation') as HTMLButtonElement).disabled).toBe(false));
    button('Send invitation')!.click();
    await vi.waitFor(() => expect(called('dashboard-team/invite')).toHaveLength(1));
    expect(called('dashboard-team/invite')[0].body).toMatchObject({ email: 'New@example.com', permissions: [...ROLES.technical] });
    await shown('Invitation sent to New@example.com');
  });

  it('offers one way to invite when nobody else is on the account', async () => {
    answers['dashboard-team/members'] = () => reply({ limit: 10, members: [], invitations: [] });
    open('/?view=team');
    await shown('Give other people access to this account, with the permissions you choose.');
    const invite = [...document.querySelectorAll('.team-view button')].filter((element) => element.textContent?.trim() === 'Invite a person');
    expect(invite).toHaveLength(1);
    expect(text()).not.toContain('places used');
  });

  it('answers an invitation from the overview', async () => {
    answers['dashboard-team/overview'] = () => reply({ accounts: [], invitations: [invitation] });
    answers['dashboard-team/invitations/accept'] = () => reply({ account: { ...invitation.account, permissions: invitation.permissions } });
    open('/');
    await shown('Invitation to the account of Ngo SARL');
    button('Accept')!.click();
    await vi.waitFor(() => expect(memberAccount()?.id).toBe(OWNER));
    expect(called('dashboard-team/invitations/accept')[0].body).toEqual({ invitationId: 'inv-1' });
    expect(assign).toHaveBeenCalledWith('/');
  });

  it('opens the link of the email', async () => {
    answers['dashboard-team/invitations/view'] = () => reply({ invitation });
    open('/team-invitation/?token=abc');
    await shown('Invitation to the account of Ngo SARL');
    expect(text()).toContain('Open passwords, control panels and terminals');
    expect(text()).not.toContain('Order and renew with the account credit');
    expect(called('dashboard-team/invitations/view')[0].body).toEqual({ token: 'abc' });
    dispose?.();
    document.body.innerHTML = '';
    answers['dashboard-team/invitations/view'] = () => reply({ error: { code: 'invitation_other_address', message: 'x', details: { email: 'p***@example.com' } } }, 403);
    open('/team-invitation/?token=abc');
    await shown('This invitation was sent to p***@example.com. Sign in with that address.');
    expect(text()).toContain('Signed in as me@example.com');
    expect(button('Use another account')).toBeDefined();
  });

  const invalid = () => reply({ error: { code: 'invitation_not_found', message: 'x' } }, 404);

  it('asks to sign in before anything is read', async () => {
    signedIn = false;
    open('/team-invitation/?token=abc');
    await shown('You are invited to a KmerHosting account');
    expect(button('Sign in')!.getAttribute('href')).toBe('/login/?return_to=%2Fteam-invitation%2F%3Ftoken%3Dabc');
    expect(button('Create an account')!.getAttribute('href')).toBe('/register/?return_to=%2Fteam-invitation%2F%3Ftoken%3Dabc');
    expect(called('dashboard-team/invitations/view')).toEqual([]);
  });

  it('opens the invitation sent again when the link is an older one', async () => {
    answers['dashboard-team/invitations/view'] = invalid;
    answers['dashboard-team/overview'] = () => reply({ accounts: [], invitations: [invitation] });
    answers['dashboard-team/invitations/decline'] = () => reply({ ok: true });
    open('/team-invitation/?token=old');
    await shown('Invitation to the account of Ngo SARL');
    button('Decline')!.click();
    await shown('Invitation declined');
    expect(called('dashboard-team/invitations/decline')[0].body).toEqual({ invitationId: 'inv-1' });
  });

  it('shows the accounts already open to the person when the link does not work', async () => {
    answers['dashboard-team/invitations/view'] = invalid;
    answers['dashboard-team/overview'] = () => reply({ accounts: [{ ...invitation.account, role: 'viewer', permissions: ['services.view'] }], invitations: [] });
    open('/team-invitation/?token=used');
    await shown('This invitation is not valid');
    expect(text()).toContain('Accounts you work on');
    button('Open')!.click();
    expect(memberAccount()?.id).toBe(OWNER);
  });

  it('speaks the language of the visitor', async () => {
    signedIn = false;
    const language = (locale: string) => window.dispatchEvent(new CustomEvent('kmerhosting:language-change', { detail: locale }));
    language('fr');
    // As on a first visit: the text tables start in English, whatever the browser asks for.
    setUiLocale('en');
    open('/team-invitation/?token=abc');
    await shown('Vous êtes invité à un compte KmerHosting');
    language('en');
  });
});
