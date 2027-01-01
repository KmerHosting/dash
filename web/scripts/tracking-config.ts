// What scripts/audit-tracking.ts checks in this app.
import { read } from './audit-lib';

/** The `key: "route"` lines of a list in lib/usage.ts, read as text: that file only runs in a browser. */
function routesOf(name: string): Record<string, string | null> {
  const body = read('src/lib/usage.ts').split(`export const ${name}`)[1]?.split('\n};')[0] ?? '';
  return Object.fromEntries([...body.matchAll(/^ {2}"?([^\s":]+)"?: (?:"([^"]+)"|null),$/gm)].map((match) => [match[1], match[2] ?? null]));
}

export const APP = {
  surface: 'dashboard',
  /** The components themselves pass the key of their caller on. */
  skip: [/^src\/carbon\//, /components\/next-link\.tsx$/],
  controls: new Set(('button a summary select Button IconButton CopyButton Link NextLink Tab Select Toggle Checkbox Dropdown ComboBox HeaderGlobalAction Switch Modal ComposedModal '
    + 'ActionableNotification OverflowMenu OverflowMenuItem HeaderName BreadcrumbItem HeaderMenuButton SkipToContent SideNavLink SideNavMenuItem SideNavMenu ClickableTile '
    + 'FileUploaderButton RadioTile DismissibleTag ContainedListItem AccordionItem CodeSnippet').split(' ')),
  routes: {
    ...routesOf('VIEW_ROUTES'),
    'service:*': 'service.info', 'account-service:*': 'service.detail', 'tool:*': 'developer.tool', 'custom:*': 'services.custom',
    ...routesOf('PATH_ROUTES'),
    'every other address (payment links, authorization, passwords, invitations, support access)': null,
  } as Record<string, string | null>,
  events: {
    page_view: 'a screen is shown',
    control_activate: 'a control of the list below is used',
    plan_select: 'a plan is chosen in the price list (public plan code, period)',
    checkout_step: 'order form opened, sign-in asked, order accepted',
    checkout_error: 'order refused, with one of twelve fixed words',
    upgrade_offer_seen: 'a suggestion of a larger hosting plan is shown (what is missing)',
    upgrade_offer_open: 'its plans are compared',
    upgrade_result: 'the plan change or the extra storage ended: done, refused, cancelled',
  },
};
