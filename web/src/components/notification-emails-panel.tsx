import { createSignal, onMount, onCleanup } from "solid-js";
import { InlineNotification, Layer, Table, TableBody, TableCell, TableContainer, TableHead, TableHeader, TableRow, Tag } from "@/carbon";
import { dashAuth } from "@/lib/dash-auth-api";
import { tr } from "@/lib/ui-i18n";
import { SectionSkeleton } from "@/components/loading-skeletons";

type Delivery = { id: string; recipient: string; subject: string; status: "queued" | "submitted" | "failed"; created_at: string; submitted_at: string | null };

function when(value: string | null) {
  if (!value) return "—";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? "—" : parsed.toLocaleString();
}

// "Did my renewal or credentials email go out?" Subjects and status only, never the message body.
export function NotificationEmailsPanel() {
  
  const [emails, setEmails] = createSignal<Delivery[] | null>(null);
  const [failed, setFailed] = createSignal(false);

  onMount(() => {
    let active = true;
    dashAuth<{ emails: Delivery[] }>("/account/notification-emails", {})
      .then((result) => { if (active) setEmails(result.emails || []); })
      .catch(() => { if (active) setFailed(true); });
    onCleanup(() => { active = false; });
  });

  const statusLabel = { queued: tr("Queued"), submitted: tr("Sent"), failed: tr("Failed") };
  const statusType = { queued: "gray", submitted: "green", failed: "red" } as const;

  return (
    <Layer withBackground class="dash-section">
      <div class="section-heading"><div><h2>{tr("Notification emails")}</h2><p>{tr("Emails sent about your hosting services, such as renewals and account details.")}</p></div></div>
      {failed() ? <InlineNotification kind="error" lowContrast hideCloseButton title={tr("Unable to load the email log")} subtitle={tr("Try again in a moment.")} />
        : !emails() ? <SectionSkeleton table={{ columns: 3 }} />
        : emails()!.length ? (
          <TableContainer>
            <Table size="sm" aria-label={tr("Notification emails")}>
              <TableHead><TableRow><TableHeader>{tr("Subject")}</TableHeader><TableHeader>{tr("Sent to")}</TableHeader><TableHeader>{tr("Status")}</TableHeader><TableHeader>{tr("Date")}</TableHeader></TableRow></TableHead>
              <TableBody>
                {emails()!.map((email) => (
                  <TableRow>
                    <TableCell>{email.subject}</TableCell>
                    <TableCell>{email.recipient}</TableCell>
                    <TableCell><Tag class="kh-dot" size="sm" type={statusType[email.status] || "gray"}>{statusLabel[email.status] || email.status}</Tag></TableCell>
                    <TableCell>{when(email.submitted_at || email.created_at)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        ) : <InlineNotification kind="info" lowContrast hideCloseButton title={tr("No emails yet")} subtitle={tr("Emails about your hosting services will be listed here.")} />}
    </Layer>
  );
}
