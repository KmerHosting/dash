import type { JSX } from "solid-js";
import { IconButton } from "@/carbon";
import { Renew } from "@/carbon/icons";
import { tr } from "@/lib/ui-i18n";

// The panels of the account page. A setting has its title on the left and its fields on the right
// (AccountGroup); a list has its title above rows as wide as the panel (AccountListHead).

/** Date and time without the seconds, in the browser's format. */
export function dateAndTime(value: string) {
  return new Date(value).toLocaleString([], { year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" });
}

export function AccountGroup(props: { title: JSX.Element; text?: JSX.Element; children: JSX.Element }) {
  return (
    <div class="acct-group">
      <div class="acct-group__intro">
        <h3>{props.title}</h3>
        {props.text ? <p>{props.text}</p> : null}
      </div>
      <div class="acct-group__body">{props.children}</div>
    </div>
  );
}

export function AccountListHead(props: { title: string; text: string; busy: boolean; onRefresh: () => void; children?: JSX.Element }) {
  return (
    <div class="acct-list-head">
      <div>
        <h3>{props.title}</h3>
        <p>{props.text}</p>
      </div>
      <IconButton data-kh-track="account_list_head.refresh" kind="ghost" size="sm" align="bottom" label={tr("Refresh")} disabled={props.busy} onClick={() => props.onRefresh()}><Renew size={16} /></IconButton>
      {props.children}
    </div>
  );
}
