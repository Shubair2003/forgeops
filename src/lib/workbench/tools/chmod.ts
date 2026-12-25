import { need, type SimpleTool } from "./core";

export function chmod(input: string): string {
  const s = input.trim();
  let n = 0;
  if (/^[0-7]{3,4}$/.test(s)) n = parseInt(s, 8);
  else {
    const m = /^[-dlbcps]?([r-][w-][xsS-])([r-][w-][xsS-])([r-][w-][xtT-])[.+@]?$/.exec(s);
    need(m, "Enter something like 755, 0644 or rwxr-xr-x (as shown by ls -l).");
    m.slice(1).forEach((g, i) => {
      const shift = 6 - i * 3;
      if (g[0] === "r") n |= 4 << shift;
      if (g[1] === "w") n |= 2 << shift;
      if (/[xst]/.test(g[2])) n |= 1 << shift;
      if (/[sStT]/.test(g[2])) n |= [2048, 1024, 512][i];
    });
  }
  const special = [2048, 1024, 512];
  const letters = [6, 3, 0]
    .map((shift, i) => {
      const bits = (n >> shift) & 7;
      const x = bits & 1;
      const sp = n & special[i];
      return (bits & 4 ? "r" : "-") + (bits & 2 ? "w" : "-") + (sp ? (i === 2 ? (x ? "t" : "T") : x ? "s" : "S") : x ? "x" : "-");
    })
    .join("");
  const words = (b: number) => [b & 4 && "read", b & 2 && "write", b & 1 && "run (or open, for a folder)"].filter(Boolean).join(", ") || "nothing";
  const num = n > 511 ? n.toString(8).padStart(4, "0") : n.toString(8).padStart(3, "0");
  const specials = [n & 2048 && "setuid (runs as the file's owner)", n & 1024 && "setgid (runs as the group; in a folder, new files take its group)", n & 512 && "sticky (in a folder, only a file's owner can delete it)"].filter(Boolean);
  return [
    `Number: ${num}`,
    `Letters: ${letters}`,
    `Command: chmod ${num} FILE`,
    "",
    `Owner: ${words((n >> 6) & 7)}`,
    `Group: ${words((n >> 3) & 7)}`,
    `Everyone else: ${words(n & 7)}`,
    ...(specials.length ? [`Special: ${specials.join("; ")}`] : []),
    ...(n & 2 ? ["", "Take care: anyone on the machine can change this file."] : []),
  ].join("\n");
}

export const chmodTool: SimpleTool = { input: "text", inputLabel: "Permissions (755 or rwxr-xr-x)", sample: "755", run: (s) => chmod(s) };
