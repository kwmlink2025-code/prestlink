// 使い方: npm run seed   (デモデータを tenants/demo に投入。既存の同IDドキュメントは上書き)
process.loadEnvFile(".env.local");
import { firestore } from "../src/lib/firebase/admin";
import { seedTenant } from "../src/lib/repo/firestore";
import { suppliers, customers, partners, items, priceRules, seed, seedMovements, seedShifts, seedAppointments } from "../src/lib/repo/memory";

const tenant = process.env.TENANT_ID ?? "demo";
await seedTenant(firestore(), tenant, { suppliers, customers, partners, items, priceRules, orders: seed(), movements: seedMovements(), shifts: seedShifts(), appointments: seedAppointments() });
console.log(`seeded tenants/${tenant}`);
