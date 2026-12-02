/// <reference types="vite/client" />

import { describe, expect, test } from "vitest";
import manifest from "@boxicons/core/icons.json";

// Every source file that can use an icon class, as text.
const sources = import.meta.glob("../{app,components}/**/*.tsx", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

// Boxicons utility classes that are not icons.
const UTILITIES = new Set(["bx-spin", "bx-tada", "bx-flashing", "bx-burst"]);

describe("icons", () => {
  test("every bx-* class names a real Boxicons icon (a missing one renders blank)", () => {
    const known = new Set<string>(
      (manifest as { icons: Array<string | { name: string }> }).icons.map((icon) =>
        typeof icon === "string" ? icon : icon.name,
      ),
    );
    const missing: string[] = [];
    for (const [file, text] of Object.entries(sources)) {
      for (const [name] of text.matchAll(/\bbx-[a-z0-9]+(?:-[a-z0-9]+)*/g)) {
        if (!known.has(name) && !UTILITIES.has(name)) missing.push(`${name} in ${file}`);
      }
    }
    expect(missing).toEqual([]);
  });
});
