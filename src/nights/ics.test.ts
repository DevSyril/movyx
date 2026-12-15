import { describe, expect, it } from "vitest";
import { toIcs } from "./ics";

const night = { id: 7, title: "Soirée SF", startsAt: "2026-12-20T19:30:00.000Z", notes: "Pop-corn", chosenItem: null };

describe("toIcs", () => {
  it("toIcs uses CRLF and UTC dates", () => {
    const ics = toIcs(night, [{ ref: "tmdb:movie:1", title: "Dune" }]);
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics.split("\r\n").every((l) => !l.includes("\n"))).toBe(true);
    expect(ics).toContain("UID:movyx-night-7@movyx\r\n");
    expect(ics).toContain("DTSTART:20261220T193000Z\r\n");
    expect(ics).toContain("DTEND:20261220T223000Z\r\n");
    expect(ics).toContain("SUMMARY:Soirée SF\r\n");
    expect(ics).toContain("BEGIN:VALARM\r\n");
    expect(ics).toContain("TRIGGER:-PT1H\r\n");
  });

  it("toIcs escapes commas and semicolons", () => {
    const ics = toIcs({ ...night, title: "Film, pizza; dodo" }, [{ ref: "r", title: "A, B" }]);
    expect(ics).toContain(String.raw`SUMMARY:Film\, pizza\; dodo` + "\r\n");
    expect(ics).toContain("A\\, B");
  });

  it("uses chosen film in description when set", () => {
    const ics = toIcs({ ...night, chosenItem: "r2" }, [{ ref: "r1", title: "Alien" }, { ref: "r2", title: "Dune" }]);
    expect(ics).toContain("DESCRIPTION:Film choisi : Dune");
  });
});
