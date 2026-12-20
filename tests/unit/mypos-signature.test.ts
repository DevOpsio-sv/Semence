import { describe, expect, it } from "vitest";
import { signMyposFields, verifyMyposFields } from "../../app/modules/payments/mypos.server";

async function keys() {
  const pair = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
  const pkcs8 = await crypto.subtle.exportKey("pkcs8", pair.privateKey);
  const spki = await crypto.subtle.exportKey("spki", pair.publicKey);
  const pem = (label: string, buf: ArrayBuffer) => {
    const bytes = new Uint8Array(buf);
    let binary = "";
    for (const value of bytes) binary += String.fromCharCode(value);
    return `-----BEGIN ${label}-----\n${btoa(binary)}\n-----END ${label}-----`;
  };
  return { privateKey: pem("PRIVATE KEY", pkcs8), publicCert: pem("PUBLIC KEY", spki) };
}

describe("myPOS signatures", () => {
  it("signs and verifies payloads and rejects tampering", async () => {
    const { privateKey, publicCert } = await keys();
    const fields = { IPCmethod: "IPCPurchase", Amount: "1.20", Currency: "EUR", OrderID: "SEM-TEST" };
    const signature = await signMyposFields(fields, privateKey);
    expect(await verifyMyposFields({ ...fields, Signature: signature }, signature, publicCert)).toBe(true);
    expect(await verifyMyposFields({ ...fields, Amount: "9.99", Signature: signature }, signature, publicCert)).toBe(false);
  });
});
