import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Search } from "lucide-react";
import { date, t as tr } from "./i18n";
import { nextSession, time, type Group } from "../shared/domain";
import { Link } from "./ui";
import { Pencil } from "./illustrations";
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
  const [flight, setFlight] = useState(0);
  useEffect(() => setTerm(query), [query]);
  return (
    <section className="city">
      <div className="city-copy">
        <h1>
          {tr("Bakıda")}{" "}
          <span>
            {tr("müəllimini tap")}
            <Pencil />
          </span>
        </h1>
        <p>
          {tr(
            "Müəllimini tap, sənə uyğun vaxtı seç və sınaq dərsinə yazıl.",
          )}
        </p>
      </div>
      <div className="skyline" aria-hidden="true">
        <svg
          className="compass"
          viewBox="0 0 510 320"
          fill="none"
          stroke="currentColor"
        >
          <circle
            cx="255"
            cy="175"
            r="168"
            strokeDasharray="1 9"
            strokeWidth="11"
          />
          <path d="M55 175a200 152 0 1 1 400 0M5 175h500M255 0v270" />
          <circle cx="55" cy="175" r="4" fill="currentColor" />
          <circle cx="455" cy="175" r="4" fill="currentColor" />
        </svg>
        <img
          className="city-book"
          src="/baku-edition.webp"
          width="1536"
          height="1024"
          alt=""
          fetchPriority="high"
        />
        <div className="gulls" key={flight}>
          {[0, 1, 2].map((i) => (
            <svg key={i} viewBox="0 0 40 16" fill="currentColor">
              <path d="M0 2Q13-1 20 9Q29-2 40 2Q25 2 20 15Q13 3 0 2Z" />
            </svg>
          ))}
        </div>
      </div>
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
          onFocus={() => setFlight((n) => n + 1)}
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
        <h3>{tr("Yaxın dərslər")}</h3>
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
          to={"/muellim/" + group.teacher + "?from=teachers&" + new URLSearchParams(filters)}
        >
          <strong>{group.person.name}</strong>
          <span>{tr(group.subject)}</span>
          <small>
            {date(session.at)} · {time(session.at)} · {group.area}
          </small>
        </Link>
      </div>
    </section>
  );
}
