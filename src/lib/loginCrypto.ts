const LOGIN_ITER = 600000;

function b64(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = "";
  arr.forEach((b) => {
    s += String.fromCharCode(b);
  });
  return btoa(s);
}

function fromB64(text: string): Uint8Array<ArrayBuffer> {
  const bin = atob(text);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function normalizeLoginId(email: string): string {
  return email.trim().toLowerCase();
}

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return b64(digest);
}

export async function hashLoginId(email: string, saltB64: string): Promise<string> {
  return sha256(`${saltB64}:${normalizeLoginId(email)}`);
}

async function deriveLoginKey(email: string, password: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  const material = `${normalizeLoginId(email)}\n${password}`;
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(material), "PBKDF2", false, ["deriveKey"]);
  const saltBuf = salt.buffer.slice(salt.byteOffset, salt.byteOffset + salt.byteLength) as ArrayBuffer;
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: saltBuf, iterations, hash: "SHA-256" },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export interface AccountBundle {
  githubOwner: string;
  githubRepo: string;
  githubBranch: string;
  githubToken: string;
  syncPassphrase: string;
}

export interface AccountFile {
  v: 1;
  emailSalt: string;
  emailHash: string;
  kdf: "PBKDF2-SHA256";
  iter: number;
  salt: string;
  iv: string;
  data: string;
}

export async function sealAccount(email: string, password: string, bundle: AccountBundle): Promise<AccountFile> {
  const emailSalt = b64(crypto.getRandomValues(new Uint8Array(16)));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveLoginKey(email, password, salt, LOGIN_ITER);
  const plain = new TextEncoder().encode(JSON.stringify(bundle));
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plain);
  return {
    v: 1,
    emailSalt,
    emailHash: await hashLoginId(email, emailSalt),
    kdf: "PBKDF2-SHA256",
    iter: LOGIN_ITER,
    salt: b64(salt),
    iv: b64(iv),
    data: b64(cipher),
  };
}

export async function openAccount(file: AccountFile, email: string, password: string): Promise<AccountBundle> {
  const expected = await hashLoginId(email, file.emailSalt);
  if (expected !== file.emailHash) throw new Error("Incorrect login ID or password");
  try {
    const key = await deriveLoginKey(email, password, fromB64(file.salt), file.iter || LOGIN_ITER);
    const iv = fromB64(file.iv);
    const data = fromB64(file.data);
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: iv.buffer.slice(iv.byteOffset, iv.byteOffset + iv.byteLength) as ArrayBuffer },
      key,
      data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer,
    );
    return JSON.parse(new TextDecoder().decode(plain)) as AccountBundle;
  } catch {
    throw new Error("Incorrect login ID or password");
  }
}

export function loginIterations(): number {
  return LOGIN_ITER;
}
