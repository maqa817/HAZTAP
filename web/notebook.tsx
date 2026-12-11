import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Search } from "lucide-react";
import { date, t as tr } from "./i18n";
import { nextSession, time, type Group } from "../shared/domain";
import { Link } from "./ui";
import "./notebook.css";

export function matchesQuery(query: string, fields: string[]) {
  const normalize = (text: string) =>
    text
      .toLocaleLowerCase("az")
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .replaceAll("ə", "e")
      .replaceAll("ı", "i");
  const index = normalize(fields.join(" "));
  return normalize(query)
    .trim()
    .split(/\s+/)
    .every((word) => index.includes(word));
}

export function ClassSearch({
  query,
  submit,
}: {
  query: string;
  submit: (query: string) => void;
}) {
  const [term, setTerm] = useState(query);
  useEffect(() => setTerm(query), [query]);
  return (
    <section className="city">
      <div className="city-copy">
        <h1>
          {tr("Bakıda hazırlıq")} <span>{tr("qrupunu tap")}</span>
        </h1>
        <p>
          {tr(
            "Müəllimləri müqayisə et, sənə uyğun vaxtı seç və sınaq dərsinə yazıl.",
          )}
        </p>
      </div>
      <img
        className="city-book"
        src="/baku-book.webp"
        width="1152"
        height="768"
        alt=""
        fetchPriority="high"
      />
      <form
        role="search"
        className="class-search"
        onSubmit={(event) => {
          event.preventDefault();
          const value = term.trim();
          if (query !== value) submit(value);
          const anchor = value ? "ders-qruplari" : "axtaris";
          history.replaceState(history.state, "", "#" + anchor);
          requestAnimationFrame(() => {
            const target = document.getElementById(anchor);
            target?.focus({ preventScroll: true });
            target?.scrollIntoView({ block: "start" });
          });
        }}
      >
        <Search aria-hidden="true" />
        <input
          name="q"
          type="search"
          aria-label={tr("Fənn, müəllim və ya metro")}
          placeholder={tr("Fənn, müəllim, metro")}
          value={term}
          maxLength={100}
          onChange={(event) => {
            setTerm(event.target.value);
            if (!event.target.value && query) submit("");
          }}
        />
        <button className="button blue hero-jump">{tr("Axtar")}</button>
      </form>
    </section>
  );
}

export function SchedulePreview({
  groups,
  filters,
}: {
  groups: Group[];
  filters: Record<string, string>;
}) {
  const [index, setIndex] = useState(0);
  const start = useRef<{ x: number; y: number } | null>(null);
  if (groups.length < 2) return null;
  const current = index % groups.length;
  const group = groups[current];
  const session = nextSession(group, filters)!;
  const turn = (step: number) =>
    setIndex((i) => (i + step + groups.length) % groups.length);
  return (
    <section
      className="panel preview"
      onTouchStart={(e) => {
        const point = e.touches[0];
        start.current = { x: point.clientX, y: point.clientY };
      }}
      onTouchEnd={(e) => {
        if (!start.current) return;
        const point = e.changedTouches[0];
        const dx = point.clientX - start.current.x;
        const dy = point.clientY - start.current.y;
        if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy))
          turn(dx < 0 ? 1 : -1);
        start.current = null;
      }}
    >
      <div className="preview-head">
        <h3>{tr("Qruplara bax")}</h3>
        <button
          className="iconbtn"
          aria-label={tr("Əvvəlki səhifə")}
          onClick={() => turn(-1)}
        >
          <ArrowLeft />
        </button>
        <small>
          {current + 1} / {groups.length}
        </small>
        <button
          className="iconbtn"
          aria-label={tr("Növbəti səhifə")}
          onClick={() => turn(1)}
        >
          <ArrowRight />
        </button>
      </div>
      <div aria-live="polite" aria-atomic="true">
        <Link
          className="schedule-page"
          key={group.id}
          to={"/qrup/" + group.id + "?ders=" + session.at}
        >
          <strong>{tr(group.subject)}</strong>
          <span>{group.person.name}</span>
          <small>
            {date(session.at)} · {time(session.at)} · {group.area}
          </small>
        </Link>
      </div>
    </section>
  );
}
