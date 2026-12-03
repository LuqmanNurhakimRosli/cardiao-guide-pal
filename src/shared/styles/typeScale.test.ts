import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const TINY = /text-\[(?:8|9|10|10\.5|8\.5|11)(?:px)?\]/;
// Files exempt from the floor (none remain).
const ALLOW: string[] = [];

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (p.endsWith(".tsx")) out.push(p);
  }
  return out;
}

describe("type scale floor", () => {
  it("has no text smaller than 12px", () => {
    const offenders = walk("src")
      .filter((f) => !ALLOW.some((a) => f.replaceAll("\\", "/").endsWith(a)))
      .filter((f) => TINY.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });
});
