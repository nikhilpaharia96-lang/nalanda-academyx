import { Injectable } from "@nestjs/common";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { db, schema } from "@nalanda/database";
import { PushService } from "./push.service";

@Injectable()
export class NotificationsService {
  constructor(private readonly push: PushService) {}

  async notify(recipientUserId: string, title: string, message: string, type: string) {
    const [row] = await db.insert(schema.notifications).values({ recipientUserId, title, message, type }).returning();
    void this.push.sendToUser(recipientUserId, { title, body: message, url: this.urlFor(type) });
    return row;
  }

  /** Where tapping the alert should land, (the web app's /open page sends each role to its own dashboard). */
  private urlFor(_type: string) {
    return "/open";
  }

  /** Tells a student and every linked parent. Never throws: a notification must not fail the action that caused it. */
  async notifyStudentFamily(studentId: string, title: string, message: string, type: string) {
    try {
      const [student] = await db.select({ userId: schema.students.userId }).from(schema.students).where(eq(schema.students.id, studentId));
      const parents = await db
        .select({ userId: schema.parents.userId })
        .from(schema.parentStudents)
        .innerJoin(schema.parents, eq(schema.parents.id, schema.parentStudents.parentId))
        .where(eq(schema.parentStudents.studentId, studentId));
      const ids = Array.from(new Set([student?.userId, ...parents.map((p) => p.userId)].filter((x): x is string => !!x)));
      await Promise.all(ids.map((id) => this.notify(id, title, message, type)));
    } catch {
      /* swallowed on purpose, see above */
    }
  }

  /** Sends one alert to every active account with one of these roles (e.g. a published notice). */
  async broadcast(roles: string[], title: string, message: string, type: string) {
    try {
      const users = await db
        .select({ id: schema.users.id })
        .from(schema.users)
        .where(and(inArray(schema.users.role, roles), eq(schema.users.status, "ACTIVE")));
      for (let i = 0; i < users.length; i += 25) {
        await Promise.all(users.slice(i, i + 25).map((u) => this.notify(u.id, title, message, type)));
      }
    } catch {
      /* see notifyStudentFamily */
    }
  }

  async listForUser(userId: string, unreadOnly = false) {
    const conditions = [eq(schema.notifications.recipientUserId, userId)];
    if (unreadOnly) conditions.push(isNull(schema.notifications.readAt));
    return db
      .select()
      .from(schema.notifications)
      .where(and(...conditions))
      .orderBy(desc(schema.notifications.createdAt));
  }

  async markRead(id: string, userId: string) {
    await db
      .update(schema.notifications)
      .set({ readAt: new Date().toISOString() })
      .where(and(eq(schema.notifications.id, id), eq(schema.notifications.recipientUserId, userId)));
    return { success: true };
  }
}
