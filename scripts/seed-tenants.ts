// Seed buyer + seller tenants so that multi-shipment contract creation works
// (the Trade model FKs buyerGtid/sellerGtid → Tenant.gtid).
import { db } from "../src/lib/db";

const SELLER_GTID = "SGTX-EG-TRD-002139-7F3A";
const BUYER_GTID = "SGTX-EG-TRD-002140-B2C1";

async function main() {
  const seller = await db.tenant.upsert({
    where: { gtid: SELLER_GTID },
    update: {},
    create: {
      gtid: SELLER_GTID,
      legalName: "Nile Fresh Exports LLC",
      type: "EXPORTER",
      country: "EG",
      traderMode: "SELLER",
      kybTier: 3,
      trustScore: 92,
      kybStatus: "APPROVED",
      pepStatus: "CLEAR",
      sanctionsCleared: true,
      bankSwift: "NBAEEGCXXXX",
      bankName: "National Bank of Egypt",
      bankAccountName: "Nile Fresh Exports LLC",
      bankAccountNo: "1000200030004000",
      bankCurrency: "EGP",
      bankIbanFormat: "EG\\d{25}",
    },
  });

  const buyer = await db.tenant.upsert({
    where: { gtid: BUYER_GTID },
    update: {},
    create: {
      gtid: BUYER_GTID,
      legalName: "Rotterdam Fruits BV",
      type: "IMPORTER",
      country: "NL",
      traderMode: "BUYER",
      kybTier: 3,
      trustScore: 88,
      kybStatus: "APPROVED",
      pepStatus: "CLEAR",
      sanctionsCleared: true,
      bankSwift: "RABONL2AXXX",
      bankName: "Rabobank Nederland",
      bankAccountName: "Rotterdam Fruits BV",
      bankAccountNo: "NL99RABO0123456789",
      bankCurrency: "EUR",
      bankIbanFormat: "NL\\d{2}[A-Z]{4}\\d{10}",
    },
  });

  console.log("✓ Seeded seller:", seller.legalName, "(" + seller.gtid + ")");
  console.log("✓ Seeded buyer: ", buyer.legalName, "(" + buyer.gtid + ")");
  console.log("Total tenants now:", await db.tenant.count());
}

main().catch(e => { console.error("SEED FAILED:", e); process.exit(1); });
