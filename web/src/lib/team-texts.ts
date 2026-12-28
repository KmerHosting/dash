import { tr } from "@/lib/ui-i18n";
import { ROLES, type Permission, type Role } from "@/lib/member-account";

export function roleLabel(role: string) {
  switch (role as Role) {
    case "admin": return tr("Administrator");
    case "technical": return tr("Technical");
    case "billing": return tr("Billing");
    case "viewer": return tr("Read only");
    default: return tr("Custom");
  }
}

export const roleOptions = Object.keys(ROLES) as Array<keyof typeof ROLES>;

export function permissionLabel(permission: Permission) {
  switch (permission) {
    case "services.view": return tr("See services, addresses and renewals");
    case "services.manage": return tr("Manage services: power, DNS, mailboxes, snapshots");
    case "services.access": return tr("Open passwords, control panels and terminals");
    case "services.delete": return tr("Cancel, delete or restore services and transfer domains out");
    case "billing.view": return tr("See credit, invoices and orders, and add credit");
    case "billing.spend": return tr("Order and renew with the account credit");
    case "support": return tr("Open and answer support requests");
    case "team.manage": return tr("Invite and manage people");
  }
}
