// AttendX device key (browser side).
// An ECDSA P-256 key pair is created once per browser profile. The PRIVATE key is non-extractable and kept
// in IndexedDB, so it can sign attendance requests but can never be read out or copied to another phone.
// WebCrypto's ECDSA output is raw r||s, which is exactly what the API verifies.
// Needs a secure context: https:// or http://localhost.

const DB_NAME = "attendx";
const STORE = "keys";
const KEY_ID = "device-key";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet<T>(key: string): Promise<T | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const r = db.transaction(STORE, "readonly").objectStore(STORE).get(key);
    r.onsuccess = () => resolve(r.result as T | undefined);
    r.onerror = () => reject(r.error);
  });
}

async function idbPut(key: string, value: unknown): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export const deviceSupported = () =>
  typeof window !== "undefined" && !!window.crypto?.subtle && !!window.indexedDB && window.isSecureContext;

const b64 = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf)));

interface StoredKey { privateKey: CryptoKey; publicKeyB64: string; bound: boolean; studentId: string }

/** Returns this browser's key, creating it on first use. Keys are tied to a student id so two accounts never share one. */
export async function getOrCreateDeviceKey(studentId: string): Promise<StoredKey> {
  const existing = await idbGet<StoredKey>(KEY_ID);
  if (existing && existing.studentId === studentId) return existing;
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign", "verify"]);
  const spki = await crypto.subtle.exportKey("spki", pair.publicKey);
  const stored: StoredKey = { privateKey: pair.privateKey, publicKeyB64: b64(spki), bound: false, studentId };
  await idbPut(KEY_ID, stored);
  return stored;
}

export async function markBound(studentId: string, bound: boolean) {
  const k = await getOrCreateDeviceKey(studentId);
  await idbPut(KEY_ID, { ...k, bound });
}

/** Must match signaturePayload() in apps/api/src/attendance/attendx/device-signature.ts exactly. */
export function signaturePayload(p: { checkId: string; nonce: string; qrToken?: string; answer?: string }) {
  return ["attx1", p.checkId, p.nonce, p.qrToken ?? "", (p.answer ?? "").trim().toUpperCase()].join("|");
}

export async function sign(studentId: string, payload: string): Promise<string> {
  const k = await getOrCreateDeviceKey(studentId);
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, k.privateKey, new TextEncoder().encode(payload));
  return b64(sig);
}
