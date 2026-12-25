import { b64ToBytes, hex, need, ToolInputError, type SimpleTool } from "./core";

/** A DER (ASN.1) element: tag, value, and children for constructed types. */
type Der = { tag: number; v: Uint8Array; end: number; k?: Der[] };

const damaged = "This certificate is damaged or cut short.";

function der(b: Uint8Array, p = 0, depth = 0): Der {
  need(depth < 40 && p + 2 <= b.length, damaged);
  const tag = b[p];
  let n = b[p + 1];
  let h = 2;
  if (n & 128) {
    const k = n & 127;
    need(k > 0 && k < 5 && p + 2 + k <= b.length, damaged);
    n = 0;
    for (let i = 0; i < k; i++) n = n * 256 + b[p + 2 + i];
    h += k;
  }
  need(p + h + n <= b.length, damaged);
  const v = b.subarray(p + h, p + h + n);
  const e: Der = { tag, v, end: p + h + n };
  if (tag & 32) {
    e.k = [];
    for (let i = 0; i < v.length; ) {
      const c = der(v, i, depth + 1);
      e.k.push(c);
      i = c.end;
    }
  }
  return e;
}

function oid(v: Uint8Array): string {
  const o: number[] = [];
  let n = 0;
  for (const b of v) {
    n = n * 128 + (b & 127);
    if (!(b & 128)) {
      o.push(n);
      n = 0;
    }
  }
  const first = Math.min(2, Math.floor(o[0] / 40));
  return [first, o[0] - 40 * first, ...o.slice(1)].join(".");
}

const NAMES: Record<string, string> = { "2.5.4.3": "CN", "2.5.4.6": "C", "2.5.4.7": "L", "2.5.4.8": "ST", "2.5.4.10": "O", "2.5.4.11": "OU" };
const CURVES: Record<string, string> = { "1.2.840.10045.3.1.7": "P-256", "1.3.132.0.34": "P-384", "1.3.132.0.35": "P-521" };

const text = (e: Der) => (e.tag === 0x1e ? new TextDecoder("utf-16be").decode(e.v) : new TextDecoder().decode(e.v));
const name = (e: Der) => (e.k ?? []).flatMap((r) => r.k ?? []).map((a) => `${NAMES[oid(a.k![0].v)] ?? oid(a.k![0].v)}=${text(a.k![1])}`).join(", ");
function time(e: Der): Date {
  let t = text(e);
  if (e.tag === 0x17) t = (+t.slice(0, 2) < 50 ? "20" : "19") + t; // UTCTime has a two-digit year
  return new Date(`${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8)}T${t.slice(8, 10)}:${t.slice(10, 12)}:${t.slice(12, 14)}Z`);
}

function describe(b: Uint8Array, now: number): Omit<CertInfo, "sha256"> {
  let t: Der[];
  try {
    t = der(b).k![0].k!;
  } catch (e) {
    throw e instanceof ToolInputError ? e : new ToolInputError(damaged);
  }
  try {
    const i = t[0].tag === 0xa0 ? 1 : 0; // version is optional
    const issuer = name(t[i + 2]);
    const notBefore = time(t[i + 3].k![0]);
    const notAfter = time(t[i + 3].k![1]);
    const subject = name(t[i + 4]);
    const keyInfo = t[i + 5];
    const keyOid = oid(keyInfo.k![0].k![0].v);
    let names: string[] = [];
    let isCa = false;
    const ext = t.find((e) => e.tag === 0xa3);
    for (const x of ext ? ext.k![0].k! : []) {
      const o = oid(x.k![0].v);
      const v = x.k!.at(-1)!.v;
      if (o === "2.5.29.17")
        names = (der(v).k ?? [])
          .map((n) => (n.tag === 0x87 ? (n.v.length === 4 ? [...n.v].join(".") : hex(n.v).match(/.{4}/g)!.join(":")) : n.tag & 32 ? "" : new TextDecoder().decode(n.v)))
          .filter(Boolean);
      if (o === "2.5.29.19") isCa = Boolean(der(v).k?.[0]?.v?.[0]);
    }
    const key =
      keyOid === "1.2.840.113549.1.1.1"
        ? `RSA, ${(der(keyInfo.k![1].v.subarray(1)).k![0].v.length - 1) * 8} bits`
        : keyOid === "1.2.840.10045.2.1"
          ? `Elliptic curve ${CURVES[oid(keyInfo.k![0].k![1].v)] ?? ""}`.trim()
          : keyOid === "1.3.101.112"
            ? "Ed25519"
            : keyOid;
    return { subject, issuer, notBefore, notAfter, daysLeft: Math.floor((notAfter.getTime() - now) / 864e5), names, key, isCa, serial: hex(t[i].v).replace(/^00(?=.)/, "") };
  } catch (e) {
    throw e instanceof ToolInputError ? e : new ToolInputError("This doesn't look like an X.509 certificate.");
  }
}

export type CertInfo = { subject: string; issuer: string; notBefore: Date; notAfter: Date; daysLeft: number; names: string[]; key: string; isCa: boolean; serial: string; sha256: string };

export async function readCertificates(pem: string, now = Date.now()): Promise<CertInfo[]> {
  const blocks = [...pem.matchAll(/-----BEGIN (?:TRUSTED |X509 )?CERTIFICATE-----([\s\S]*?)-----END/g)].map((m) => m[1]);
  need(blocks.length, "Paste a certificate, from -----BEGIN CERTIFICATE----- to the END line. (Get one with: openssl s_client -connect host:443 -showcerts)");
  need(blocks.length <= 20, "Paste at most 20 certificates at a time.");
  const out: CertInfo[] = [];
  for (const block of blocks) {
    let b: Uint8Array;
    try {
      b = b64ToBytes(block);
    } catch {
      throw new ToolInputError("This certificate has characters that don't belong.");
    }
    const info = describe(b, now);
    out.push({ ...info, sha256: hex(new Uint8Array(await crypto.subtle.digest("SHA-256", b as BufferSource))) });
  }
  return out;
}

const fmt = (d: Date) => `${d.toISOString().slice(0, 16).replace("T", " ")} UTC`;

export const certificateTool: SimpleTool = {
  input: "text",
  inputLabel: "Certificate (PEM)",
  note: "Reads the certificate only. It doesn't check the chain or whether it was revoked; for a live site use: openssl s_client -connect host:443 -servername host",
  sample:
    "-----BEGIN CERTIFICATE-----\nMIIB1TCCAXugAwIBAgIUDWxWI8JvFTsr+Vni73IUWUWmT4MwCgYIKoZIzj0EAwIw\nOTELMAkGA1UEBhMCSU4xFDASBgNVBAoMC0V4YW1wbGUgTHRkMRQwEgYDVQQDDAtl\neGFtcGxlLmNvbTAeFw0yNjEyMjQxMzQzNDdaFw0zNjEyMjExMzQzNDdaMDkxCzAJ\nBgNVBAYTAklOMRQwEgYDVQQKDAtFeGFtcGxlIEx0ZDEUMBIGA1UEAwwLZXhhbXBs\nZS5jb20wWTATBgcqhkjOPQIBBggqhkjOPQMBBwNCAARa+zTWBk9cgUxKzKze0RZj\ni2q8EIdG+jyxKOTNHvR2cyXJLJx5G+Mq8P0UFKTnwPiSr4rYp4toOaxrBOA9d8tc\no2EwXzAdBgNVHQ4EFgQUEikU/bCImcvk0FdBchYRVHWYvacwDwYDVR0TAQH/BAUw\nAwEB/zAtBgNVHREEJjAkggtleGFtcGxlLmNvbYIPd3d3LmV4YW1wbGUuY29thwQK\nAAABMAoGCCqGSM49BAMCA0gAMEUCIQC9f6YlG01J8j+xnbEejK7oui7f2ORNYrKs\nlz9RD2zGfQIgYTCUBaC6QQ3M703SpqwUtV8dWoX534y5GkljUOMM4Q4=\n-----END CERTIFICATE-----",
  run: async (s) =>
    (await readCertificates(s))
      .map((c) =>
        [
          `For: ${c.subject || "(empty)"}`,
          `Issued by: ${c.issuer}${c.subject === c.issuer ? " (itself: self-signed)" : ""}`,
          `Valid from: ${fmt(c.notBefore)}`,
          `Valid until: ${fmt(c.notAfter)} (${c.daysLeft < 0 ? `expired ${-c.daysLeft} days ago` : `${c.daysLeft} days left`})`,
          ...(c.names.length ? [`Names it covers: ${c.names.join(", ")}`] : ["Names it covers: none listed. Browsers ignore the CN and need these."]),
          `Key: ${c.key}`,
          `Can sign other certificates (CA): ${c.isCa ? "yes" : "no"}`,
          `Serial: ${c.serial}`,
          `SHA-256 fingerprint: ${c.sha256}`,
        ].join("\n"),
      )
      .join("\n\n"),
};
