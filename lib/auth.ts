import crypto from "crypto";

export const ADMIN_COOKIE_NAME = "emu_mathlab_admin";

function getAdminPin(): string {
  return process.env.ADMIN_PIN || "4110";
}

function getSessionSecret(): string {
  return process.env.ADMIN_SESSION_SECRET || "emu-mathlab-411-pray-harrold-secret";
}

export function verifyAdminPin(pin: string): boolean {
  const expected = Buffer.from(getAdminPin(), "utf8");
  const actual = Buffer.from(String(pin || "").trim(), "utf8");
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

export function createSessionToken(): string {
  const payload = `admin:${Date.now()}`;
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(payload)
    .digest("hex");
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string | undefined | null): boolean {
  if (!token) return false;
  const lastDot = token.lastIndexOf(".");
  if (lastDot <= 0) return false;
  const payload = token.slice(0, lastDot);
  const sig = token.slice(lastDot + 1);
  const expectedSig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(payload)
    .digest("hex");

  const sigBuf = Buffer.from(sig, "utf8");
  const expBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

export function parseCookie(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) {
      return decodeURIComponent(rest.join("="));
    }
  }
  return null;
}

export function isAdminRequest(request: Request): boolean {
  const token = parseCookie(request.headers.get("cookie"), ADMIN_COOKIE_NAME);
  return verifySessionToken(token);
}
