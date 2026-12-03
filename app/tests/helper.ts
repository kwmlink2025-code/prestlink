import { afterAll } from "vitest";
import type { Repo } from "../src/lib/repo/types";
import { memoryRepo, suppliers, customers, partners, items, priceRules, seed, seedMovements, seedShifts, seedAppointments } from "../src/lib/repo/memory";

/** TEST_BACKEND=firestore の場合、使い捨てテナントで同じテストをFirestoreに対して実行し、終了後に削除する。 */
export let r: Repo = memoryRepo;
if (process.env.TEST_BACKEND === "firestore") {
  process.loadEnvFile(".env.local");
  const { firestore } = await import("../src/lib/firebase/admin");
  const { createFirestoreRepo, seedTenant } = await import("../src/lib/repo/firestore");
  const tenant = `test_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  await seedTenant(firestore(), tenant, { suppliers, customers, partners, items, priceRules, orders: seed(), movements: seedMovements(), shifts: seedShifts(), appointments: seedAppointments() });
  r = createFirestoreRepo(firestore(), tenant);
  afterAll(async () => { await firestore().recursiveDelete(firestore().collection("tenants").doc(tenant)); }, 60000);
}
