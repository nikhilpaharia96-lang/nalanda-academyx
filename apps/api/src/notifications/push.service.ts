import { Injectable, Logger } from "@nestjs/common";
import { eq } from "drizzle-orm";
import webpush from "web-push";
import { db, schema } from "@nalanda/database";

/**
 * Free browser/phone alerts (Web Push). Needs only VAPID keys we generate ourselves, no paid provider.
 * Does nothing when the keys are not set, so local dev and tests are unaffected.
 */
@Injectable()
export class PushService {
  private readonly log = new Logger(PushService.name);
  private readonly publicKey = process.env.VAPID_PUBLIC_KEY ?? "";
  private readonly enabled: boolean;

  constructor() {
    const priv = process.env.VAPID_PRIVATE_KEY;
    this.enabled = Boolean(this.publicKey && priv);
    if (this.enabled) {
      webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:admin@nalanda.school", this.publicKey, priv!);
    }
  }

  getPublicKey() {
    return { enabled: this.enabled, publicKey: this.enabled ? this.publicKey : null };
  }

  async subscribe(userId: string, sub: { endpoint: string; p256dh: string; auth: string }, userAgent?: string) {
    // The same browser can re-subscribe, possibly after another person signed in on it: the endpoint belongs to whoever subscribed last.
    await db.delete(schema.pushSubscriptions).where(eq(schema.pushSubscriptions.endpoint, sub.endpoint));
    await db.insert(schema.pushSubscriptions).values({ userId, ...sub, userAgent: userAgent?.slice(0, 200) });
    return { success: true };
  }

  async unsubscribe(userId: string, endpoint: string) {
    const rows = await db.select().from(schema.pushSubscriptions).where(eq(schema.pushSubscriptions.endpoint, endpoint));
    if (rows[0]?.userId === userId) await db.delete(schema.pushSubscriptions).where(eq(schema.pushSubscriptions.endpoint, endpoint));
    return { success: true };
  }

  /** Fire and forget: a failed push must never break the action that caused it. */
  async sendToUser(userId: string, payload: { title: string; body: string; url?: string }) {
    if (!this.enabled) return;
    try {
      const subs = await db.select().from(schema.pushSubscriptions).where(eq(schema.pushSubscriptions.userId, userId));
      await Promise.all(
        subs.map(async (s) => {
          try {
            await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), { TTL: 60 * 60 * 24 });
          } catch (err: any) {
            if (err?.statusCode === 404 || err?.statusCode === 410) {
              await db.delete(schema.pushSubscriptions).where(eq(schema.pushSubscriptions.id, s.id)); // phone uninstalled or revoked
            } else {
              this.log.warn(`push failed (${err?.statusCode ?? err?.message})`);
            }
          }
        }),
      );
    } catch (err: any) {
      this.log.warn(`push lookup failed: ${err?.message}`);
    }
  }
}
