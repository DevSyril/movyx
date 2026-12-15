import { describe, expect, it } from "vitest";
import { tally } from "./vote";

const c = (ref: string) => ({ ref, title: ref });

describe("tally", () => {
  it("tally counts one vote per guest", () => {
    const r = tally([c("a"), c("b")], [
      { guest: "Léa", ref: "a" },
      { guest: "Léa", ref: "b" },
      { guest: "Max", ref: "b" },
    ]);
    expect(r).toEqual([
      { ref: "b", count: 2, leader: true },
      { ref: "a", count: 0, leader: false },
    ]);
  });

  it("tally returns all tied leaders", () => {
    const r = tally([c("a"), c("b"), c("c")], [
      { guest: "Léa", ref: "a" },
      { guest: "Max", ref: "b" },
    ]);
    expect(r.filter((x) => x.leader).map((x) => x.ref).sort()).toEqual(["a", "b"]);
    expect(r.find((x) => x.ref === "c")).toEqual({ ref: "c", count: 0, leader: false });
  });

  it("tally no leader when no votes", () => {
    expect(tally([c("a")], []).some((x) => x.leader)).toBe(false);
  });

  it("ignores votes for removed candidates", () => {
    expect(tally([c("a")], [{ guest: "Léa", ref: "gone" }])).toEqual([{ ref: "a", count: 0, leader: false }]);
  });
});
