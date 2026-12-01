import { db, schema } from "./index";
import { facultyMembers } from "../../apps/public-site/lib/content/faculty";

// One-off, production-safe import of the school-confirmed staff list into the
// admin-managed faculty table (Admin → Faculty). Unlike seed.ts it inserts no
// demo data. Idempotent: members whose name already exists are skipped, so it
// can be re-run safely and never overwrites edits made in the admin panel.
async function main() {
  const existing = await db.select({ name: schema.faculty.name }).from(schema.faculty);
  const have = new Set(existing.map((r) => r.name.trim().toLowerCase()));
  let added = 0;
  for (const [i, m] of facultyMembers.entries()) {
    if (have.has(m.name.trim().toLowerCase())) continue;
    await db.insert(schema.faculty).values({
      name: m.name,
      designation: m.designation,
      subject: m.subject || null,
      department: m.department || null,
      photoUrl: m.photoUrl ?? null,
      featured: i < 2,
      displayOrder: i,
      active: true,
    });
    added += 1;
  }
  console.log(`Faculty import: ${added} added, ${facultyMembers.length - added} already present.`);
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
