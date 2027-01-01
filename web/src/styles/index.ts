// Global stylesheets, in the order of the Next.js root layout (src/app/layout.tsx of KmerHosting/dash).
import '@fontsource-variable/google-sans-flex';
import '@fontsource/roboto-mono/400.css';
import '@fontsource/roboto-mono/500.css';
import 'flag-icons/css/flag-icons.min.css';
import './globals.scss';
import './language-menu.scss';
import './dash-alignment.scss';
import './dash-cleanup.scss';
import './auth-refinements.scss';
import './charge-approval.scss';
import './forum-gate.scss';
import './step-card.scss';
import './invitation.scss';
import './auth-modern.scss';
import './smooth-ui.scss';
import './status-screens.css';
// Loaded after every other stylesheet: it sets the final look of panels and navigation.
import './dash-feel.scss';
// Promotional banner set from the admin console (components/promo-banner.tsx).
import './promo-banner.scss';
// Language suggestion card (components/language-suggestion.tsx).
import './language-suggestion.scss';
// Privacy card and settings (components/privacy-choices.tsx).
import './privacy.scss';
// Rounded hovers, outlined fields, themed sidebar, Google fonts, litePanel skeletons.
import './dash-refine.scss';
// Order pages without an account.
import './guest-order.scss';
// Account page: settings, sessions, personal data, deletion.
import './account.scss';
// No focus outline after a mouse click (keyboard focus keeps its ring). Only the density layer, which
// touches no focus styles, comes after it.
import './no-click-focus.scss';
// Compact density layer; inactive unless <html data-density="compact"> (see the file header).
import './dash-density.scss';
