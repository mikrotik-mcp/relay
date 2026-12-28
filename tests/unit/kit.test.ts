import { expect, test } from "bun:test";
import { readFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";

test("all documented Agents Kit families are imported from Relay's client entry", () => {
  const root = resolve(import.meta.dir, "../../apps/web/src");
  const scanner = new Bun.Transpiler({ loader: "tsx" });
  const reachable = new Set<string>();
  function walk(file: string) {
    if (reachable.has(file)) return;
    reachable.add(file);
    for (const { path } of scanner.scanImports(readFileSync(file, "utf8"))) {
      if (!path.startsWith("@/") && !path.startsWith(".")) continue;
      const target = path.startsWith("@/")
        ? resolve(root, path.slice(2))
        : resolve(dirname(file), path);
      const match = [".tsx", ".ts", "/index.tsx", "/index.ts", ""]
        .map((ext) => target + ext)
        .find((p) => /\.tsx?$/.test(p) && existsSync(p));
      if (match) walk(match);
    }
  }
  walk(resolve(root, "main.tsx"));
  const doc = readFileSync(
    resolve(root, "../../../docs/agents-kit.md"),
    "utf8",
  );
  const entries = [
    ...doc.matchAll(
      /components#([\w-]+)\).+?\(\.\.\/apps\/web\/src\/(components\/.+?\.tsx)\)/g,
    ),
  ];
  expect(entries).toHaveLength(113);
  expect(new Set(entries.map((m) => m[1])).size).toBe(113);
  for (const [, family, path] of entries)
    expect(reachable.has(resolve(root, path)), family).toBe(true);
});

test("Relay uses shared select components instead of native dropdowns", () => {
  const root = resolve(import.meta.dir, "../../apps/web/src");
  const files = new Bun.Glob("**/*.{tsx,jsx,html}");
  const native = [...files.scanSync(root)].filter((file) =>
    /<select(?=[\s/>])/.test(readFileSync(resolve(root, file), "utf8")),
  );
  expect(native).toEqual([]);
});
