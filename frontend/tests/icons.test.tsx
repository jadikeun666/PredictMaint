import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { Icon } from "../src/components/Icon";

function tsxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? tsxFiles(p) : p.endsWith(".tsx") ? [p] : [];
  });
}

describe("ikon", () => {
  it("Icon merender svg dekoratif", () => {
    const { container } = render(<Icon name="warn" />);
    const svg = container.querySelector("svg");
    expect(svg?.getAttribute("aria-hidden")).toBe("true");
    expect(svg?.querySelector("path")?.getAttribute("d")).toBeTruthy();
  });

  it("tidak ada ikon karakter di JSX (pakai <Icon>)", () => {
    const hits = tsxFiles(join(__dirname, "../src")).filter((f) => /[⚠▼◂▸]/.test(readFileSync(f, "utf8")));
    expect(hits).toEqual([]);
  });
});
