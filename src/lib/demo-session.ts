export const DEMO_COOKIE_NAME = "aegis_demo_session";
export const DEMO_OTP_CODE = "123456";

export interface DemoSessionPayload {
  userId: string;
  phone: string;
  fullName: string;
  role:
    | "Administrator"
    | "Emergency Operator"
    | "Logistics Manager"
    | "Viewer";
  isDemo: true;
  exp: number;
}

function getSigningSecret(): string {
  return (
    process.env.DEMO_SESSION_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    "aegis-flow-local-demo-key"
  );
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

async function importHmacKey(): Promise<CryptoKey> {
  const enc = new TextEncoder();
  return crypto.subtle.importKey(
    "raw",
    enc.encode(getSigningSecret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

export async function signDemoSession(
  payload: Omit<DemoSessionPayload, "exp" | "isDemo">
): Promise<string> {
  const fullPayload: DemoSessionPayload = {
    ...payload,
    isDemo: true,
    exp: Date.now() + 24 * 60 * 60 * 1000, // 24 hours
  };
  const jsonBytes = new TextEncoder().encode(JSON.stringify(fullPayload));
  const bodyB64 = toBase64Url(jsonBytes);
  const key = await importHmacKey();
  const sigBuf = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(bodyB64)
  );
  const sigB64 = toBase64Url(new Uint8Array(sigBuf));
  return `${bodyB64}.${sigB64}`;
}

export async function verifyDemoSessionToken(
  token: string | undefined | null
): Promise<DemoSessionPayload | null> {
  if (!token || !token.includes(".")) return null;
  const [bodyB64, sigB64] = token.split(".");
  if (!bodyB64 || !sigB64) return null;

  try {
    const key = await importHmacKey();
    const sigBytes = fromBase64Url(sigB64);
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      sigBytes.buffer as ArrayBuffer,
      new TextEncoder().encode(bodyB64)
    );
    if (!valid) return null;

    const payloadJson = new TextDecoder().decode(fromBase64Url(bodyB64));
    const parsed = JSON.parse(payloadJson) as DemoSessionPayload;
    if (!parsed.exp || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}
