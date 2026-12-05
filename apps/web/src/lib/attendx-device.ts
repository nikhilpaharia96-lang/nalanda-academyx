// AttendX device key (browser side).
// An ECDSA P-256 key pair is created once per browser profile. The PRIVATE key is non-extractable and kept
// in IndexedDB, so it can sign attendance requests but can never be read out or copied to another phone.
// WebCrypto's ECDSA output is raw r||s, which is exactly what the API verifies.
// Needs a secure context: https:// or http://localhost.

const DB_NAME = "attendx";
const STORE = "keys";
const LEGACY_KEY_ID = "device-key";
const keyId = (studentId: string) => `device-key:${studentId}`;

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
  const existing = await idbGet<StoredKey>(keyId(studentId));
  if (existing) return existing;
  // Earlier builds kept one key for the whole browser. Keep it if it belongs to this student.
  const legacy = await idbGet<StoredKey>(LEGACY_KEY_ID);
  if (legacy && legacy.studentId === studentId) { await idbPut(keyId(studentId), legacy); return legacy; }
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign", "verify"]);
  const spki = await crypto.subtle.exportKey("spki", pair.publicKey);
  const stored: StoredKey = { privateKey: pair.privateKey, publicKeyB64: b64(spki), bound: false, studentId };
  await idbPut(keyId(studentId), stored);
  return stored;
}

export async function markBound(studentId: string, bound: boolean) {
  const k = await getOrCreateDeviceKey(studentId);
  await idbPut(keyId(studentId), { ...k, bound });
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

/** Random id that lives in this browser only. Not a hardware id: it just lets the server notice two accounts on one phone. */
export function getBrowserId(): string {
  try {
    let id = localStorage.getItem("attx-browser-id");
    if (!id || id.length < 16) { id = crypto.randomUUID(); localStorage.setItem("attx-browser-id", id); }
    return id;
  } catch {
    return crypto.randomUUID();
  }
}
