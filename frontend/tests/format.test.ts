import { describe, expect, it } from "vitest";
import * as E from "../src/generated/enums";
import { fmtUtc } from "../src/lib/format";
import { ALERT_TYPE_LABEL } from "../src/lib/labels";

describe("format dan label", () => {
  it("fmtUtc menampilkan UTC apa adanya", () => {
    expect(fmtUtc("2026-11-10T01:41:03.153004Z")).toBe("2026-11-10 01:41:03 UTC");
  });
  it("setiap jenis alert dari Django punya label", () => {
    for (const t of E.AlertAlertType) expect(ALERT_TYPE_LABEL[t]).toBeTruthy();
  });
});
