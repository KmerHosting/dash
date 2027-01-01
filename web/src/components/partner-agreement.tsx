import { PanelSkeleton } from "@/components/loading-skeletons";
import { createSignal, onMount, onCleanup , createRenderEffect } from "solid-js";
import { createRef } from "@/lib/solid-ref";
import { Button, Checkbox, ContentSwitcher, Form, InlineNotification, Layer, Switch, TextInput, Tile } from "@/carbon";
import { Checkmark, Document, Download, Erase, Launch } from "@/carbon/icons";
import Image from "@/components/next-image";
import { PartnerRequestError, partnerProgramAccount, partnerProgramPublic } from "@/lib/dash-auth-api";
import { setUiLocale, tr } from "@/lib/ui-i18n";
import { currentDashCopy } from "@/lib/dash-i18n";

// Public signing page of the KmerHosting Partner Program: dash.kmerhosting.com/partner-agreement/#token=…
// The token lives in the URL fragment (never sent to a server log) and is removed from the address
// bar once read. No account is needed: the single-use link from the email is the proof of identity.

type AgreementSummary = {
  reference: string;
  status: string;
  company: string;
  signerName: string;
  signerTitle: string | null;
  signerEmail: string;
  model: string;
  tier: string;
  benefit: string | null;
  startDate: string | null;
  termMonths: number | null;
  pageCount: number;
  expiresAt: string;
};

type ViewResponse = { agreement: AgreementSummary & { id?: string }; pdfUrl: string; canSign?: boolean };
type Source = { kind: "link"; token: string } | { kind: "account"; id: string };
type SignResponse = { status: "signed"; signedAt: string; reference: string; pdfUrl: string };

const CONTACT = "sales@kmerhosting.com";

function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

function SignaturePad(props: { onChange: (dataUrl: string | null) => void }) {
  const canvasRef = createRef<HTMLCanvasElement | null>(null);
  const drawing = createRef(false);
  const hasInk = createRef(false);

  const context = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return null;
    return { canvas, ctx };
  };

  onMount(() => {
    const target = context();
    if (!target) return;
    const ratio = window.devicePixelRatio || 1;
    const { width, height } = target.canvas.getBoundingClientRect();
    target.canvas.width = Math.round(width * ratio);
    target.canvas.height = Math.round(height * ratio);
    target.ctx.scale(ratio, ratio);
    target.ctx.lineWidth = 2.2;
    target.ctx.lineCap = "round";
    target.ctx.lineJoin = "round";
    target.ctx.strokeStyle = "#161616";
  });

  const point = (event: PointerEvent & { currentTarget: HTMLCanvasElement }) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const start = (event: PointerEvent & { currentTarget: HTMLCanvasElement }) => {
    const target = context();
    if (!target) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drawing.current = true;
    const { x, y } = point(event);
    target.ctx.beginPath();
    target.ctx.moveTo(x, y);
  };

  const move = (event: PointerEvent & { currentTarget: HTMLCanvasElement }) => {
    if (!drawing.current) return;
    const target = context();
    if (!target) return;
    const { x, y } = point(event);
    target.ctx.lineTo(x, y);
    target.ctx.stroke();
    hasInk.current = true;
  };

  const end = () => {
    if (!drawing.current) return;
    drawing.current = false;
    const target = context();
    props.onChange(target && hasInk.current ? target.canvas.toDataURL("image/png") : null);
  };

  const clear = () => {
    const target = context();
    if (!target) return;
    target.ctx.clearRect(0, 0, target.canvas.width, target.canvas.height);
    hasInk.current = false;
    props.onChange(null);
  };

  return (
    <div class="partner-sign__pad">
      <canvas
        ref={(element) => { canvasRef.current = element; }}
        aria-label={tr("Signature area: draw your signature with your mouse, finger or pen")}
        role="img"
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onPointerLeave={end}
        onPointerCancel={end}
      />
      <span class="partner-sign__pad-line" aria-hidden="true" />
      <Button data-kh-notrack kind="ghost" size="sm" renderIcon={Erase} onClick={clear}>{tr("Clear")}</Button>
    </div>
  );
}

export function PartnerAgreement() {
  
  const __dashCopy = currentDashCopy;
  createRenderEffect(() => setUiLocale(__dashCopy().locale));
  // Where the agreement comes from: the emailed link (#token=…) or the signed-in account
  // (?agreement=<id>, from the dashboard notification or card). "signed-out" / "none" are states
  // where there is nothing to open.
  const [source, setSource] = createSignal<Source | "signed-out" | "none" | null>(null);
  const [data, setData] = createSignal<ViewResponse | null>(null);
  const [error, setError] = createSignal<{ code: string; message: string } | null>(null);
  const [name, setName] = createSignal("");
  const [title, setTitle] = createSignal("");
  const [mode, setMode] = createSignal<"typed" | "drawn">("typed");
  const [drawn, setDrawn] = createSignal<string | null>(null);
  const [agree, setAgree] = createSignal(false);
  const [signing, setSigning] = createSignal(false);
  const [signError, setSignError] = createSignal("");
  const [signed, setSigned] = createSignal<SignResponse | null>(null);

  onMount(() => {
    let active = true;
    const fragment = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const token = fragment.get("token");
    const fail = (cause: unknown) => {
      if (!active) return;
      setError({
        code: cause instanceof PartnerRequestError ? cause.code : "request_failed",
        message: cause instanceof Error ? cause.message : tr("The agreement could not be loaded."),
      });
    };
    const show = (result: ViewResponse) => {
      if (!active) return;
      setData(result);
      setName(result.agreement.signerName || "");
      setTitle(result.agreement.signerTitle || "");
    };
    if (token) {
      // Keep the token out of the address bar, history and screenshots.
      window.history.replaceState(null, "", window.location.pathname);
      partnerProgramPublic<ViewResponse>({ action: "agreement_view", token })
        .then((result) => { if (active) setSource({ kind: "link", token }); show(result); })
        .catch(fail);
    } else {
      const wanted = new URLSearchParams(window.location.search).get("agreement");
      partnerProgramAccount<{ agreements: Array<AgreementSummary & { id: string }> }>({ action: "account_agreements" })
        .then(async (list) => {
          if (!active) return;
          if (!list) return setSource("signed-out");
          const pick = list.agreements.find((item) => item.id === wanted) || list.agreements[0];
          if (!pick) return setSource("none");
          const result = await partnerProgramAccount<ViewResponse>({ action: "account_agreement_view", id: pick.id });
          if (!active) return;
          if (!result) return setSource("signed-out");
          setSource({ kind: "account", id: pick.id });
          show(result);
        })
        .catch(fail);
    }
    onCleanup(() => { active = false; });
  });

  const sign = async (event: SubmitEvent & { currentTarget: HTMLFormElement }) => {
    event.preventDefault();
    if (!source() || typeof source() === "string" || !data()) return;
    setSignError("");
    if (!name().trim()) return setSignError(tr("Enter your full name."));
    if (mode() === "drawn" && !drawn()) return setSignError(tr("Draw your signature, or switch to a typed signature."));
    if (!agree()) return setSignError(tr("Confirm that you have read the agreement and agree to sign it electronically."));
    setSigning(true);
    try {
      const fields = { name: name().trim(), title: title().trim(), signatureKind: mode(), signatureImage: mode() === "drawn" ? drawn() : undefined, agree: true };
      const current = source() as Source;
      const result = current.kind === "link"
        ? await partnerProgramPublic<SignResponse>({ action: "agreement_sign", token: current.token, ...fields })
        : await partnerProgramAccount<SignResponse>({ action: "account_agreement_sign", id: current.id, ...fields });
      if (!result) throw new Error(tr("Your session ended. Sign in again, then sign the agreement."));
      setSigned(result);
    } catch (cause) {
      setSignError(cause instanceof Error ? cause.message : tr("The agreement could not be signed."));
    } finally {
      setSigning(false);
    }
  };

  const agreement = () => data()?.agreement;

  return (
    <div class="partner-sign">
      <header class="partner-sign__header">
        <a data-kh-track="partner_agreement.kmerhosting_partner_program" href="https://kmerhosting.com/partners" aria-label={tr("KmerHosting Partner Program")}>
          <Image src="/brand/logo_transparent_blue.png" alt="KmerHosting" width={32} height={32} priority />
          <span>{tr("KmerHosting Partner Program")}</span>
        </a>
      </header>
      <main id="main-content" class="partner-sign__main">
        {source() === null && !error() ? (
          <PanelSkeleton lines={6} />
        ) : signed() ? (
          <Layer withBackground class="partner-sign__card partner-sign__done">
            <Checkmark size={32} class="partner-sign__done-icon" aria-hidden="true" />
            <h1>{tr("Agreement signed")}</h1>
            <p>{tr("Thank you,")} {name()}. Your signed agreement {signed()!.reference} is saved, and a copy is on its way to your inbox.</p>
            <p>{tr("KmerHosting will countersign it shortly. You will then receive the final agreement and your welcome email as an official partner.")}</p>
            <div class="partner-sign__actions">
              <Button data-kh-notrack renderIcon={Download} href={signed()!.pdfUrl} target="_blank" rel="noreferrer">{tr("Download signed copy")}</Button>
              <Button data-kh-track="partner_agreement.partner_program" kind="ghost" renderIcon={Launch} href="https://kmerhosting.com/partners">{tr("Partner Program")}</Button>
            </div>
          </Layer>
        ) : source() === "signed-out" ? (
          <Layer withBackground class="partner-sign__card">
            <h1>{tr("Sign in to see your partner agreement")}</h1>
            <p>{tr("Sign in to your KmerHosting dashboard with the email address the agreement was sent to, or open the")} <strong>{tr("Review and sign")}</strong> link from the email we sent you.</p>
            <div class="partner-sign__actions">
              <Button data-kh-track="partner_agreement.sign" renderIcon={Launch} href={`/login/?return_to=${encodeURIComponent(typeof window === "undefined" ? "/partner-agreement/" : `${window.location.pathname}${window.location.search}`)}`}>{tr("Sign in")}</Button>
            </div>
          </Layer>
        ) : source() === "none" ? (
          <Layer withBackground class="partner-sign__card">
            <h1>{tr("No agreement to sign")}</h1>
            <p>{tr("There is no partner agreement waiting for your signature on this account. It may already be signed, it may have expired, or it was sent to another email address.")}</p>
            <p>{tr("Questions? Write to")} <a data-kh-notrack href={`mailto:${CONTACT}?subject=Partner%20agreement`}>{CONTACT}</a>.</p>
            <div class="partner-sign__actions">
              <Button data-kh-track="partner_agreement.back_dashboard" kind="tertiary" href="/">{tr("Back to the dashboard")}</Button>
            </div>
          </Layer>
        ) : error() || !agreement() ? (
          <Layer withBackground class="partner-sign__card">
            <h1>{error()?.code === "already_signed" ? tr("Already signed") : error()?.code === "link_expired" ? tr("This link has expired") : error()?.code === "agreement_unavailable" ? tr("No agreement to sign") : tr("This link cannot be used")}</h1>
            <p>{error()?.message || tr("Open the signing link from the email you received from KmerHosting.")}</p>
            <p>{tr("Need a new link? Write to")} <a data-kh-notrack href={`mailto:${CONTACT}?subject=Partner%20agreement`}>{CONTACT}</a>.</p>
          </Layer>
        ) : (
          <>
            <div class="partner-sign__intro">
              <p class="partner-sign__eyebrow">{tr("Partner agreement")} {agreement()!.reference}</p>
              <h1>{tr("Review and sign your partner agreement")}</h1>
              <p>{source() && typeof source() !== "string" && (source() as Source).kind === "account"
                ? tr("Read the agreement below, then sign it electronically from your account. It takes about two minutes.")
                : tr("Read the agreement below, then sign it electronically. It takes about two minutes. This link is personal and works once.")}</p>
            </div>

            <div class="partner-sign__layout">
              <section class="partner-sign__document" aria-label={tr("Agreement document")}>
                <Tile class="partner-sign__summary">
                  <dl>
                    <div><dt>{tr("Partner")}</dt><dd>{agreement()!.company}</dd></div>
                    <div><dt>{tr("Model")}</dt><dd>{agreement()!.model}</dd></div>
                    <div><dt>{tr("Tier")}</dt><dd>{agreement()!.tier}{agreement()!.benefit ? `, ${agreement()!.benefit}` : ""}</dd></div>
                    <div><dt>{tr("Start")}</dt><dd>{formatDate(agreement()!.startDate)}{agreement()!.termMonths ? `, ${agreement()!.termMonths} months` : ""}</dd></div>
                    <div><dt>{tr("Link valid until")}</dt><dd>{formatDate(agreement()!.expiresAt)}</dd></div>
                  </dl>
                </Tile>
                <div class="partner-sign__viewer">
                  <iframe src={`${data()!.pdfUrl}#view=FitH`} title={tr("Partner agreement {v0}", { v0: agreement()!.reference })} />
                </div>
                <div class="partner-sign__actions">
                  <Button data-kh-notrack kind="tertiary" size="sm" renderIcon={Document} href={data()!.pdfUrl} target="_blank" rel="noreferrer">{tr("Open the PDF")}</Button>
                  <span>{agreement()!.pageCount} page{agreement()!.pageCount === 1 ? "" : "s"}. The signature page and certificate are added when you sign.</span>
                </div>
              </section>

              <Layer withBackground class="partner-sign__card partner-sign__form-card">
                <Form onSubmit={sign} class="partner-sign__form" aria-label={tr("Sign the agreement")}>
                  <h2>{tr("Sign")}</h2>
                  <TextInput id="partner-sign-name" labelText={tr("Full name")} value={name()} onChange={(event) => setName(event.target.value)} autocomplete="name" required maxLength={160} />
                  <TextInput id="partner-sign-title" labelText={tr("Title (optional)")} value={title()} onChange={(event) => setTitle(event.target.value)} autocomplete="organization-title" maxLength={120} />
                  <div class="partner-sign__method">
                    <span class="cds--label" id="partner-sign-method">{tr("Signature")}</span>
                    <ContentSwitcher
                      size="sm"
                      aria-labelledby="partner-sign-method"
                      selectedIndex={mode() === "drawn" ? 1 : 0}
                      onChange={({ name: next }) => { setMode(next === "drawn" ? "drawn" : "typed"); setSignError(""); }}
                    >
                      <Switch data-kh-notrack name="typed" text={tr("Type")} />
                      <Switch data-kh-notrack name="drawn" text={tr("Draw")} />
                    </ContentSwitcher>
                    {mode() === "typed" ? (
                      <div class="partner-sign__typed" aria-label={tr("Signature preview")}>
                        <span>{name().trim() || tr("Your name")}</span>
                      </div>
                    ) : (
                      <SignaturePad onChange={(value) => { setDrawn(value); setSignError(""); }} />
                    )}
                  </div>
                  <Checkbox data-kh-notrack
                    id="partner-sign-agree"
                    checked={agree()}
                    onChange={(_, { checked }) => { setAgree(checked); setSignError(""); }}
                    labelText={tr("I have read this agreement and I agree to sign it electronically on behalf of the partner company.")}
                  />
                  {signError() ? <InlineNotification kind="error" lowContrast hideCloseButton title={signError()} role="alert" /> : null}
                  {data()!.canSign === false ? <InlineNotification kind="info" lowContrast hideCloseButton role="status" title={tr("Administrator view")} subtitle={tr("Only the partner can sign this agreement.")} /> : null}
                  <Button data-kh-notrack type="submit" renderIcon={Checkmark} disabled={signing() || data()!.canSign === false}>{signing() ? tr("Signing…") : tr("Sign the agreement")}</Button>
                  <p class="partner-sign__note">
                    {tr("When you sign, we record your name, the time, your IP address and browser, and a fingerprint of the document. This record is added to the PDF as a signature certificate.")}
                    {" "}{tr("Signing as")} {agreement()!.signerEmail}.
                  </p>
                </Form>
              </Layer>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
