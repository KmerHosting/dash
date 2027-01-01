import { type JSX } from "solid-js";
import { Button } from "@/carbon"
import { Time } from "@/carbon/icons"
import type { CarbonIcon } from "@/carbon"

export type StatusAction = {
  label: string
  href?: string
  onClick?: () => void
  kind?: 'primary' | 'tertiary' | 'ghost'
  icon?: CarbonIcon
}

type StatusScreenProps = {
  /** Large digits behind the message: 404, 403, 500 or 503. Left out for the offline screen. */
  code?: string
  title: string
  text: string
  /** Short line in a pill under the text, for example the expected end of a maintenance. */
  meta?: string
  actions?: StatusAction[]
  /** Fills the whole screen (maintenance, application crash) instead of the page area. */
  fullPage?: boolean
  /** Brand mark shown above the title. */
  logo?: JSX.Element
  /** Shows a moving bar instead of the title, which stays for screen readers (503). */
  loading?: boolean
  /** Buttons in the top corner (503). */
  tools?: JSX.Element
  /** Link to status.kmerhosting.com in the opposite corner (503). */
  statusLink?: JSX.Element
  /** Last button of the row: opens the support pop-up. */
  support?: JSX.Element
  children?: JSX.Element
}

// One layout for every platform status screen, so a missing page, a refused access, a crash
// and a maintenance all look like parts of the same product.
export function StatusScreen(props: StatusScreenProps) {
  return (
    <section class={`kh-status${props.fullPage ? ' kh-status--page' : ''}`} aria-labelledby="kh-status-title">
      <div class="kh-status__glow" aria-hidden="true" />
      {props.code ? <p class="kh-status__code" aria-hidden="true">{props.code}</p> : null}
      {props.tools ? <div class="kh-status__tools">{props.tools}</div> : null}
      {props.statusLink}
      <div class="kh-status__body">
        {props.logo ? <div class="kh-status__logo">{props.logo}</div> : null}
        <h1 id="kh-status-title" class={props.loading ? 'cds--visually-hidden' : 'kh-status__title'}>{props.title}</h1>
        {props.loading ? <div class="kh-status__bar" aria-hidden="true" /> : null}
        <p class="kh-status__text">{props.text}</p>
        {props.meta ? <p class="kh-status__meta"><Time size={16} aria-hidden="true" />{props.meta}</p> : null}
        {props.children}
        {(props.actions ?? []).length ? (
          <div class="kh-status__actions">
            {(props.actions ?? []).map((action) => (
              <Button data-kh-track="status.on_click"
                kind={action.kind ?? 'primary'}
                href={action.href}
                onClick={action.onClick}
                renderIcon={action.icon}
              >
                {action.label}
              </Button>
            ))}
            {props.support}
          </div>
        ) : null}
      </div>
    </section>
  )
}
