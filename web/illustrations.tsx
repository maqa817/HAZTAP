import { useEffect, useRef } from "react";
import { days, local, time, type Group } from "../shared/domain";
import { date, schedule, siteLanguage, t as tr, when } from "./i18n";
import { Field } from "./ui";

const artBySubject: Record<string, string> = {
  Riyaziyyat: "math",
  Fizika: "math",
  "İngilis dili": "language",
  "Rus dili": "language",
  Kimya: "science",
  Biologiya: "science",
  Tarix: "world",
  Coğrafiya: "world",
  İnformatika: "code",
  Ədəbiyyat: "literature",
  "Azərbaycan dili": "literature",
  "Azərbaycan dili (dövlət dili)": "literature",
};

export function subjectArt(subject: string) {
  return Object.hasOwn(artBySubject, subject)
    ? artBySubject[subject]
    : "teacher";
}

export function Illustration({ name }: { name: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (
      !el ||
      !window.IntersectionObserver ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          el.classList.add("in-view");
          observer.disconnect();
        }
      },
      { threshold: 0.25 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return (
    <span ref={ref} className="still-life" aria-hidden="true">
      <span className="miniature" data-object={name} />
      <i />
    </span>
  );
}

export function Notebook() {
  return (
    <span className="open-book" aria-hidden="true">
      <i />
      <i />
      <i />
    </span>
  );
}

export function Pencil() {
  return (
    <b className="pencil-line" aria-hidden="true">
      <svg viewBox="0 0 66 66" className="writing-pencil">
        <g transform="translate(2 64) rotate(-48)">
          <path fill="#bc8644" d="M0 0 13-6l7 2v8l-7 2Z" />
          <path stroke="#142742" d="M0 0H11" />
          <circle cx="11" r="1.4" fill="#142742" />
          <rect x="18" y="-6" width="59" height="12" rx="5" fill="#122641" />
          <path stroke="#52657a" strokeWidth="2" d="M23-3H72" />
          <path stroke="#d3aa65" strokeWidth="2" d="M21-6V6M49-6V6M73-5H56" />
        </g>
      </svg>
    </b>
  );
}

const dayNames = {
  az: ["B", "Be", "Ça", "Ç", "Ca", "C", "Ş"],
  en: ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"],
  ru: ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"],
};
export function ClassDays({ g }: { g: Group }) {
  const active = new Set(g.days.split(",").map(Number));
  return (
    <div
      className="lesson-days"
      role="img"
      aria-label={tr("Dərs günləri") + " · " + schedule(g)}
      title={schedule(g)}
    >
      {[1, 2, 3, 4, 5, 6, 0].map((day) => (
        <span key={day} data-active={active.has(day)} title={tr(days[day])}>
          {dayNames[siteLanguage][day]}
        </span>
      ))}
    </div>
  );
}

export function Capacity({ g }: { g: Group }) {
  if (g.stale || g.capacity <= 0) return null;
  const count = g.capacity <= 20 ? g.capacity : 1;
  return (
    <div className="capacity">
      <span>{tr("Boş yerlər")}</span>
      <strong>
        {g.free} / {g.capacity}
      </strong>
      <div aria-hidden="true" key={g.free}>
        {g.capacity > 20 ? (
          <i
            style={{
              background: `linear-gradient(to right, #277766 ${(100 * g.free) / g.capacity}%, #dfe6ed 0)`,
            }}
          />
        ) : (
          Array.from({ length: count }, (_, i) => (
            <i key={i} data-open={i < g.free} />
          ))
        )}
      </div>
    </div>
  );
}

export function SessionPicker({
  g,
  selected,
  select,
  label,
}: {
  g: Group;
  selected?: number;
  select: (id: number) => void;
  label: string;
}) {
  const sessions = g.sessions;
  if (!sessions.length) return <p>{tr("Planlaşdırılmayıb")}</p>;
  const picked = sessions.find((s) => s.id === selected) || sessions[0];
  const preview = sessions.slice(0, 3);
  if (!preview.includes(picked)) preview[2] = picked;
  return (
    <div className="session-picker">
      <Field label={label}>
        <select value={picked.id} onChange={(e) => select(+e.target.value)}>
          {sessions.map((s) => (
            <option key={s.id} value={s.id}>
              {when(s.at)}
            </option>
          ))}
        </select>
      </Field>
      {sessions.length > 1 && (
        <div role="group" aria-label={tr(label)} className="session-options">
          {preview.map((s) => (
            <button
              type="button"
              key={s.id}
              aria-pressed={picked === s}
              onClick={() => select(s.id)}
              aria-label={when(s.at)}
            >
              <span>
                {dayNames[siteLanguage][local(s.at).getUTCDay()]} · {time(s.at)}
              </span>
              <strong>{date(s.at)}</strong>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
