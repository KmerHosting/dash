// Promotional banner at the top of the page. The campaign (label, message, percentage, dates,
// button) comes from the admin console through the dashboard-site-campaigns function, so a new
// offer needs no code change. Same component in the website and the LXC platform.
// One slim line; the text scrolls only when it does not fit.
import { createSignal, createEffect, on, onCleanup, onMount, type Accessor } from "solid-js";
import { createRef } from "@/lib/solid-ref";
import { createClientNav } from "@/lib/client-nav";
import { Button, IconButton } from "@/carbon"
import { Checkmark, ChevronRight, Close, Copy } from "@/carbon/icons"

type Surface = 'dash' | 'website' | 'lxc'

export type SiteCampaign = {
  id: string
  label: string
  purpose: 'topup_bonus' | 'promo_code' | 'announcement'
  percent: number | null
  minTopupMicros: number | null
  promoCode: string | null
  message: { en: string; fr: string }
  actionLabel: { en: string | null; fr: string | null }
  actionUrl: string | null
  startsAt: string
  endsAt: string
}

const CAMPAIGNS_URL = `${(process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://igihzeyfgwhnuiflamvn.supabase.co').replace(/\/+$/, '')}/functions/v1/dashboard-site-campaigns`
const DASH_URL = 'https://dash.kmerhosting.com/'
const HIDDEN_KEY = (id: string) => `kh-campaign-hidden:${id}`

const ui = {
  en: { action: 'Get the offer', copy: 'Copy code', copied: 'Copied', copyLabel: (code: string) => `Copy the code ${code}`, close: (label: string) => `Hide the ${label} banner` },
  fr: { action: 'Profiter de l’offre', copy: 'Copier le code', copied: 'Copié', copyLabel: (code: string) => `Copier le code ${code}`, close: (label: string) => `Masquer la bannière ${label}` },
}

/** "1er décembre", "15 janvier": the short French month ends with a dot ("déc."), which doubled the
 *  full stop at the end of a message. */
function frenchDate(value: Date) {
  const day = Number(value.toLocaleDateString('fr-FR', { day: 'numeric', timeZone: 'Africa/Douala' }))
  const month = value.toLocaleDateString('fr-FR', { month: 'long', timeZone: 'Africa/Douala' })
  return `${day === 1 ? '1er' : day} ${month}`
}

/** Fills {percent}, {min}, {code} and {end} so the text follows the campaign settings. */
export function campaignText(campaign: SiteCampaign, french: boolean) {
  const minimum = campaign.minTopupMicros ? Number((campaign.minTopupMicros / 1_000_000).toFixed(2)) : 0
  // The end date is exclusive (00:00 the next day), so show the last full day.
  const lastDay = new Date(Date.parse(campaign.endsAt) - 1000)
  const end = french ? frenchDate(lastDay) : lastDay.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'Africa/Douala' })
  // Function replacers, so a "$" in a value is never read as a replacement pattern.
  return (french ? campaign.message.fr : campaign.message.en)
    .replaceAll('{percent}', () => String(campaign.percent ?? ''))
    .replaceAll('{min}', () => (minimum ? (french ? `${minimum} $` : `$${minimum}`) : ''))
    .replaceAll('{code}', () => campaign.promoCode || '')
    .replaceAll('{end}', () => end)
}

/** Where the button goes when the campaign has no link of its own. */
function defaultLink(campaign: SiteCampaign, surface: Surface) {
  if (campaign.actionUrl) return campaign.actionUrl
  if (campaign.purpose === 'topup_bonus') {
    const minimum = campaign.minTopupMicros ? Math.ceil(campaign.minTopupMicros / 1_000_000) : 25
    return `${DASH_URL}?view=credit&checkout_amount=${minimum}`
  }
  // A promo code is typed at checkout. The website sends people to the dashboard to order; the
  // dashboard and the LXC platform have their own order pages, so there the banner only offers
  // to copy the code.
  if (campaign.purpose === 'promo_code') return surface === 'website' ? DASH_URL : null
  return null
}

// One request per page load for every component that needs the running campaigns.
const campaignRequests = new Map<Surface, Promise<SiteCampaign[]>>()
export function loadCampaigns(surface: Surface) {
  let request = campaignRequests.get(surface)
  if (!request) {
    request = fetch(`${CAMPAIGNS_URL}?surface=${surface}`)
      .then((response) => (response.ok ? response.json() : { campaigns: [] }))
      .then((payload: { campaigns?: SiteCampaign[] }) => (payload.campaigns || []).filter((item) => Date.parse(item.endsAt) > Date.now()))
      .catch(() => [])
    campaignRequests.set(surface, request)
  }
  return request
}

/** The running top-up bonus campaign, if any (even when its banner was hidden). */
export function createTopupBonusCampaign(surface: Surface): Accessor<SiteCampaign | null> {
  const [campaign, setCampaign] = createSignal<SiteCampaign | null>(null)
  onMount(() => {
    let cancelled = false
    void loadCampaigns(surface).then((items) => {
      if (!cancelled) setCampaign(items.find((item) => item.purpose === 'topup_bonus' && item.percent) || null)
    })
    onCleanup(() => { cancelled = true });
  })
  return campaign
}

// offers=false (customer turned off "Offers and promotions"): only announcements are shown.
export function PromoBanner(props: { locale: string; surface: Surface; onTopUp?: () => void; offers?: boolean }) {
  const clientNav = createClientNav()
  const [campaign, setCampaign] = createSignal<SiteCampaign | null>(null)
  const [scrolling, setScrolling] = createSignal(false)
  const [copied, setCopied] = createSignal(false)
  const ref = createRef<HTMLDivElement>(null)
  const viewportRef = createRef<HTMLDivElement>(null)
  const textRef = createRef<HTMLSpanElement>(null)
  const french = () => String(props.locale || '').startsWith('fr')
  const copy = () => french() ? ui.fr : ui.en

  createEffect(on([() => props.surface, () => (props.offers ?? true)], () => {
    let cancelled = false
    void loadCampaigns(props.surface)
      .then((campaigns) => {
        if (cancelled) return
        const next = campaigns.filter((item) => (props.offers ?? true) || item.purpose === 'announcement').find((item) => {
          try { return localStorage.getItem(HIDDEN_KEY(item.id)) !== 'hidden' } catch { return true }
        })
        setCampaign(next || null)
      })
    onCleanup(() => { cancelled = true });
  }))

  // Push the fixed header and the page down by the banner height, and scroll the
  // text only when it is wider than the space left for it.
  createEffect(on([campaign], () => {
    const root = document.documentElement
    const node = ref.current
    if (!campaign() || !node) {
      root.style.removeProperty('--kh-promo-offset')
      return
    }
    const update = () => {
      root.style.setProperty('--kh-promo-offset', `${node.offsetHeight}px`)
      const viewport = viewportRef.current
      const label = textRef.current
      if (viewport && label) setScrolling(label.scrollWidth > viewport.clientWidth + 1)
    }
    // ResizeObserver also runs once right after observe(), which sets the first values.
    const observer = new ResizeObserver(update)
    observer.observe(node)
    onCleanup(() => {
      observer.disconnect()
      root.style.removeProperty('--kh-promo-offset')
    });
  }))

  
  const hide = () => {
    try { localStorage.setItem(HIDDEN_KEY(campaign()!.id), 'hidden') } catch {}
    setCampaign(null)
  }
  const label = () => <><strong>{campaign()!.label}</strong>: {campaignText(campaign()!, french())}</>
  const actionLabel = () => (french() ? campaign()!.actionLabel.fr : campaign()!.actionLabel.en) || copy().action
  const topUpHere = () => campaign()!.purpose === 'topup_bonus' && !campaign()!.actionUrl && props.onTopUp
  const link = () => defaultLink(campaign()!, props.surface)
  const code = () => campaign()!.purpose === 'promo_code' ? campaign()!.promoCode : null
  const copyCode = async () => {
    if (!code()) return
    try {
      await navigator.clipboard.writeText(code()!)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch { /* Clipboard refused: the code stays readable in the text. */ }
  }
  return <>{(!campaign()) ? (null) : ((
    <div ref={(element) => { ref.current = element; }} class="promo-banner" role="region" aria-label={campaign()!.label}>
      <div ref={(element) => { viewportRef.current = element; }} class={scrolling() ? 'promo-banner__viewport is-scrolling' : 'promo-banner__viewport'}>
        <div class="promo-banner__track">
          <span ref={(element) => { textRef.current = element; }} class="promo-banner__text">{label()}</span>
          {scrolling() ? <span class="promo-banner__text" aria-hidden="true">{label()}</span> : null}
        </div>
      </div>
      {code() ? (
        <Button size="sm" kind="ghost" class="promo-banner__action" renderIcon={copied() ? Checkmark : Copy} aria-label={copy().copyLabel(code()!)} onClick={() => void copyCode()}>
          {copied() ? copy().copied : copy().copy}
        </Button>
      ) : null}
      {topUpHere() ? (
        <Button size="sm" kind="ghost" class="promo-banner__action" renderIcon={ChevronRight} onClick={props.onTopUp}>{actionLabel()}</Button>
      ) : link() ? (
        <Button size="sm" kind="ghost" class="promo-banner__action" href={link()!} onClick={(event: MouseEvent) => clientNav(event, link()!)} renderIcon={ChevronRight}>{actionLabel()}</Button>
      ) : null}
      <span class="promo-banner__close">
        <IconButton size="sm" kind="ghost" label={copy().close(campaign()!.label)} align="bottom-end" onClick={hide}>
          <Close size={16} />
        </IconButton>
      </span>
    </div>
  ))}</>;
}
