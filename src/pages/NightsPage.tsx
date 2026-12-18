import { useMemo, useRef, useState } from "react";
import dayjs, { type Dayjs } from "dayjs";
import { Link, useNavigate } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Form, Input, DatePicker, Button, type InputRef } from "antd";
import { createNight, listNightSummaries, type NightSummary } from "../nights/repo";
import { NightIcon } from "../components/NightIcons";
import { Icon } from "../components/Icon";
import { Loader } from "../components/Loader";

const DATETIME_PICKER = "datetime" as const;
/** A night stays "upcoming" for a few hours after it starts: it is still on. */
const STILL_ON_MS = 4 * 3600_000;
const WEEKDAYS = ["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."];

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

/** "ce soir", "demain", "dans 5 jours"… relative to today, in whole days. */
function whenLabel(startsAt: string, now: Dayjs): string {
  const start = dayjs(startsAt);
  if (start.isBefore(now)) return "en cours";
  const days = start.startOf("day").diff(now.startOf("day"), "day");
  if (days === 0) return start.hour() >= 17 ? "ce soir" : "aujourd'hui";
  if (days === 1) return "demain";
  if (days < 7) return `dans ${days} jours`;
  const weeks = Math.round(days / 7);
  return days < 30 ? `dans ${plural(weeks, "semaine", "semaines")}` : `le ${start.format("D MMMM")}`;
}

/** Monday-first weeks covering the whole month. */
function monthGrid(month: Dayjs): Dayjs[] {
  const first = month.startOf("month");
  const start = first.subtract((first.day() + 6) % 7, "day");
  const last = month.endOf("month");
  const days: Dayjs[] = [];
  for (let d = start; d.isBefore(last) || days.length % 7 !== 0; d = d.add(1, "day")) days.push(d);
  return days;
}

function Counts({ night }: { night: NightSummary }) {
  return (
    <span className="night-counts">
      <span title="Invités">
        <NightIcon name="guests" size={16} /> {plural(night.guests, "invité", "invités")}
      </span>
      <span title="Films proposés">
        <NightIcon name="ballot" size={16} /> {plural(night.candidates, "film proposé", "films proposés")}
      </span>
    </span>
  );
}

/** The next night, as a ticket: date stub, tear line, then what is known so far. */
function NextTicket({ night, now }: { night: NightSummary; now: Dayjs }) {
  const start = dayjs(night.startsAt);
  return (
    <Link to={`/nights/${night.id}`} className="night-ticket" aria-label={`Prochaine soirée : ${night.title}`}>
      <div className="night-ticket__stub">
        <span className="night-ticket__weekday">{start.format("dddd")}</span>
        <span className="night-ticket__day">{start.format("D")}</span>
        <span className="night-ticket__month">{start.format("MMMM")}</span>
      </div>
      <div className="night-ticket__body">
        <span className="night-ticket__when">
          <NightIcon name="clock" size={16} /> {whenLabel(night.startsAt, now)}, à {start.format("HH:mm")}
        </span>
        <h2 className="night-ticket__title">{night.title}</h2>
        <Counts night={night} />
        <span className="night-ticket__pick">
          {night.chosenTitle ? (
            <>
              <NightIcon name="crown" size={16} /> On regarde {night.chosenTitle}
            </>
          ) : night.candidates > 0 ? (
            "Le film n'est pas encore choisi : faites voter les invités."
          ) : (
            "Proposez des films pour lancer le vote."
          )}
        </span>
      </div>
      {night.chosenPoster ? (
        <img className="night-ticket__poster" src={night.chosenPoster} alt="" />
      ) : (
        <span className="night-ticket__poster night-ticket__poster--empty">
          <NightIcon name="popcorn" size={40} />
        </span>
      )}
    </Link>
  );
}

function Calendar({
  nights,
  month,
  onMonth,
  onPickDay,
  now,
}: {
  nights: NightSummary[];
  month: Dayjs;
  onMonth: (m: Dayjs) => void;
  onPickDay: (d: Dayjs) => void;
  now: Dayjs;
}) {
  const byDay = useMemo(() => {
    const m = new Map<string, NightSummary[]>();
    for (const n of nights) {
      const k = dayjs(n.startsAt).format("YYYY-MM-DD");
      m.set(k, [...(m.get(k) ?? []), n]);
    }
    return m;
  }, [nights]);
  const today = now.startOf("day");

  return (
    <section className="night-cal" aria-label="Calendrier des soirées">
      <header className="night-cal__head">
        <h2 className="night-cal__month">{month.format("MMMM YYYY")}</h2>
        <div className="night-cal__nav">
          <button type="button" className="night-cal__btn" aria-label="Mois précédent" onClick={() => onMonth(month.subtract(1, "month"))}>
            <Icon name="chevron-left" size={18} />
          </button>
          <button type="button" className="night-cal__today" onClick={() => onMonth(now.startOf("month"))} disabled={month.isSame(now, "month")}>
            Aujourd'hui
          </button>
          <button type="button" className="night-cal__btn" aria-label="Mois suivant" onClick={() => onMonth(month.add(1, "month"))}>
            <Icon name="chevron-right" size={18} />
          </button>
        </div>
      </header>
      <div className="night-cal__grid" role="grid">
        {WEEKDAYS.map((w) => (
          <span key={w} className="night-cal__weekday" role="columnheader">
            {w}
          </span>
        ))}
        {monthGrid(month).map((d) => {
          const key = d.format("YYYY-MM-DD");
          const dayNights = byDay.get(key) ?? [];
          const past = d.isBefore(today);
          const cls = [
            "night-cal__day",
            !d.isSame(month, "month") && "night-cal__day--out",
            past && "night-cal__day--past",
            d.isSame(today) && "night-cal__day--today",
            dayNights.length > 0 && "night-cal__day--busy",
          ]
            .filter(Boolean)
            .join(" ");
          return (
            <div key={key} className={cls} role="gridcell">
              {past ? (
                <span className="night-cal__num">{d.date()}</span>
              ) : (
                <button
                  type="button"
                  className="night-cal__num night-cal__add"
                  aria-label={`Prévoir une soirée le ${d.format("dddd D MMMM")}`}
                  onClick={() => onPickDay(d)}
                >
                  {d.date()}
                </button>
              )}
              {dayNights.map((n) => (
                <Link key={n.id} to={`/nights/${n.id}`} className={`night-cal__event${n.chosenTitle ? " night-cal__event--picked" : ""}`}>
                  <NightIcon name={n.chosenTitle ? "crown" : "ticket"} size={13} />
                  <span className="night-cal__event-time">{dayjs(n.startsAt).format("HH:mm")}</span>
                  <span className="night-cal__event-title">{n.title}</span>
                </Link>
              ))}
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** Past nights, most recent first, as a timeline grouped by month. */
function History({ nights }: { nights: NightSummary[] }) {
  const groups = useMemo(() => {
    const out: { month: string; nights: NightSummary[] }[] = [];
    for (const n of nights) {
      const m = dayjs(n.startsAt).format("MMMM YYYY");
      const last = out[out.length - 1];
      if (last?.month === m) last.nights.push(n);
      else out.push({ month: m, nights: [n] });
    }
    return out;
  }, [nights]);

  return (
    <section className="night-history" aria-labelledby="night-history-title">
      <h2 id="night-history-title" className="nights-section-title">
        <NightIcon name="clapper" size={20} /> Historique
      </h2>
      {groups.map((g) => (
        <div key={g.month} className="night-history__month">
          <h3 className="night-history__month-name">{g.month}</h3>
          <ol className="night-history__list">
            {g.nights.map((n) => {
              const start = dayjs(n.startsAt);
              return (
                <li key={n.id} className="night-history__item">
                  <span className="night-history__dot" aria-hidden="true">
                    <NightIcon name={n.chosenTitle ? "crown" : "ticket"} size={14} />
                  </span>
                  <Link to={`/nights/${n.id}`} className="night-history__card">
                    <time className="night-history__date" dateTime={n.startsAt}>
                      <span className="night-history__day">{start.format("D")}</span>
                      <span>{start.format("ddd")}</span>
                    </time>
                    <span className="night-history__text">
                      <strong className="night-history__title">{n.title}</strong>
                      <span className="night-history__film">
                        {n.chosenTitle ? `On a regardé ${n.chosenTitle}` : "Aucun film choisi"}
                      </span>
                      <span className="night-history__guests">
                        <NightIcon name="guests" size={14} /> {plural(n.guests, "invité", "invités")}
                      </span>
                    </span>
                    {n.chosenPoster && <img className="night-history__poster" src={n.chosenPoster} alt="" />}
                  </Link>
                </li>
              );
            })}
          </ol>
        </div>
      ))}
    </section>
  );
}

export function NightsPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data = [], isLoading } = useQuery({ queryKey: ["nights", "summaries"], queryFn: listNightSummaries });
  const [form] = Form.useForm();
  const titleRef = useRef<InputRef>(null);
  const now = dayjs();
  const [month, setMonth] = useState(() => now.startOf("month"));

  const upcoming = data.filter((n) => new Date(n.startsAt).getTime() >= now.valueOf() - STILL_ON_MS);
  const past = data.filter((n) => !upcoming.includes(n)).reverse();
  const [next, ...later] = upcoming;

  const onFinish = async (values: { title: string; when: Dayjs }) => {
    const id = await createNight({ title: values.title.trim(), startsAt: values.when.toISOString(), notes: "" });
    await qc.invalidateQueries({ queryKey: ["nights"] });
    navigate(`/nights/${id}`);
  };

  // A day picked on the calendar: the evening of that day, ready to name.
  const pickDay = (d: Dayjs) => {
    form.setFieldValue("when", d.hour(20).minute(30).second(0));
    titleRef.current?.focus();
  };

  if (isLoading) return <Loader label="Chargement des soirées…" />;

  return (
    <div className="page nights">
      <header className="nights__head">
        <h1>Soirées ciné</h1>
        <p className="nights__lede">
          {upcoming.length
            ? `${plural(upcoming.length, "soirée prévue", "soirées prévues")}, ${plural(past.length, "déjà passée", "déjà passées")}.`
            : "Choisissez un jour dans le calendrier pour organiser la prochaine."}
        </p>
      </header>

      {next && <NextTicket night={next} now={now} />}

      <div className="nights__layout">
        <Calendar nights={data} month={month} onMonth={setMonth} onPickDay={pickDay} now={now} />

        <aside className="nights__side">
          <section className="night-new" aria-labelledby="night-new-title">
            <h2 id="night-new-title" className="nights-section-title">
              <NightIcon name="ticket" size={20} /> Nouvelle soirée
            </h2>
            <Form form={form} onFinish={onFinish} layout="vertical" requiredMark={false}>
              <Form.Item name="title" label="Nom de la soirée" rules={[{ required: true, message: "Nom requis" }]}>
                <Input ref={titleRef} placeholder="Nom de la soirée (ex. Nuit SF chez Léa)" />
              </Form.Item>
              <Form.Item name="when" label="Date et heure" rules={[{ required: true, message: "Date requise" }]}>
                <DatePicker picker={DATETIME_PICKER as never} showTime={{ format: "HH:mm" }} format="ddd D MMM YYYY, HH:mm" placeholder="Choisir le jour et l'heure" style={{ width: "100%" }} />
              </Form.Item>
              <Form.Item shouldUpdate noStyle>
                {() => (
                  <Button type="primary" htmlType="submit" block disabled={!form.getFieldValue("title") || !form.getFieldValue("when")}>
                    Créer
                  </Button>
                )}
              </Form.Item>
            </Form>
          </section>

          <section className="night-upcoming" aria-labelledby="night-upcoming-title">
            <h2 id="night-upcoming-title" className="nights-section-title">
              <NightIcon name="calendar" size={20} /> À venir
            </h2>
            {upcoming.length === 0 ? (
              <p className="night-empty">
                <NightIcon name="popcorn" size={28} />
                <span>Aucune soirée prévue.</span>
              </p>
            ) : later.length === 0 ? (
              <p className="night-empty night-empty--quiet">Rien d'autre après la prochaine.</p>
            ) : (
              <ul className="night-upcoming__list">
                {later.map((n) => (
                  <li key={n.id}>
                    <Link to={`/nights/${n.id}`} className="night-upcoming__item">
                      <span className="night-upcoming__date">
                        <span className="night-upcoming__day">{dayjs(n.startsAt).format("D")}</span>
                        {dayjs(n.startsAt).format("MMM")}
                      </span>
                      <span className="night-upcoming__text">
                        <strong>{n.title}</strong>
                        <span>
                          {whenLabel(n.startsAt, now)}, à {dayjs(n.startsAt).format("HH:mm")}
                        </span>
                      </span>
                      {n.chosenTitle && <NightIcon name="crown" size={16} />}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>

      {past.length > 0 && <History nights={past} />}
    </div>
  );
}
