import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { AppError } from "@/lib/errors";
import { dataDir } from "./paths";

/**
 * Encryption for the optional AI API key stored in the database.
 *
 * The key is encrypted with AES-256-GCM. The encryption key comes from the
 * FORGEOPS_SECRET environment variable when set, otherwise from
 * data/secret.key, which is created on first use with owner-only permissions.
 * This protects the key inside database backups and exports that leave the
 * machine. It does not protect against someone who can read the data directory.
 */
function masterKey(): Buffer {
  const fromEnv = process.env.FORGEOPS_SECRET;
  if (fromEnv) return crypto.createHash("sha256").update(fromEnv).digest();
  const file = path.join(dataDir(), "secret.key");
  if (!fs.existsSync(file)) fs.writeFileSync(file, crypto.randomBytes(32).toString("base64"), { mode: 0o600 });
  const key = Buffer.from(fs.readFileSync(file, "utf8").trim(), "base64");
  if (key.length !== 32) throw new AppError("data/secret.key is damaged. Delete it and enter the API key again.");
  return key;
}

export function encryptSecret(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", masterKey(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString("base64")).join(":");
}

export function decryptSecret(stored: string): string {
  const [iv, tag, data] = stored.split(":").map((p) => Buffer.from(p, "base64"));
  if (!iv || !tag || !data) throw new AppError("The stored API key is unreadable. Enter it again in Settings.");
  try {
    const decipher = crypto.createDecipheriv("aes-256-gcm", masterKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
  } catch {
    throw new AppError("The stored API key could not be decrypted (the encryption key has changed). Enter it again in Settings.");
  }
}

/** "sk-ant-…a1b2": enough to recognise a key without revealing it. */
export function maskSecret(plain: string): string {
  return plain.length <= 8 ? "••••" : `${plain.slice(0, 6)}…${plain.slice(-4)}`;
}
