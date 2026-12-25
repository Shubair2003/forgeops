import { b64ToBytes, bytesToB64, need, strictUtf8, ToolInputError, utf8, type SimpleTool } from "./core";

export function base64(input: string, mode: string, urlSafe: boolean): string {
  if (mode === "Encode") {
    const b = bytesToB64(utf8(input));
    return urlSafe ? b.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") : b;
  }
  need(input.trim(), "Paste Base64 text to decode.");
  try {
    return strictUtf8(b64ToBytes(input));
  } catch (e) {
    if (e instanceof ToolInputError) throw e;
    throw new ToolInputError("That decodes to binary data, not text.");
  }
}

export const base64Tool: SimpleTool = {
  input: "text",
  inputLabel: "Text",
  sample: "sample-password",
  options: [
    { key: "mode", label: "Do", type: "select", default: "Encode", choices: ["Encode", "Decode"] },
    { key: "url", label: "URL-safe (- and _ instead of + and /)", type: "checkbox", default: false },
  ],
  note: "Base64 is encoding, not encryption: anyone can decode it. That's why a Kubernetes Secret's data is readable by anyone who can read the Secret.",
  run: (s, o) => base64(s, String(o.mode), Boolean(o.url)),
};
