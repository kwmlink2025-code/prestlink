import "server-only";
import type { Repo } from "./types";
import { memoryRepo } from "./memory";
import { createFirestoreRepo } from "./firestore";
import { firestore } from "../firebase/admin";

export type { Repo } from "./types";
export const TENANT_ID = process.env.TENANT_ID ?? "demo";

type G = typeof globalThis & { __plRepo?: Repo };
const g = globalThis as G;
/** DATA_BACKEND=firestore で Firestore、未指定ならデモ用メモリ。 */
export const repo: Repo = (g.__plRepo ??= process.env.DATA_BACKEND === "firestore" ? createFirestoreRepo(firestore(), TENANT_ID) : memoryRepo);
