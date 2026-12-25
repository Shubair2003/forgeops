import { b64ToBytes, need, strictUtf8, ToolInputError, utf8, type SimpleTool } from "./core";

function parts(token: string) {
  const p = token.trim().replace(/^Bearer\s+/i, "").split(".");
  need(p.length === 3, "A JWT has three parts separated by dots: header.payload.signature.");
  let header: Record<string, unknown>;
  let payload: Record<string, unknown>;
  try {
    [header, payload] = p.slice(0, 2).map((x) => JSON.parse(strictUtf8(b64ToBytes(x))) as Record<string, unknown>);
  } catch {
    throw new ToolInputError("This token's header or payload can't be read.");
  }
  need(header && typeof header === "object" && payload && typeof payload === "object", "This token's header or payload can't be read.");
  return { p, header, payload };
}

const CLAIMS: Record<string, string> = { iss: "issuer", sub: "subject", aud: "audience", exp: "expires", nbf: "not before", iat: "issued", jti: "token ID", oid: "Entra object ID", tid: "Entra tenant ID", azp: "client the token was issued to", repository: "GitHub repository", ref: "Git ref", job_workflow_ref: "workflow" };

/** Decode a JWT and, given its HMAC secret, check the signature. */
export async function inspectJwt(token: string, secret = "", now = Date.now()): Promise<string> {
  const { p, header, payload } = parts(token);
  const date = (k: string) => (typeof payload[k] === "number" ? `  ${k} (${CLAIMS[k]}): ${new Date((payload[k] as number) * 1000).toISOString().replace("T", " ").slice(0, 19)} UTC\n` : "");
  const known = Object.keys(payload).filter((k) => CLAIMS[k] && !["exp", "nbf", "iat"].includes(k));
  let verdict = "Signature not checked. Enter the secret to check an HS256, HS384 or HS512 token.";
  if (secret) {
    const alg = String(header.alg ?? "");
    need(/^HS(256|384|512)$/.test(alg), `Only HS256, HS384 and HS512 can be checked with a secret. This token uses ${alg || "no algorithm"}${/^(RS|ES|PS)/.test(alg) ? ", which needs the issuer's public key (for Entra ID and GitHub, from their JWKS endpoint)" : ""}.`);
    const key = await crypto.subtle.importKey("raw", utf8(secret) as BufferSource, { name: "HMAC", hash: `SHA-${alg.slice(2)}` }, false, ["verify"]);
    const ok = await crypto.subtle.verify("HMAC", key, b64ToBytes(p[2]) as BufferSource, utf8(`${p[0]}.${p[1]}`) as BufferSource);
    verdict = ok ? "The signature matches this secret." : "The signature does NOT match this secret.";
  }
  const exp = typeof payload.exp === "number" ? ((payload.exp as number) * 1000 < now ? "This token has expired." : "This token hasn't expired yet.") : "This token has no expiry (exp).";
  return [
    verdict,
    exp,
    header.alg === "none" ? "Warning: alg is “none”, so the token is not signed at all. Never accept these." : "",
    "",
    "HEADER",
    JSON.stringify(header, null, 2),
    "",
    "PAYLOAD",
    JSON.stringify(payload, null, 2),
    "",
    date("iat") + date("nbf") + date("exp") + known.map((k) => `  ${k}: ${CLAIMS[k]}\n`).join(""),
  ]
    .filter((l, i) => l !== "" || i > 2)
    .join("\n")
    .trimEnd();
}

export const jwtTool: SimpleTool = {
  input: "text",
  inputLabel: "Token (with or without “Bearer”)",
  sample: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c",
  options: [{ key: "secret", label: "Secret, to check an HS256 signature (optional)", type: "text", default: "" }],
  note: "Decoding needs no key: anyone holding a JWT can read it, so never put secrets in one. Nothing you paste leaves this computer.",
  run: (s, o) => inspectJwt(s, String(o.secret ?? "")),
};
