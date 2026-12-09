import {
  date,
  schedule,
  trial,
  t as tr,
  gradeLabel,
  siteLanguage,
} from "./i18n";
import { useState } from "react";
import {
  BookOpen,
  CalendarDays,
  ChevronDown,
  Clock3,
  GitCompareArrows,
  GraduationCap,
  MapPin,
  SlidersHorizontal,
  TrainFront,
  UsersRound,
  X,
} from "lucide-react";
import {
  initialFilters,
  days,
  local,
  months,
  money,
  nextSession,
  search,
  time,
  type Group,
} from "../shared/domain";
import { examSubjects, sectors, selectableSubject } from "../shared/curriculum";
import { metroStations } from "../shared/metro";
import { Notebook } from "./notebook";
import { useApp } from "./context";
import { Area, CompareButton, Empty, Field, Link, Modal, Seat } from "./ui";
const labels: Record<string, string> = {
  grade: "Sinif",
  subject: "Fənn",
  area: "Ərazi və ya metro",
  language: "Tədris bölməsi",
  budget: "Aylıq büdcə (₼)",
  day: "Dərs günü",
  after: "Başlama vaxtı (ən tez)",
  format: "Dərs formatı",
  kind: "Dərs növü",
  trial: "Pulsuz sınaq",
  open: "Boş yeri olanlar",
  level: "Səviyyə",
  goal: "İmtahan",
  date: "Tarix",
};
export function readFilters(url: URL) {
  if (!url.searchParams.has("filter")) return { ...initialFilters };
  const filters = Object.fromEntries(url.searchParams);
  delete filters.filter;
  if (filters.subject && !selectableSubject(filters.subject))
    delete filters.subject;
  return filters;
}
function formatFilter(k: string, v: string) {
  if (k === "grade") return gradeLabel(+v);
  if (k === "date") return v;
  if (k === "day") return days[+v];
  if (k === "trial" || k === "open") return labels[k];
  if (k === "budget") return v + " ₼-dək";
  if (k === "after") return v + "-dan sonra";
  return v;
}
function Select({
  name,
  options,
  values,
  set,
}: {
  name: string;
  options: string[];
  values: Record<string, string>;
  set: (k: string, v: string) => void;
}) {
  return (
    <Field label={labels[name]}>
      <select
        aria-label={tr(labels[name])}
        value={values[name] || ""}
        onChange={(e) => set(name, e.target.value)}
      >
        <option value="">{tr("Hamısı")}</option>
        {options.map((v) => (
          <option key={v} value={v}>
            {tr(formatFilter(name, v))}
          </option>
        ))}
      </select>
    </Field>
  );
}
export function Listing({
  g,
  at,
  highlight,
}: {
  g: Group;
  at: number;
  highlight: (area: string) => void;
}) {
  const d = local(at),
    to = "/qrup/" + g.id + "?ders=" + at;
  return (
    <article
      className="listing"
      onPointerEnter={() => highlight(g.area)}
      onPointerLeave={() => highlight("")}
      onFocus={() => highlight(g.area)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) highlight("");
      }}
    >
      <div className={"dateblock color" + (g.id % 3)}>
        <span>{tr(months[d.getUTCMonth()])}</span>
        <strong>{String(d.getUTCDate()).padStart(2, "0")}</strong>
        <span className="weekday">{tr(days[d.getUTCDay()])}</span>
        <div className="tick" />
        <b>{time(at)}</b>
      </div>
      <div className="listing-main">
        <div className="list-top">
          <Area name={g.area} />
          {g.vip && (
            <span className="vip-label">
              {tr("VIP · Ödənişli yerləşdirmə")}
            </span>
          )}
          <Seat g={g} />
        </div>
        <h3>
          <Link to={to}>{g.title}</Link>
        </h3>
        <p className="person">
          <span className={"avatar tone" + (g.id % 3)}>
            {g.person.name
              .split(" ")
              .map((s) => s[0])
              .join("")}
          </span>
          <Link className="profile-link" to={"/muellim/" + g.teacher}>
            {g.person.name}
          </Link>
        </p>
        <div className="facts">
          <span>
            <GraduationCap />
            {gradeLabel(g.grade)}
          </span>
          <span>
            <Clock3 />
            {g.duration}
            {tr(" dəq.")}
          </span>
          <span>
            <UsersRound />
            {tr(g.level)}
            {tr(" səviyyə")}
          </span>
        </div>
        <p>
          {tr(g.subject)} · {tr(g.language)}
          {tr(" bölməsi")}
        </p>
        <p className="class-rhythm">
          <CalendarDays />
          {schedule(g)} · {g.time}
        </p>
        {g.person.method && (
          <details className="method-preview">
            <summary>{tr("Müəllimin dərs üsulu")}</summary>
            <p>{g.person.method}</p>
          </details>
        )}
        <div className="ticket-bottom">
          <div className="price">
            <b>{money(g.price)}</b>
            <small>{tr(" / ay")}</small>
            <span>
              {g.lessons}
              {tr(" dərs daxildir")}
            </span>
          </div>
          <Link className="button dark" to={to}>
            {tr("Qrupa bax")}
          </Link>
        </div>
        <div className="fresh">
          {g.stale
            ? tr("Yer məlumatı köhnəlib")
            : tr("Son yoxlama · ") + date(g.checked) + ", " + time(g.checked)}
        </div>
        <div className="ticket-end">
          <span>
            <BookOpen />
            {trial(g.trial)}
          </span>
          <CompareButton g={g} />
        </div>
      </div>
    </article>
  );
}
export function Discovery() {
  const a = useApp(),
    f = readFilters(a.url);
  const [highlight, setHighlight] = useState("");
  const [more, setMore] = useState(false),
    [draft, setDraft] = useState(f);
  const set = (vals: Record<string, string>) => {
    const q = new URLSearchParams({ filter: "1" });
    for (const [k, v] of Object.entries(vals)) if (v) q.set(k, v);
    const path = "/?" + q;
    a.rememberSearch(path);
    a.go(path);
  };
  function updateFilter(
    current: Record<string, string>,
    key: string,
    value: string,
  ) {
    const next = { ...current, [key]: value };
    if (key !== "grade" && key !== "goal") return next;
    if (next.grade === "9" && next.goal === "Qəbul") delete next.goal;
    const offered = a.state.groups.some(
      (g) =>
        g.status === "active" &&
        g.subject === next.subject &&
        (!next.grade || String(g.grade) === next.grade) &&
        (!next.goal || g.goal === next.goal),
    );
    if (!offered && !examSubjects(next.grade, next.goal).includes(next.subject))
      delete next.subject;
    return next;
  }
  const one = (k: string, v: string) => set(updateFilter(f, k, v));
  const groups = search(a.state.groups, f);
  const options = (k: keyof Group, current = f) => {
    const configured =
      k === "grade"
        ? ["9", "11"]
        : k === "subject"
          ? examSubjects(current.grade, current.goal)
          : k === "language"
            ? sectors
            : k === "goal"
              ? current.grade === "9"
                ? ["Buraxılış"]
                : ["Buraxılış", "Qəbul"]
              : [];
    const listed = a.state.groups.filter(
      (g) =>
        g.status === "active" &&
        (!["subject", "goal"].includes(k) ||
          !current.grade ||
          String(g.grade) === current.grade) &&
        (k !== "subject" || !current.goal || g.goal === current.goal),
    );
    return [
      ...new Set([
        ...configured,
        ...(k === "area" ? metroStations : []),
        ...listed
          .map((g) => String(g[k]))
          .filter((value) => k !== "subject" || selectableSubject(value)),
        ...(current[k] ? [current[k]] : []),
      ]),
    ];
  };
  const advanced = Object.keys(f).filter(
    (k) => !["sort", "grade", "subject", "area", "date"].includes(k) && f[k],
  ).length;
  const now = Date.now(),
    week = Array.from({ length: 7 }, (_, i) => local(now + i * 86400000));
  return (
    <>
      <Notebook groups={groups} filters={f} />
      <section
        className="filterbar"
        id="axtaris"
        aria-label={tr("Axtarış filtrləri")}
        tabIndex={-1}
      >
        {(["grade", "subject", "area"] as const).map((key, i) => {
          const Icon = [GraduationCap, BookOpen, MapPin][i];
          return (
            <label className="quick" key={key}>
              <Icon />
              <span>
                <small>{tr(labels[key])}</small>
                <select
                  aria-label={tr(labels[key])}
                  value={f[key] || ""}
                  onChange={(e) => one(key, e.target.value)}
                >
                  <option value="">
                    {key === "area" ? tr("Bütün ərazilər") : tr("Hamısı")}
                  </option>
                  {options(key).map((v) => (
                    <option value={v} key={v}>
                      {tr(formatFilter(key, v))}
                    </option>
                  ))}
                </select>
              </span>
              <ChevronDown className="down" />
            </label>
          );
        })}
        <button
          className="button blue"
          onClick={() => {
            setDraft({ ...f });
            setMore(true);
          }}
        >
          <SlidersHorizontal />
          {tr("Filtrlər")}
          {advanced ? " (" + advanced + ")" : ""}
        </button>
      </section>
      <div className="quick-goals" role="group" aria-label={tr("Tez seçim")}>
        <b>{tr("Vaxtıma uyğun")}</b>
        {(
          [
            ["after", "16:00", "Saat 16:00-dan sonra"],
            ["trial", "1", "Sınaq dərsi ilə"],
            ["open", "1", "Yeri olan qruplar"],
          ] as const
        ).map(([key, value, label]) => (
          <button
            key={key}
            aria-pressed={f[key] === value}
            onClick={() => one(key, f[key] === value ? "" : value)}
          >
            {tr(label)}
          </button>
        ))}
      </div>
      <div className="discovery">
        <section className="results" id="ders-qruplari" tabIndex={-1}>
          <div className="section-head">
            <h2>
              {tr("Dərs qrupları ")}
              <small>{groups.length}</small>
            </h2>
            <label className="sort">
              <select
                aria-label={tr("Sıralama")}
                value={f.sort || "next"}
                onChange={(e) => one("sort", e.target.value)}
              >
                <option value="next">{tr("Ən yaxın dərs")}</option>
                <option value="recent">{tr("Son yenilənmə")}</option>
              </select>
              <ChevronDown />
            </label>
          </div>
          <div className="chips">
            {Object.entries(f)
              .filter(([k, v]) => k !== "sort" && v)
              .map(([k, v]) => (
                <button
                  key={k}
                  onClick={() => one(k, "")}
                  aria-label={tr(formatFilter(k, v)) + tr(" filtrini sil")}
                >
                  {tr(formatFilter(k, v))}
                  <X />
                </button>
              ))}
          </div>
          {groups.map((g) => (
            <Listing
              g={g}
              key={g.id}
              highlight={setHighlight}
              at={nextSession(g, f)!.at}
            />
          ))}
          {!groups.length && (
            <Empty title={tr("Uyğun qrup tapılmadı")}>
              <p>
                {Object.keys(f).some((k) => k !== "sort" && f[k])
                  ? tr(
                      "Seçilmiş şərtlərlə dərs yoxdur. Axtarışı genişləndirmək üçün bir filtri silin.",
                    )
                  : tr("Hələ açıq dərs qrupu yoxdur.")}
              </p>
              {Object.entries(f)
                .filter(([k, v]) => k !== "sort" && v)
                .slice(-1)
                .map(([k, v]) => (
                  <button className="button" key={k} onClick={() => one(k, "")}>
                    {tr(formatFilter(k, v))}
                    {tr(" filtrini sil")}
                  </button>
                ))}
            </Empty>
          )}
        </section>
        <aside>
          <section className="week panel">
            <div className="side-title">
              <CalendarDays />
              <h3>{tr("Həftəyə baxış")}</h3>
            </div>
            <p>
              {date(now)} – {date(now + 6 * 86400000)}
            </p>
            <div className="weekdays">
              {week.map((d) => {
                const day = d.toISOString().slice(0, 10);
                const enabled =
                  search(a.state.groups, { ...f, date: day }).length > 0;
                return (
                  <button
                    key={day}
                    onClick={() => one("date", f.date === day ? "" : day)}
                    aria-pressed={f.date === day}
                    aria-label={date(+d - 14400000) + " üzrə dərslər"}
                  >
                    <small>
                      {siteLanguage === "az"
                        ? ["B", "Be", "Ça", "Ç", "Ca", "C", "Ş"][d.getUTCDay()]
                        : d.toLocaleDateString(siteLanguage, {
                            weekday: "short",
                            timeZone: "UTC",
                          })}
                    </small>
                    <b>{d.getUTCDate()}</b>
                    <i className={enabled ? "has" : ""} />
                  </button>
                );
              })}
            </div>
            <div className="calendar-key">
              <i />
              {tr(" Dərs olan gün")}
            </div>
          </section>
          <section className="route panel">
            <div aria-hidden="true" className="station-print" />
            <div className="side-title">
              <TrainFront />
              <h3>{tr("Metro üzrə axtar")}</h3>
            </div>
            <div className="route-list">
              {metroStations.map((n) => (
                <button
                  key={n}
                  data-highlight={highlight === n}
                  aria-pressed={f.area === n}
                  onClick={() => one("area", f.area === n ? "" : n)}
                >
                  <i />
                  <span>{tr(n)}</span>
                  <small>
                    {search(a.state.groups, { ...f, area: n }).length}
                    {tr(" qrup")}
                  </small>
                </button>
              ))}
            </div>
          </section>
          {a.selected.length > 0 && (
            <div className="panel">
              <div className="side-title">
                <GitCompareArrows />
                <h3>{tr("Müqayisə")}</h3>
              </div>
              <p>
                {a.selected.length}
                {tr(" qrup seçilib")}
              </p>
              <Link to="/muqayise" className="button blue">
                {tr("Seçilənlərə bax")}
              </Link>
            </div>
          )}
        </aside>
      </div>
      {more && (
        <Modal title={tr("Dərs filtrləri")} close={() => setMore(false)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              set(draft);
              setMore(false);
            }}
          >
            <div className="formgrid">
              {(
                [
                  "grade",
                  "subject",
                  "area",
                  "language",
                  "format",
                  "kind",
                  "level",
                  "goal",
                ] as const
              ).map((k) => (
                <Select
                  key={k}
                  name={k}
                  options={options(k, draft)}
                  values={draft}
                  set={(k, v) => setDraft(updateFilter(draft, k, v))}
                />
              ))}
              <Select
                name="day"
                options={["1", "2", "3", "4", "5", "6", "0"]}
                values={draft}
                set={(k, v) => setDraft({ ...draft, [k]: v })}
              />
              <Field label={labels.budget}>
                <input
                  type="number"
                  min="0"
                  value={draft.budget || ""}
                  onChange={(e) =>
                    setDraft({ ...draft, budget: e.target.value })
                  }
                />
              </Field>
              <Field label={labels.after}>
                <input
                  type="time"
                  value={draft.after || ""}
                  onChange={(e) =>
                    setDraft({ ...draft, after: e.target.value })
                  }
                />
              </Field>
            </div>
            {["trial", "open"].map((k) => (
              <label className="check" key={k}>
                <input
                  type="checkbox"
                  checked={!!draft[k]}
                  onChange={(e) =>
                    setDraft({ ...draft, [k]: e.target.checked ? "1" : "" })
                  }
                />
                {tr(labels[k])}
              </label>
            ))}
            <div className="actions">
              <button className="button blue">{tr("Nəticələri göstər")}</button>
              <button
                type="button"
                className="button"
                onClick={() => setDraft({})}
              >
                {tr("Filtrləri təmizlə")}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
