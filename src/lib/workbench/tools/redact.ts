import { need, type SimpleTool } from "./core";

/**
 * Mask secrets in a log or config before sharing it (a ticket, a chat, the AI
 * assistant). Works from known formats and secret-sounding names, so read the
 * result before sharing: an unusual secret can still slip through.
 */
const TOKENS: [RegExp, string][] = [
  [/-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----[\s\S]*?-----END (?:[A-Z]+ )*PRIVATE KEY-----/g, "PRIVATE KEY"],
  [/\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g, "AWS KEY ID"],
  [/\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36}\b|\bgithub_pat_[A-Za-z0-9_]{50,}/g, "GITHUB TOKEN"],
  [/\bglpat-[A-Za-z0-9_-]{20}\b/g, "GITLAB TOKEN"],
  [/\bxox[abprs]-[A-Za-z0-9-]{10,}/g, "SLACK TOKEN"],
  [/\b(?:sk|rk)_live_[A-Za-z0-9]{16,}/g, "STRIPE KEY"],
  [/\bAIza[0-9A-Za-z_-]{35}\b/g, "GOOGLE KEY"],
  [/\bnpm_[A-Za-z0-9]{36}\b/g, "NPM TOKEN"],
  [/\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g, "JWT"],
];

export function redactSecrets(input: string, opts: { emails?: boolean; ips?: boolean } = {}): string {
  let s = input;
  for (const [re, name] of TOKENS) s = s.replace(re, `[${name}]`);
  s = s
    // Azure keys and SAS signatures: keep the name, hide the value
    .replace(/\b(AccountKey|SharedAccessKey|SharedAccessSignature)=[^;\s"']+/gi, "$1=[REDACTED]")
    .replace(/([?&](?:sig|x-amz-signature|x-amz-credential|x-amz-security-token|x-goog-signature)=)[^\s&"']+/gi, "$1[REDACTED]")
    // user:password@ inside an address
    .replace(/\b([a-z][\w+.-]{0,20}:\/\/[^\s:/@]{0,200}:)(?![$<{])[^\s@/]{1,500}@/gi, "$1[REDACTED]@")
    // Authorization headers and bare bearer tokens
    .replace(/\b(authorization["']?\s*[:=]\s*["']?(?:basic|bearer|digest|token|apikey)\s+)(?![[$])[^\s"']+/gi, "$1[REDACTED]")
    .replace(/\b(bearer\s+)(?![[$])(?=[^\s"']{0,40}\d)[\w.~+/=-]{12,}/gi, "$1[REDACTED]")
    // name = value where the name sounds secret
    .replace(
      /(\b[\w.-]{0,40}?(?:password|passwd|passphrase|pwd|secret|credential|token(?!s)|(?:api|access|account|private|shared|master|encryption)[_-]?key)[\w.-]{0,30}["']?\s{0,5}[:=]\s{0,5})("(?:[^"\\\n]|\\.)*"|'[^'\n]*'|[^\s"',;&]+)/gi,
      (m: string, k: string, v: string) => (/^["']?\[[A-Z]/.test(v) || /^["']{2}$/.test(v) || /^["']?[$<{]/.test(v) ? m : k + (/["']/.test(v[0]) ? `${v[0]}[REDACTED]${v[0]}` : "[REDACTED]")),
    );
  if (opts.emails) s = s.replace(/[\w.+-]+@[\w-]+\.[\w.-]*\w/g, "[EMAIL]");
  if (opts.ips) s = s.replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, "[IP]");
  return s;
}

export const redactTool: SimpleTool = {
  input: "text",
  filename: "cleaned.txt",
  inputLabel: "Log, config or command",
  sample:
    "2026-12-24 10:00:01 connecting to postgres://app:s3cretpw@db.internal:5432/orders\nexport AWS_ACCESS_KEY_ID=AKIAIOSFODNN7EXAMPLE\nDB_PASSWORD=sample-pass-123\nStorage: DefaultEndpointsProtocol=https;AccountName=acct;AccountKey=Zm9vYmFyYmF6cXV4Zm9vYmFy==\ncurl -H 'Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0In0.c2lnbmF0dXJlLXNhbXBsZQ' https://api.example.com\nrequest from alice@example.com at 203.0.113.7",
  options: [
    { key: "emails", label: "Also hide email addresses", type: "checkbox", default: false },
    { key: "ips", label: "Also hide IP addresses", type: "checkbox", default: false },
  ],
  note: "This catches common formats and secret-sounding names, not everything. Read the result before you share it. If a real secret was ever shared, revoke it: hiding it now doesn't undo that.",
  run: (s, o) => {
    need(s.trim(), "Paste the text to clean.");
    return redactSecrets(s, { emails: Boolean(o.emails), ips: Boolean(o.ips) });
  },
};
