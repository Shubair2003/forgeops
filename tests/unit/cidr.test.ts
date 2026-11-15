import { describe as suite, expect, it } from "vitest";
import { CidrError, contains, describe, findOverlaps, intToIp, ipToInt, overlaps, prefixForHosts, split } from "@/lib/workbench/cidr";

suite("CIDR calculator", () => {
  it("converts addresses both ways", () => {
    expect(ipToInt("10.0.0.1")).toBe(167772161);
    expect(intToIp(ipToInt("192.168.255.254"))).toBe("192.168.255.254");
    expect(ipToInt("255.255.255.255")).toBe(4294967295);
  });

  it("describes a /24", () => {
    const i = describe("192.168.1.0/24");
    expect(i).toMatchObject({ network: "192.168.1.0", broadcast: "192.168.1.255", netmask: "255.255.255.0", wildcard: "0.0.0.255", firstHost: "192.168.1.1", lastHost: "192.168.1.254", total: 256, usable: 254, azureUsable: 251, awsUsable: 251, isPrivate: true });
  });

  it("normalises an address that is not the network address", () => {
    const i = describe("10.20.5.9/27");
    expect(i.cidr).toBe("10.20.5.0/27");
    expect(i.normalised).toBe(true);
    expect(i.usable).toBe(30);
    expect(i.azureUsable).toBe(27); // 32 addresses minus the 5 Azure reserves
  });

  it("handles the edge prefixes", () => {
    expect(describe("10.0.0.0/32").usable).toBe(1);
    expect(describe("10.0.0.0/31").usable).toBe(2);
    expect(describe("10.0.0.0/30").azureUsable).toBeNull(); // below Azure's /29 minimum
    expect(describe("0.0.0.0/0").total).toBe(4294967296);
    expect(describe("8.8.8.0/24").isPrivate).toBe(false);
  });

  it("splits a block into equal subnets", () => {
    const subnets = split("10.20.0.0/22", 24);
    expect(subnets.map((s) => s.cidr)).toEqual(["10.20.0.0/24", "10.20.1.0/24", "10.20.2.0/24", "10.20.3.0/24"]);
    expect(split("10.0.0.0/24", 26)).toHaveLength(4);
  });

  it("refuses impossible or enormous splits", () => {
    expect(() => split("10.0.0.0/24", 20)).toThrow(CidrError);
    expect(() => split("10.0.0.0/8", 24)).toThrow(/65,536/);
  });

  it("detects overlaps, including containment", () => {
    expect(overlaps("10.0.0.0/16", "10.0.128.0/17")).toBe(true);
    expect(overlaps("10.0.0.0/16", "10.1.0.0/16")).toBe(false);
    expect(findOverlaps(["10.10.0.0/16", "10.20.0.0/16", "10.20.128.0/17"])).toEqual([{ a: "10.20.0.0/16", b: "10.20.128.0/17", contains: "a" }]);
  });

  it("checks membership and sizes a subnet for a host count", () => {
    expect(contains("10.0.0.0/24", "10.0.0.200")).toBe(true);
    expect(contains("10.0.0.0/24", "10.0.1.1")).toBe(false);
    expect(prefixForHosts(50, 5)).toBe(26); // 64 addresses, 59 usable in Azure
    expect(prefixForHosts(60, 5)).toBe(25);
    expect(prefixForHosts(254)).toBe(24);
  });

  it("rejects malformed input with a clear message", () => {
    expect(() => describe("300.1.1.1/24")).toThrow(/0 to 255/);
    expect(() => describe("10.0.0.0/33")).toThrow(/between 0 and 32/);
    expect(() => describe("10.0.0.0")).toThrow(/CIDR form/);
    expect(() => describe("not-an-ip/24")).toThrow(CidrError);
  });
});
