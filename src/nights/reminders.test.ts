import { describe, expect, it } from "vitest";
import { dueReminders } from "./reminders";

const now = new Date("2026-12-20T18:00:00.000Z");
const night = (id: number, startsAt: string) => ({ id, title: `S${id}`, startsAt, notes: "", chosenItem: null });

describe("dueReminders", () => {
  it("dueReminders returns night in 30 min", () => {
    expect(dueReminders([night(1, "2026-12-20T18:30:00.000Z")], now, new Set()).map((n) => n.id)).toEqual([1]);
  });

  it("ignores night already notified", () => {
    expect(dueReminders([night(1, "2026-12-20T18:30:00.000Z")], now, new Set([1]))).toEqual([]);
  });

  it("ignores past night", () => {
    expect(dueReminders([night(1, "2026-12-20T17:59:00.000Z")], now, new Set())).toEqual([]);
  });

  it("ignores night more than 60 min ahead", () => {
    expect(dueReminders([night(1, "2026-12-20T19:01:00.000Z")], now, new Set())).toEqual([]);
  });
});
