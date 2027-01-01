import { createClientNav } from "@/lib/client-nav";
import { Button } from "@/carbon";
import { DASH_RECHARGE_LINK_LABELS, currentDashCopy } from "@/lib/dash-i18n";
import { dashCreditPath } from "@/lib/dash-auth-api";

export function CreditRechargeLink() {
  const __dashCopy = currentDashCopy;
  const clientNav = createClientNav();
  const labelLocale = () => String(__dashCopy().locale) as keyof typeof DASH_RECHARGE_LINK_LABELS;
  return <Button data-kh-track="credit_recharge_link.en" kind="ghost" size="sm" href={dashCreditPath} onClick={(event: MouseEvent) => clientNav(event, dashCreditPath)}>{DASH_RECHARGE_LINK_LABELS[labelLocale()] || DASH_RECHARGE_LINK_LABELS.en}</Button>;
}
