// Cloudflare Workers rejects Web Crypto PBKDF2 above 100,000 iterations.
const PBKDF2_ITERATIONS = 100_000;
const PBKDF2_MAX_ITERATIONS = 100_000;

function bytes(value: string) {
  return new TextEncoder().encode(value);
}

function hex(buffer: ArrayBuffer | Uint8Array) {
  return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function fromHex(value: string) {
  const bytesOut = new Uint8Array(value.length / 2);
  for (let index = 0; index < bytesOut.length; index += 1) {
    bytesOut[index] = Number.parseInt(value.slice(index * 2, index * 2 + 2), 16);
  }
  return bytesOut;
}

export function timingSafeEqual(left: string, right: string) {
  if (left.length !== right.length) return false;
  let mismatch = 0;
  for (let index = 0; index < left.length; index += 1) mismatch |= left.charCodeAt(index) ^ right.charCodeAt(index);
  return mismatch === 0;
}

async function sha256(value: string) {
  return hex(await crypto.subtle.digest("SHA-256", bytes(value)));
}

async function pbkdf2(password: string, salt: Uint8Array, iterations: number) {
  const key = await crypto.subtle.importKey("raw", bytes(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: new Uint8Array(salt), iterations },
    key,
    256,
  );
  return hex(bits);
}

export async function passwordHash(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const digest = await pbkdf2(password, salt, PBKDF2_ITERATIONS);
  return `pbkdf2$sha256$${PBKDF2_ITERATIONS}$${hex(salt)}$${digest}`;
}

export async function verifyPassword(password: string, stored: string) {
  const parts = stored.split("$");
  if (parts[0] === "pbkdf2" && parts[1] === "sha256" && parts[2] && parts[3] && parts[4]) {
    const iterations = Number(parts[2]);
    if (!Number.isInteger(iterations) || iterations < 100_000 || iterations > PBKDF2_MAX_ITERATIONS) return false;
    const digest = await pbkdf2(password, fromHex(parts[3]), iterations);
    return timingSafeEqual(digest, parts[4]);
  }
  if (parts[0] === "sha256" && parts[1] && parts[2]) {
    return timingSafeEqual(await sha256(`${parts[1]}:${password}`), parts[2]);
  }
  return false;
}
