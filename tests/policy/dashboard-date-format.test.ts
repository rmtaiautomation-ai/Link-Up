import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { formatDueDate } from "../../lib/dashboard/format";

describe("dashboard follow-up due dates", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-15T12:00:00"));
  });
  afterEach(() => vi.useRealTimers());

  test("renders the live CRM timestamp that previously crashed the dashboard", () => {
    expect(formatDueDate("2026-10-30T00:00:00+00:00")).toMatch(/^Due /);
  });
  test("preserves a legacy calendar date as a local day", () => {
    expect(formatDueDate("2026-10-15")).toBe("Due today");
    expect(formatDueDate("2026-10-16")).toBe("Due tomorrow");
  });
  test("compares timestamp calendar days rather than time-of-day offsets", () => {
    expect(formatDueDate(new Date("2026-10-15T23:59:00").toISOString())).toBe("Due today");
    expect(formatDueDate(new Date("2026-10-16T23:59:00").toISOString())).toBe("Due tomorrow");
  });
  test("still identifies overdue calendar dates and timestamps", () => {
    expect(formatDueDate("2026-10-14")).toBe("Overdue");
    expect(formatDueDate(new Date("2026-10-14T23:59:00").toISOString())).toBe("Overdue");
  });
  test.each([null, "", "not-a-date", "2026-10-30T00:00:00+00:00T00:00:00"])(
    "missing or invalid input does not throw (%s)", (value) => {
      expect(formatDueDate(value)).toBe("No due date");
    },
  );
});
