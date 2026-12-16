// Payment methods offered for a recharge or a pending order (recharge window, /order/pay/ page).

export type RechargeGateway = "camerpay" | "paypal" | "notchpay" | "camerpay_momo" | "stripe";

/** Payment methods shown as cards: the gateway labels read "Name (what it accepts)". */
export function rechargeMethods(ui: { rechargeGatewayCamerpay: string; rechargeGatewayNotchpay: string }, directCardLabel: string | null) {
  const split = (label: string) => {
    const match = /^(.*?)\s*\((.*)\)\s*$/.exec(label);
    return match ? { title: match[1], detail: match[2] } : { title: label, detail: "" };
  };
  const methods: Array<{ id: RechargeGateway; title: string; detail: string; logos: string[] }> = [
    { id: "camerpay", ...split(ui.rechargeGatewayCamerpay), logos: ["Visa", "Mastercard"] },
    { id: "paypal", ...split("PayPal (Card, Account)"), logos: ["PayPal"] },
    { id: "notchpay", ...split(ui.rechargeGatewayNotchpay), logos: ["Orange-Money", "MTN-MoMo"] },
    // Second Mobile Money route, through CamerPay: its page asks for the operator and number.
    { id: "camerpay_momo", ...split("Mobile Money 2 (Orange Money, MTN MoMo)"), logos: ["Orange-Money", "MTN-MoMo"] },
  ];
  if (directCardLabel) methods.push({ id: "stripe", ...split(directCardLabel), logos: ["Visa", "Mastercard"] });
  return methods;
}

