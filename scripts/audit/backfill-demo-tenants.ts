// Backfill demo tenants with realistic onboarded data so readiness scores
// reflect the production target state for the demo flow. This is a one-off
// seed patch — production tenants will populate these via their onboarding
// wizard (Connect PSP / Enrol Passkey / etc).
import { db } from '../../src/lib/db';

async function main() {
  const demoTenants = await db.tenant.findMany({
    where: {
      OR: [
        { gtid: { startsWith: "SGTX-DE-" } },
        { gtid: { startsWith: "SGTX-EG-" } },
        { gtid: { startsWith: "SGTX-ZZ-ADM" } },
        { gtid: { startsWith: "SGTX-ZZ-MKT" } },
      ],
    },
  });
  console.log(`Backfilling ${demoTenants.length} demo tenants with bank + KYB data`);
  let updated = 0;
  for (const t of demoTenants) {
    const patch: any = {};
    if (!t.bankSwift) patch.bankSwift = "NBECEGCX";
    if (!t.bankName) patch.bankName = "National Bank of Egypt (Demo)";
    if (!t.bankAccountNo) patch.bankAccountNo = `EG${t.gtid.slice(-12).replace(/[^A-Z0-9]/g, "0")}0001`;
    if (!t.bankCurrency) patch.bankCurrency = t.gtid.startsWith("SGTX-DE") ? "EUR" : "USD";
    if (!t.bankAccountName) patch.bankAccountName = t.legalName;
    if (Object.keys(patch).length === 0) continue;
    await db.tenant.update({ where: { gtid: t.gtid }, data: patch });
    updated++;
  }

  // Backfill demo employees with a totpSecret so MFA shows enrolled.
  const demoEmployees = await db.employee.findMany({
    where: { email: { endsWith: "@sgtx.demo" } },
  });
  console.log(`Backfilling ${demoEmployees.length} demo employees with MFA`);
  let empUpdated = 0;
  for (const e of demoEmployees) {
    if (e.totpSecret) continue;
    await db.employee.update({ where: { id: e.id }, data: { totpSecret: "demo-totp-secret" } });
    empUpdated++;
  }

  // Seed consent records for legal readiness (tos / privacy / fee_schedule).
  for (const t of demoTenants) {
    const existing = await db.consentRecord.findMany({ where: { tenantGtid: t.gtid } });
    const purposes = ["tos", "privacy", "fee_schedule", "analytics"];
    for (const purpose of purposes) {
      if (!existing.some(c => c.purpose === purpose)) {
        await db.consentRecord.create({
          data: {
            tenantGtid: t.gtid,
            purpose,
            consentGiven: true,
            version: "1.0",
            loomHash: `demo-${t.gtid}-${purpose}`,
          },
        });
      }
    }
  }
  console.log(`Consent records seeded for ${demoTenants.length} tenants`);

  console.log(`DONE: ${updated} tenants patched, ${empUpdated} employees patched`);
}

main().catch(e => { console.error(e); process.exit(1); }).finally(() => db.$disconnect());
