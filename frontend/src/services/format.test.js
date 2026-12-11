import { describe, expect, it } from "vitest";
import { axisLabel, money, numeric, percent, prettyDate } from "./format";

describe("dashboard display formats", () => {
  it("formats INR and Indian grouping by default", () => {
    expect(money(123456)).toBe("₹1,23,456");
    expect(numeric(123456)).toBe("1,23,456");
    expect(money(1234, "USD")).toContain("$");
  });
  it("keeps missing ratios and money distinct from 0", () => {
    expect(percent(null)).toBe("—");
    expect(percent(0)).toBe("0.0%");
    expect(money(null)).toBe("—");
  });
  it("formats UTC dates without local midnight shifts", () => {
    expect(prettyDate("2025-02-01")).toBe("1 Feb 2025");
    expect(axisLabel("2025-02")).toBe("Feb 25");
  });
});
