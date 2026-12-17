import {Nearby} from "./nearby";
import { date, trial, t as tr, gradeLabel, siteLanguage } from "./i18n";
import { useState } from "react";
import {
  BookOpen,
  CalendarDays,
  ChevronDown,
  Clock3,
  CheckCircle2,
  Ticket,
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
  money,
  nextSession,
  search,
  time,
  type Group,
} from "../shared/domain";
import { examSubjects, sectors, selectableSubject } from "../shared/curriculum";
import { metroStations } from "../shared/metro";
import { ClassSearch, matchesQuery, SchedulePreview } from "./notebook";
import { ClassDays, Illustration, Notebook, subjectArt } from "./illustrations";
import { useApp } from "./context";
import { Area, Empty, Field, Link, Modal, Seat, usePhoneLayout } from "./ui";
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
  if (k === "date") {
    const at = Date.parse(v);
    return Number.isFinite(at) ? date(at) : v;
  }
  if (k === "day") return days[+v];
  if (k === "trial" || k === "open") return labels[k];
  if (k === "budget") return "≤ " + v + " ₼";
  if (k === "after") return "≥ " + v;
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
  const to = "/qrup/" + g.id + "?ders=" + at;
  return (
    <article
      className="listing"
      data-art={subjectArt(g.subject)}
      onPointerEnter={() => highlight(g.area)}
      onPointerLeave={() => highlight("")}
      onFocus={() => highlight(g.area)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) highlight("");
      }}
    >
      <Link className="class-cover" to={to}>
        <Illustration name={subjectArt(g.subject)} />
        <div>
          <strong>{tr(g.subject)}</strong>
          <small>{tr("Növbəti dərs")}</small>
          <b>
            {date(at)} · {time(at)}
          </b>
        </div>
      </Link>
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
        <div className="rhythm">
          <ClassDays g={g} />
          <span>
            {tr(g.language)}
            {tr(" bölməsi")}
          </span>
        </div>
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
          <Link className="button blue" to={to}>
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
        </div>
      </div>
    </article>
  );
}
export function Discovery() {
  const phone = usePhoneLayout();
  const a = useApp(),
    f = readFilters(a.url);
  const [highlight, setHighlight] = useState("");
  const [more, setMore] = useState(false),
    [draft, setDraft] = useState(f);
  const set = (vals: Record<string, string>) => {
    const q = new URLSearchParams({ filter: "1" });
    for (const [k, v] of Object.entries(vals)) if (v) q.set(k, v);
    const path = "/?" + q;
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
  function selectFromSidebar(key: string, value: string) {
    one(key, f[key] === value ? "" : value);
    if (phone) {
      requestAnimationFrame(() => {
        const results = document.getElementById("ders-qruplari");
        results?.focus({ preventScroll: true });
        results?.scrollIntoView({ block: "start" });
      });
    }
  }
  const candidates = f.q
    ? a.state.groups.filter((g) =>
        matchesQuery(f.q, [
          g.title,
          g.person.name,
          g.subject,
          tr(g.subject),
          g.area,
          tr(g.area),
        ]),
      )
    : a.state.groups;
  const groups = search(candidates, f);
  if (f.sort === "price")
    groups.sort((left, right) => left.price - right.price);
  const active = Object.entries(f).filter(
    ([key, value]) => key !== "sort" && value,
  );
  const counts = new Map<string, number>();
  for (const group of f.area
    ? search(candidates, { ...f, area: "" })
    : groups) {
    counts.set(group.area, (counts.get(group.area) || 0) + 1);
  }
  const stations = [...new Set([...metroStations, ...counts.keys()])]
    .map((area) => ({ area, count: counts.get(area) || 0 }))
    .filter(({ area, count }) => count || f.area === area);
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
    (k) =>
      !["q", "sort", "grade", "subject", "area", "date"].includes(k) && f[k],
  ).length;
  const filterCount = phone
    ? active.filter(([key]) => key !== "q").length
    : advanced;
  const sortControl = (
    <label className="sort">
      <select
        aria-label={tr("Sıralama")}
        value={f.sort || "next"}
        onChange={(e) => one("sort", e.target.value)}
      >
        <option value="next">
          {tr(phone && siteLanguage !== "az" ? "Vaxta görə" : "Ən yaxın dərs")}
        </option>
        <option value="recent">
          {tr(phone && siteLanguage !== "az" ? "Ən yeni" : "Son yenilənmə")}
        </option>
        <option value="price">
          {tr(phone && siteLanguage !== "az" ? "Qiymətə görə" : "Ən ucuz")}
        </option>
      </select>
      <ChevronDown />
    </label>
  );
  const current = phone ? draft : f;
  const shortcuts = (
    <div className="quick-goals" role="group" aria-label={tr("Tez seçim")}>
      {(
        [
          ["after", "16:00", "Saat 16:00-dan sonra", Clock3],
          ["trial", "1", "Sınaq dərsi ilə", Ticket],
          ["open", "1", "Yeri olan qruplar", CheckCircle2],
        ] as const
      ).map(([key, value, label, Icon]) => (
        <button
          type="button"
          key={key}
          aria-pressed={current[key] === value}
          onClick={() => {
            const next = current[key] === value ? "" : value;
            if (phone) setDraft({ ...draft, [key]: next });
            else one(key, next);
          }}
        >
          <Icon aria-hidden="true" />
          {tr(label)}
        </button>
      ))}
    </div>
  );
  const draftSelect = (k: keyof Group & string) => (
    <Select
      key={k}
      name={k}
      options={options(k, draft)}
      values={draft}
      set={(key, value) => setDraft(updateFilter(draft, key, value))}
    />
  );
  const extraFields = more && (
    <>
      {(["language", "format", "kind", "level", "goal"] as const).map(
        draftSelect,
      )}
      <Select
        name="day"
        options={["1", "2", "3", "4", "5", "6", "0"]}
        values={draft}
        set={(k, v) => setDraft({ ...draft, [k]: v })}
      />
    </>
  );
  const budget = (
    <Field label={labels.budget}>
      <input
        type="number"
        min="0"
        value={draft.budget || ""}
        onChange={(e) => setDraft({ ...draft, budget: e.target.value })}
      />
    </Field>
  );
  const after = (
    <Field label={labels.after}>
      <input
        type="time"
        value={draft.after || ""}
        onChange={(e) => setDraft({ ...draft, after: e.target.value })}
      />
    </Field>
  );
  const now = Date.now(),
    week = Array.from({ length: 7 }, (_, i) => local(now + i * 86400000));
  return (
    <>
      <ClassSearch query={f.q || ""} submit={(q) => one("q", q)} />
      <section
        className="filterbar"
        id="axtaris"
        aria-label={tr("Axtarış filtrləri")}
        tabIndex={-1}
      >
        {!phone &&
          (["grade", "subject", "area"] as const).map((key, i) => {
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
          className="button more-filters"
          onClick={() => {
            setDraft({ ...f });
            setMore(true);
          }}
        >
          <SlidersHorizontal />
          {tr("Filtrlər")}
          {filterCount ? " (" + filterCount + ")" : ""}
        </button>
        {phone && sortControl}
      </section>
      {!phone && shortcuts}
      <Nearby groups={groups}/>
      <div className="discovery">
        <section className="results" id="ders-qruplari" tabIndex={-1}>
          <div className="section-head">
            <h2 aria-live="polite" aria-atomic="true">
              <Notebook />
              {tr("Dərs qrupları ")}
              <small key={groups.length}>{groups.length}</small>
            </h2>
            {!phone && sortControl}
          </div>
          <div className="chips">
            {active.map(([k, v]) => (
              <button
                key={k}
                onClick={() => one(k, "")}
                aria-label={
                  (k === "q" ? v : tr(formatFilter(k, v))) + tr(" filtrini sil")
                }
              >
                {k === "q" ? v : tr(formatFilter(k, v))}
                <X />
              </button>
            ))}
            {active.length > 1 && (
              <button className="clear-filters" onClick={() => set({})}>
                {tr("Filtrləri təmizlə")}
              </button>
            )}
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
              {!!active.length && (
                <button className="button blue" onClick={() => set({})}>
                  {tr("Bütün qrupları göstər")}
                </button>
              )}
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
                  search(candidates, { ...f, date: day }).length > 0;
                return (
                  <button
                    key={day}
                    onClick={() => selectFromSidebar("date", day)}
                    aria-pressed={f.date === day}
                    aria-label={tr("Dərs günü") + " · " + date(+d - 14400000)}
                    disabled={!enabled && f.date !== day}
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
          {!!stations.length && (
            <section className="route panel">
              <div className="side-title">
                <TrainFront />
                <h3>{tr("Metro üzrə axtar")}</h3>
              </div>
              <div className="route-list">
                {stations.map(({ area: n, count }) => (
                  <button
                    key={n}
                    data-highlight={highlight === n}
                    aria-pressed={f.area === n}
                    onClick={() => selectFromSidebar("area", n)}
                  >
                    <i />
                    <span>{tr(n)}</span>
                    <small>
                      {count}
                      {tr(" qrup")}
                    </small>
                  </button>
                ))}
              </div>
            </section>
          )}
          <SchedulePreview key={a.url.search} groups={groups} filters={f} />
        </aside>
      </div>
      {more && (
        <Modal
          className="filter-dialog"
          title={tr("Dərs filtrləri")}
          close={() => setMore(false)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              set(draft);
              setMore(false);
            }}
          >
            <div className="formgrid">
              {(["grade", "subject", "area"] as const).map(draftSelect)}
              {phone ? (
                <>
                  {budget}
                  <details className="extra-filters">
                    <summary>{tr("Əlavə filtrlər")}</summary>
                    {extraFields}
                    {after}
                  </details>
                  {shortcuts}
                </>
              ) : (
                <>
                  {extraFields}
                  {budget}
                  {after}
                </>
              )}
            </div>
            {!phone &&
              ["trial", "open"].map((k) => (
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
