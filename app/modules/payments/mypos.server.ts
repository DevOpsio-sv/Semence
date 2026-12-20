import { minorToDecimal } from "../commerce/money";

export type MyposConfig = {
  sid: string;
  wallet: string;
  keyIndex: string;
  privateKey: string;
  publicCert: string;
  sandbox: boolean;
};

export function myposConfigured(env: Env) {
  return Boolean(env.MYPOS_SID && env.MYPOS_WALLET && env.MYPOS_KEY_INDEX && env.MYPOS_PRIVATE_KEY && env.MYPOS_PUBLIC_CERT);
}

export function myposConfig(env: Env): MyposConfig | null {
  if (!myposConfigured(env)) return null;
  return {
    sid: env.MYPOS_SID!,
    wallet: env.MYPOS_WALLET!,
    keyIndex: env.MYPOS_KEY_INDEX!,
    privateKey: env.MYPOS_PRIVATE_KEY!,
    publicCert: env.MYPOS_PUBLIC_CERT!,
    sandbox: env.MYPOS_SANDBOX !== "false",
  };
}

export function myposCheckoutUrl(sandbox: boolean) {
  return sandbox ? "https://www.mypos.com/vmp/checkout-test" : "https://www.mypos.com/vmp/checkout";
}

function pemBody(pem: string) {
  return pem.replace(/-----BEGIN [^-]+-----/g, "").replace(/-----END [^-]+-----/g, "").replace(/\s+/g, "");
}

function b64ToBytes(value: string) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function bytesToB64(bytes: ArrayBuffer | Uint8Array) {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = "";
  for (const value of view) binary += String.fromCharCode(value);
  return btoa(binary);
}

function pkcs1ToPkcs8(pkcs1: Uint8Array) {
  const pkcs8Prefix = Uint8Array.from([
    0x30, 0x82, 0x00, 0x00, 0x02, 0x01, 0x00, 0x30, 0x0d,
    0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00,
    0x04, 0x82, 0x00, 0x00,
  ]);
  const total = pkcs8Prefix.length + pkcs1.length;
  const out = new Uint8Array(total);
  out.set(pkcs8Prefix);
  out[2] = ((total - 4) >> 8) & 0xff;
  out[3] = (total - 4) & 0xff;
  out[24] = (pkcs1.length >> 8) & 0xff;
  out[25] = pkcs1.length & 0xff;
  out.set(pkcs1, pkcs8Prefix.length);
  return out;
}

async function importPrivateKey(pem: string) {
  const der = b64ToBytes(pemBody(pem));
  const pkcs8 = pem.includes("BEGIN PRIVATE KEY") ? der : pkcs1ToPkcs8(der);
  return crypto.subtle.importKey("pkcs8", pkcs8, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
}

async function importPublicKey(pem: string) {
  const der = b64ToBytes(pemBody(pem));
  if (pem.includes("BEGIN CERTIFICATE")) {
    const spki = extractSpkiFromCertificate(der);
    return crypto.subtle.importKey("spki", spki, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  }
  return crypto.subtle.importKey("spki", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
}

function extractSpkiFromCertificate(cert: Uint8Array) {
  // Walk the certificate to the SubjectPublicKeyInfo sequence.
  let offset = 0;
  const readLen = () => {
    const first = cert[offset++];
    if (first < 0x80) return first;
    const count = first & 0x7f;
    let len = 0;
    for (let i = 0; i < count; i += 1) len = (len << 8) + cert[offset++];
    return len;
  };
  const enter = () => {
    if (cert[offset++] !== 0x30) throw new Error("Invalid certificate");
    readLen();
  };
  enter();
  enter();
  if (cert[offset] === 0xa0) {
    offset += 1;
    const len = readLen();
    offset += len;
  }
  offset += 1 + readLen(); // serial
  offset += 1 + readLen(); // signature alg
  offset += 1 + readLen(); // issuer
  offset += 1 + readLen(); // validity
  offset += 1 + readLen(); // subject
  const start = offset;
  if (cert[offset++] !== 0x30) throw new Error("Invalid SPKI");
  const len = readLen();
  return cert.slice(start, offset + len);
}

export function concatenateMyposValues(fields: Record<string, string>) {
  return Object.values(fields).join("-");
}

export async function signMyposFields(fields: Record<string, string>, privateKeyPem: string) {
  const payload = bytesToB64(new TextEncoder().encode(concatenateMyposValues(fields)));
  const key = await importPrivateKey(privateKeyPem);
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(payload));
  return bytesToB64(signature);
}

export async function verifyMyposFields(fields: Record<string, string>, signature: string, publicCert: string) {
  const unsigned = { ...fields };
  delete unsigned.Signature;
  const payload = bytesToB64(new TextEncoder().encode(concatenateMyposValues(unsigned)));
  const key = await importPublicKey(publicCert);
  return crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64ToBytes(signature), new TextEncoder().encode(payload));
}

export async function buildPurchaseFields(config: MyposConfig, input: {
  orderId: string;
  amountMinor: number;
  okUrl: string;
  cancelUrl: string;
  notifyUrl: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  items: { name: string; quantity: number; unitMinor: number }[];
  deliveryMinor: number;
}) {
  const fields: Record<string, string> = {
    IPCmethod: "IPCPurchase",
    IPCVersion: "1.4",
    IPCLanguage: "BG",
    SID: config.sid,
    WalletNumber: config.wallet,
    Amount: minorToDecimal(input.amountMinor),
    Currency: "EUR",
    OrderID: input.orderId,
    URL_OK: input.okUrl,
    URL_Cancel: input.cancelUrl,
    URL_Notify: input.notifyUrl,
    CardTokenRequest: "0",
    KeyIndex: config.keyIndex,
    PaymentParametersRequired: "1",
    PaymentMethod: "1",
    CustomerEmail: input.email,
    CustomerFirstNames: input.firstName,
    CustomerFamilyName: input.lastName,
    CustomerPhone: input.phone,
    CartItems: String(input.items.length),
  };
  input.items.forEach((item, index) => {
    const n = index + 1;
    fields[`Article_${n}`] = item.name.slice(0, 80);
    fields[`Quantity_${n}`] = String(item.quantity);
    fields[`Price_${n}`] = minorToDecimal(item.unitMinor);
    fields[`Amount_${n}`] = minorToDecimal(item.unitMinor * item.quantity);
    fields[`Currency_${n}`] = "EUR";
  });
  if (input.deliveryMinor > 0) fields.Delivery = minorToDecimal(input.deliveryMinor);
  fields.Signature = await signMyposFields(fields, config.privateKey);
  return fields;
}

export function splitCustomerName(name: string) {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return { firstName: parts[0], lastName: parts[0] };
  return { firstName: parts.slice(0, -1).join(" "), lastName: parts.at(-1)! };
}
