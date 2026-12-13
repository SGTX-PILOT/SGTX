// @ts-nocheck
import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";

export type NotificationChannel = "IN_APP" | "EMAIL" | "SMS" | "WEBHOOK" | "SLACK";

export interface NotificationRequest {
  tenantGtid: string; channel: NotificationChannel; priority: string;
  title: string; body: string; category: string;
  ctaLabel?: string; ctaTab?: string; ustn?: string; metadata?: any;
}

export async function sendNotification(request: NotificationRequest): Promise<{ sent: boolean; channel: string; messageId: string }> {
  try {
    // 1. Always create Smart Inbox item
    // Task 4-A fix: InboxItem.tradeId is a FK to Trade.id — the previous code
    // wrote the USTN string straight into tradeId, which violated the FK and
    // made every inbox create with a ustn silently fail (the .catch below
    // swallowed it). Resolve the USTN to the trade's internal id instead.
    let tradeId: string | null = null;
    if (request.ustn) {
      try {
        const trade = await db.trade.findUnique({
          where: { ustn: request.ustn },
          select: { id: true },
        });
        tradeId = trade?.id ?? null;
      } catch {
        tradeId = null; // unknown trade → inbox item without trade linkage
      }
    }
    const inbox = await db.inboxItem.create({
      data: {
        tenantGtid: request.tenantGtid,
        tradeId,
        category: request.category,
        priority: request.priority === "CRITICAL" ? 95 : request.priority === "HIGH" ? 85 : request.priority === "MEDIUM" ? 70 : 50,
        title: request.title,
        description: request.body,
        ctaLabel: request.ctaLabel || undefined,
      },
    }).catch(() => null);

    // 2. Email/SMS/Webhook/Slack: stub (no SMTP/SMS gateway configured)
    if (request.channel !== "IN_APP") {
      logger.info(`[notifications] ${request.channel} notification stub:`, { to: request.tenantGtid, title: request.title });
    }

    // Task 4-A: `sent` now reflects whether the Smart Inbox row actually
    // persisted (previously always true, even when the create failed).
    return { sent: !!inbox, channel: request.channel, messageId: inbox?.id || `NOTIF-${Date.now()}` };
  } catch (e: any) { logger.error("[notifications] sendNotification error:", e); return { sent: false, channel: request.channel, messageId: "" }; }
}

// Task 4-A — resolve the recipients for a trade-scoped notification: BOTH
// trading parties (buyer + seller) plus a GOV tenant when one is resolvable.
// Replaces the hardcoded "SGTX-EG-GOV-000001-9A0B" recipients. Never throws;
// unresolvable parties are simply skipped.
async function resolveTradeRecipients(ustn: string): Promise<string[]> {
  const recipients: string[] = [];
  try {
    const trade = await db.trade.findUnique({
      where: { ustn },
      select: { buyerGtid: true, sellerGtid: true },
    });
    if (trade) {
      if (trade.buyerGtid) recipients.push(trade.buyerGtid);
      if (trade.sellerGtid) recipients.push(trade.sellerGtid);
    }
  } catch (e: any) {
    logger.warn("[notifications] trade lookup failed for recipients:", { ustn, error: e?.message });
  }
  try {
    const gov = await db.tenant.findFirst({ where: { type: "GOV" }, select: { gtid: true } });
    if (gov?.gtid && !recipients.includes(gov.gtid)) recipients.push(gov.gtid);
  } catch {
    // no resolvable GOV tenant — skip the gov recipient
  }
  return recipients;
}

export async function notifyTradeInitiated(buyerGtid: string, sellerGtid: string, ustn: string) {
  await sendNotification({ tenantGtid: buyerGtid, channel: "IN_APP", priority: "MEDIUM", title: `Trade initiated — ${ustn}`, body: `Your trade request has been submitted. USTN: ${ustn}`, category: "GENERAL", ctaLabel: "View Trade" });
  await sendNotification({ tenantGtid: sellerGtid, channel: "IN_APP", priority: "HIGH", title: `New trade request — ${ustn}`, body: `A buyer has submitted a trade request. Review and prepare your quote.`, category: "NEW_OFFER", ctaLabel: "Review & Quote" });
}

export async function notifyQuoteSubmitted(buyerGtid: string, sellerGtid: string, ustn: string, totalQuote: number) {
  await sendNotification({ tenantGtid: buyerGtid, channel: "IN_APP", priority: "HIGH", title: `Quote received — ${ustn}`, body: `Seller submitted a quote for $${totalQuote.toLocaleString()}. Review and accept or counter.`, category: "NEGOTIATION", ctaLabel: "Review Quote" });
}

export async function notifyContractLocked(buyerGtid: string, sellerGtid: string, ustn: string) {
  await sendNotification({ tenantGtid: buyerGtid, channel: "IN_APP", priority: "HIGH", title: `Contract locked — ${ustn}`, body: `Contract has been locked. USTN is now active. Shipment tracking enabled.`, category: "NEGOTIATION", ctaLabel: "View Trade" });
  await sendNotification({ tenantGtid: sellerGtid, channel: "IN_APP", priority: "HIGH", title: `Contract locked — ${ustn}`, body: `Contract has been locked. USTN is now active. Prepare shipment.`, category: "NEGOTIATION", ctaLabel: "View Trade" });
}

export async function notifyCustomsHold(ustn: string, holdType: string) {
  const recipients = await resolveTradeRecipients(ustn);
  await Promise.all(recipients.map(tenantGtid =>
    sendNotification({ tenantGtid, channel: "IN_APP", priority: "HIGH", title: `Customs hold — ${ustn}`, body: `Customs hold: ${holdType}. Review required.`, category: "COMPLIANCE", ctaLabel: "Review Hold", ustn })
  ));
}

export async function notifyCustomsReleased(ustn: string) {
  const recipients = await resolveTradeRecipients(ustn);
  await Promise.all(recipients.map(tenantGtid =>
    sendNotification({ tenantGtid, channel: "IN_APP", priority: "MEDIUM", title: `Customs released — ${ustn}`, body: `Customs has released the shipment.`, category: "COMPLIANCE", ustn })
  ));
}

export async function notifyDeliveryAccepted(ustn: string) {
  const recipients = await resolveTradeRecipients(ustn);
  await Promise.all(recipients.map(tenantGtid =>
    sendNotification({ tenantGtid, channel: "IN_APP", priority: "MEDIUM", title: `Delivery accepted — ${ustn}`, body: `Delivery has been accepted by the receiver.`, category: "GENERAL", ustn })
  ));
}

export async function notifyUSTNClosed(ustn: string) {
  const recipients = await resolveTradeRecipients(ustn);
  await Promise.all(recipients.map(tenantGtid =>
    sendNotification({ tenantGtid, channel: "IN_APP", priority: "HIGH", title: `USTN CLOSED — ${ustn}`, body: `Trade has been closed. Evidence package sealed.`, category: "GENERAL", ustn })
  ));
}

export async function notifyFeeDispute(ustn: string, brokerGtid: string, traderGtid: string, violationType: string) {
  await sendNotification({ tenantGtid: traderGtid, channel: "IN_APP", priority: "HIGH", title: `Fee dispute detected — ${ustn}`, body: `A fee violation was detected: ${violationType}. You can dispute this charge.`, category: "COMPLIANCE", ctaLabel: "View Dispute", ustn });
  await sendNotification({ tenantGtid: brokerGtid, channel: "IN_APP", priority: "HIGH", title: `Fee dispute opened — ${ustn}`, body: `A fee dispute has been opened: ${violationType}. Please provide evidence.`, category: "COMPLIANCE", ctaLabel: "Respond", ustn });
}

export async function notifyCredentialExpiring(brokerGtid: string, adapterId: string, daysRemaining: number) {
  await sendNotification({ tenantGtid: brokerGtid, channel: "IN_APP", priority: daysRemaining <= 7 ? "HIGH" : "MEDIUM", title: `Credential expiring — ${adapterId}`, body: `Your customs credential for ${adapterId} expires in ${daysRemaining} days. Please renew.`, category: "COMPLIANCE", ctaLabel: "Renew Credential" });
}

export async function getNotificationPreferences(tenantGtid: string) {
  return [{ channel: "IN_APP", category: "ALL", enabled: true }, { channel: "EMAIL", category: "CRITICAL", enabled: true }];
}
export async function updateNotificationPreference(tenantGtid: string, channel: string, category: string, enabled: boolean) {
  logger.info("[notifications] preference updated:", { tenantGtid, channel, category, enabled });
}
