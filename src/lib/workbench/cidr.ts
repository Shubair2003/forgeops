/** IPv4 CIDR arithmetic. Pure functions on unsigned 32-bit integers. */

export class CidrError extends Error {}

export type Cidr = { ip: number; prefix: number };

export function ipToInt(ip: string): number {
  const parts = ip.trim().split(".");
  if (parts.length !== 4) throw new CidrError(`“${ip}” is not an IPv4 address.`);
  let n = 0;
  for (const p of parts) {
    if (!/^\d{1,3}$/.test(p) || Number(p) > 255) throw new CidrError(`“${ip}” is not an IPv4 address: each part must be 0 to 255.`);
    n = n * 256 + Number(p);
  }
  return n >>> 0;
}

export function intToIp(n: number): string {
  return [24, 16, 8, 0].map((s) => (n >>> s) & 255).join(".");
}

export function maskOf(prefix: number): number {
  return prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
}

export function parseCidr(input: string): Cidr {
  const m = /^\s*([\d.]+)\s*\/\s*(\d{1,2})\s*$/.exec(input);
  if (!m) throw new CidrError(`“${input.trim()}” is not in CIDR form. Use an address and prefix, for example 10.0.0.0/24.`);
  const prefix = Number(m[2]);
  if (prefix > 32) throw new CidrError("The prefix must be between 0 and 32.");
  return { ip: ipToInt(m[1]), prefix };
}

export type CidrInfo = {
  input: string;
  /** The block in canonical form (host bits cleared). */
  cidr: string;
  /** True when the address given was not the network address. */
  normalised: boolean;
  network: string;
  broadcast: string;
  netmask: string;
  wildcard: string;
  firstHost: string;
  lastHost: string;
  total: number;
  /** Usable hosts by the classic rule (network and broadcast excluded, except /31 and /32). */
  usable: number;
  /** Usable in an Azure subnet: five addresses are reserved. Null below the /29 minimum. */
  azureUsable: number | null;
  /** Usable in an AWS subnet: five addresses are reserved. Null outside /16 to /28. */
  awsUsable: number | null;
  prefix: number;
  ipClass: string;
  isPrivate: boolean;
};

export function describe(input: string): CidrInfo {
  const { ip, prefix } = parseCidr(input);
  const mask = maskOf(prefix);
  const network = (ip & mask) >>> 0;
  const broadcast = (network | (~mask >>> 0)) >>> 0;
  const total = 2 ** (32 - prefix);
  const usable = prefix === 32 ? 1 : prefix === 31 ? 2 : total - 2;
  const first = prefix >= 31 ? network : network + 1;
  const last = prefix >= 31 ? broadcast : broadcast - 1;
  const a = network >>> 24;
  const b = (network >>> 16) & 255;
  const isPrivate = a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
  return {
    input: input.trim(),
    cidr: `${intToIp(network)}/${prefix}`,
    normalised: network !== ip,
    network: intToIp(network),
    broadcast: intToIp(broadcast),
    netmask: intToIp(mask),
    wildcard: intToIp(~mask >>> 0),
    firstHost: intToIp(first),
    lastHost: intToIp(last),
    total,
    usable,
    azureUsable: prefix <= 29 ? total - 5 : null,
    awsUsable: prefix >= 16 && prefix <= 28 ? total - 5 : null,
    prefix,
    ipClass: a < 128 ? "A" : a < 192 ? "B" : a < 224 ? "C" : a < 240 ? "D (multicast)" : "E (reserved)",
    isPrivate,
  };
}

export const MAX_SPLIT = 1024;

/** Divide a block into equal subnets of `newPrefix`. */
export function split(input: string, newPrefix: number): CidrInfo[] {
  const { ip, prefix } = parseCidr(input);
  if (!Number.isInteger(newPrefix) || newPrefix < prefix || newPrefix > 32) throw new CidrError(`The new prefix must be between /${prefix} and /32.`);
  const count = 2 ** (newPrefix - prefix);
  if (count > MAX_SPLIT) throw new CidrError(`That would create ${count.toLocaleString()} subnets. Choose a prefix that gives ${MAX_SPLIT} or fewer.`);
  const network = (ip & maskOf(prefix)) >>> 0;
  const size = 2 ** (32 - newPrefix);
  return Array.from({ length: count }, (_, i) => describe(`${intToIp(network + i * size)}/${newPrefix}`));
}

function range(c: Cidr): [number, number] {
  const mask = maskOf(c.prefix);
  const start = (c.ip & mask) >>> 0;
  return [start, (start | (~mask >>> 0)) >>> 0];
}

export function overlaps(a: string, b: string): boolean {
  const [as, ae] = range(parseCidr(a));
  const [bs, be] = range(parseCidr(b));
  return as <= be && bs <= ae;
}

/** Every overlapping pair in a list of blocks. */
export function findOverlaps(list: string[]): { a: string; b: string; contains: "a" | "b" | "partial" }[] {
  const out: { a: string; b: string; contains: "a" | "b" | "partial" }[] = [];
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      if (!overlaps(list[i], list[j])) continue;
      const [as, ae] = range(parseCidr(list[i]));
      const [bs, be] = range(parseCidr(list[j]));
      out.push({ a: list[i], b: list[j], contains: as <= bs && ae >= be ? "a" : bs <= as && be >= ae ? "b" : "partial" });
    }
  }
  return out;
}

export function contains(cidr: string, ip: string): boolean {
  const [s, e] = range(parseCidr(cidr));
  const n = ipToInt(ip);
  return n >= s && n <= e;
}

/** Smallest prefix (largest block) that still gives `hosts` usable addresses, with an optional per-subnet reservation. */
export function prefixForHosts(hosts: number, reserved = 2): number {
  if (!Number.isFinite(hosts) || hosts < 1) throw new CidrError("Hosts must be a positive number.");
  for (let prefix = 32; prefix >= 0; prefix--) {
    if (2 ** (32 - prefix) - reserved >= hosts) return prefix;
  }
  throw new CidrError("That many hosts does not fit in IPv4.");
}
