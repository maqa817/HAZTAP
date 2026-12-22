import { Nearby } from "./nearby";
import {
  availability,
  schedule,
  trial,
  t as tr,
  gradeLabel,
  siteLanguage,
} from "./i18n";
import { useState } from "react";
import {
  ArrowLeft,
  School,
  ArrowRight,
  Search,
  Award,
  BookOpen,
  CalendarDays,
  Check,
  ExternalLink,
  GraduationCap,
  Link2,
  MapPin,
  NotebookPen,
  Share2,
  Ticket,
  Trophy,
} from "lucide-react";
import {
  credentials,
  entryLabels,
  mediaPath,
  money,
  teacherPath,
  type Group,
  type PortfolioEntry,
  type TeacherPage,
} from "../shared/domain";
import { useApp } from "./context";
import { matchesQuery } from "./notebook";
import {
  Capacity,
  Illustration,
  Notebook,
  SessionPicker,
  subjectArt,
} from "./illustrations";
import { Empty, Field, Link, Seat, usePhoneLayout } from "./ui";
import "./teacher.css";
const icons = {
  achievement: Trophy,
  certificate: Award,
  outcome: GraduationCap,
  note: NotebookPen,
  social: ExternalLink,
  photo: BookOpen,
};
type PreviewMedia = (entry: PortfolioEntry) => string;
function Post({
  entry,
  group,
  preview,
}: {
  entry: PortfolioEntry;
  group?: Group;
  preview?: PreviewMedia;
}) {
  const Icon = icons[entry.kind];
  return (
    <article className={"folio-post post-" + entry.kind}>
      <div className="post-kind">
        <Icon />
        {tr(entryLabels[entry.kind])}
      </div>
      <h3>{entry.title}</h3>
      {entry.body && <p>{entry.body}</p>}
      {entry.mime.startsWith("image/") && (
        <a
          href={preview ? undefined : mediaPath(entry.id)}
          target="_blank"
          rel="noreferrer"
        >
          <img
            className="proof-image"
            src={preview ? preview(entry) : mediaPath(entry.id)}
            alt={entry.title}
            loading="lazy"
          />
        </a>
      )}
      {entry.mime === "application/pdf" && (
        <a href={preview ? undefined : mediaPath(entry.id)}>
          {tr("Sertifikatı endir (PDF)")}
        </a>
      )}
      {entry.url && (
        <a href={entry.url} target="_blank" rel="noreferrer">
          {tr("Mənbəyə bax ")}
          <ExternalLink />
        </a>
      )}
      {group && !preview && (
        <Link className="post-group" to={"/qrup/" + group.id}>
          {group.title} · {group.area} · {group.time}
        </Link>
      )}
    </article>
  );
}
function Offer({ g, preview }: { g: Group; preview?: boolean }) {
  const [selected, setSelected] = useState(0);
  const s = g.sessions.find((x) => x.id === selected) || g.sessions[0];
  const canJoin = !!s && g.free > 0 && !g.stale;
  return (
    <article className="folio-offer" data-art={subjectArt(g.subject)}>
      <div className="section-head">
        <span className="post-kind">
          <MapPin />
          {g.area}
        </span>
        {(!g.free || g.stale || g.free === 1) && <Seat g={g} />}
      </div>
      <h3>{g.title}</h3>
      <p>
        {gradeLabel(g.grade)} · {tr(g.subject)} · {tr(g.language)}
        {tr(" bölməsi · ")}
        {tr(g.level)} · {tr(g.format)}
      </p>
      <div className="offer-price">
        <b>{money(g.price)}</b>
        {tr(" / ay")}{" "}
        <span>
          · {g.lessons}
          {tr(" dərs · ")}
          {g.duration}
          {tr(" dəq.")}
        </span>
      </div>
      <Capacity g={g} />
      <p className="offer-days">
        <CalendarDays />
        {schedule(g)} · {g.time}
      </p>
      <p>
        <Ticket /> {trial(g.trial)}
      </p>
      {!preview && (
        <>
          {s && (
            <SessionPicker
              g={g}
              selected={s.id}
              select={setSelected}
              label={g.trial ? "Sınaq dərsinin tarixi" : "Dərsin tarixi"}
            />
          )}
          <div className="actions">
            {canJoin ? (
              <Link
                className="button blue"
                to={"/qrup/" + g.id + "?ders=" + s.at + "&yazil=1&menbe=profil"}
              >
                {g.trial ? tr("Sınaq dərsinə yazıl") : tr("Qrupa yazıl")}
              </Link>
            ) : (
              <button className="button" disabled>
                {availability(g)}
                {tr(" · Qeydiyyat bağlıdır")}
              </button>
            )}
            <Link className="button" to={"/qrup/" + g.id + "?menbe=profil"}>
              {tr("Qrup haqqında")}
            </Link>
          </div>
        </>
      )}
    </article>
  );
}
export function TeacherAvatar({
  p,
  preview,
}: {
  p: TeacherPage;
  preview?: PreviewMedia;
}) {
  const photo = p.entries.find((e) => e.kind === "photo");
  return (
    <div className="folio-avatar" aria-hidden="true">
      {photo ? (
        <img src={preview ? preview(photo) : mediaPath(photo.id)} alt="" />
      ) : (
        p.name
          .trim()
          .split(/\s+/)
          .map((n) => n[0])
          .slice(0, 2)
          .join("")
      )}
    </div>
  );
}

export function TeacherDirectory() {
  const a = useApp();
  const value = a.url.searchParams.get("q") || "";
  const setValue = (term: string) =>
    a.go("/muellimler" + (term ? "?q=" + encodeURIComponent(term) : ""), true);
  const byTeacher = new Map<string, Group[]>();
  for (const group of a.state.groups) {
    if (group.status !== "active") continue;
    const groups = byTeacher.get(group.teacher) || [];
    groups.push(group);
    byTeacher.set(group.teacher, groups);
  }
  const people = a.state.teachers
    .filter((person) => {
      const groups = byTeacher.get(person.id);
      return (
        groups &&
        matchesQuery(value, [
          person.name,
          person.workplace || "",
          ...groups.flatMap((g) => [
            g.title,
            g.subject,
            tr(g.subject),
            g.area,
            tr(g.area),
          ]),
        ])
      );
    })
    .sort((a, b) => Number(Boolean(b.vip)) - Number(Boolean(a.vip)));
  return (
    <section className="directory">
      <div className="directory-hero">
        <div>
          <h1>{tr("Müəllimlər")}</h1>
          <form
            role="search"
            className="class-search"
            onSubmit={(e) => {
              e.preventDefault();
              document
                .querySelector<HTMLElement>(
                  ".directory .teacher-link, .directory .empty button",
                )
                ?.focus();
            }}
          >
            <Search aria-hidden="true" />
            <input
              type="search"
              aria-label={tr("Fənn, müəllim və ya metro")}
              placeholder={tr("Fənn, müəllim, metro")}
              value={value}
              maxLength={100}
              onChange={(e) => setValue(e.target.value)}
            />
            <button className="button blue">{tr("Axtar")}</button>
          </form>
          {!a.state.me && (
            <button
              className="join-tutor"
              onClick={() => a.account(false, true)}
            >
              {tr("Müəllim kimi qeydiyyat")} <ArrowRight />
            </button>
          )}
        </div>
        <Illustration name="teacher" />
      </div>
      <Nearby
        groups={people.flatMap((p) => byTeacher.get(p.id) || [])}
        expanded
      />
      {a.state.teachers.some((p) => p.sample) && (
        <Link className="sample-access" to="/bonuslar?numune=1">
          {tr("VIP və tema nümunələri")} <ArrowRight />
        </Link>
      )}
      <div className="directory-grid">
        {people.map((person) => {
          const groups = byTeacher.get(person.id)!;
          const subjects = [...new Set(groups.map((g) => tr(g.subject)))];
          const areas = [...new Set(groups.map((g) => tr(g.area)))];
          const prices = groups.map((g) => g.price);
          const focusGroup = groups.find(
            (g) =>
              value.trim() && matchesQuery(value, [g.subject, tr(g.subject)]),
          );
          const cover = focusGroup
            ? subjectArt(focusGroup.subject)
            : subjects.length > 1
              ? "literature"
              : subjectArt(groups[0].subject);
          const min = Math.min(...prices),
            max = Math.max(...prices);
          return (
            <article key={person.id} className="teacher-card" data-art={cover}>
              <div className={"teacher-banner theme-" + person.theme}>
                {person.vip && (
                  <span className="vip-label">{tr("VIP müəllim")}</span>
                )}
                <TeacherAvatar p={person} />
                <Illustration name={cover} />
              </div>
              <div>
                <h2>{person.name}</h2>
                {person.workplace && (
                  <p className="workplace">
                    <School />
                    {person.workplace}
                  </p>
                )}
                <p>{subjects.join(", ")}</p>
              </div>
              <p>
                <MapPin /> {areas.join(", ")}
                <span className="fee-divider"> · </span>
                <span className="teacher-fee">
                  <strong>
                    {money(min)}
                    {min !== max && " – " + money(max)}
                  </strong>
                  {tr(" / ay")}
                </span>
              </p>
              <div className="teacher-facts">
                <span>
                  <BookOpen />
                  {groups.length}
                  {tr(" qrup")}
                </span>
                {person.experience > 0 && (
                  <span>
                    <Award />
                    {person.experience}
                    {tr(" il təcrübə")}
                  </span>
                )}
              </div>
              {person.intro && <p className="teacher-bio">{person.intro}</p>}
              <Link
                className="teacher-link"
                aria-label={tr("Profilə keç") + " · " + person.name}
                to={
                  teacherPath(person.id) +
                  "?from=teachers&" +
                  new URLSearchParams({ q: value })
                }
              >
                {tr("Profilə keç")} <ArrowRight />
              </Link>
            </article>
          );
        })}
      </div>
      {!people.length && (
        <Empty
          title={
            value
              ? "Müəllim tapılmadı"
              : "Hazırda açıq qrupu olan müəllim yoxdur."
          }
        >
          {value && (
            <button className="button" onClick={() => setValue("")}>
              {tr("Axtarışı təmizlə")}
            </button>
          )}
        </Empty>
      )}
    </section>
  );
}

export function Teacher({
  p,
  preview,
}: {
  p: TeacherPage;
  preview?: PreviewMedia;
}) {
  const a = useApp(),
    [filter, setFilter] = useState(""),
    [copy, setCopy] = useState(false);
  const groups = a.state.groups
    .filter((g) => g.teacher === p.id && g.status === "active")
    .sort(
      (x, y) =>
        Number(!x.free || x.stale) - Number(!y.free || y.stale) ||
        (x.sessions[0]?.at ?? Infinity) - (y.sessions[0]?.at ?? Infinity),
    );
  const posts = p.entries.filter((e) => !["social", "photo"].includes(e.kind)),
    social = p.entries.filter((e) => e.kind === "social");
  const [tab, setTab] = useState(
    preview ? "about" : p.sample ? "posts" : groups.length ? "groups" : "about",
  );
  const categories = [...new Set(posts.map((e) => e.kind))];
  const activeFilter = categories.includes(filter as PortfolioEntry["kind"])
    ? filter
    : "";
  const directory = a.url.searchParams.get("from") === "teachers";
  const query = a.url.searchParams.get("q");
  const url = location.origin + teacherPath(p.id),
    subjects = [...new Set(groups.map((g) => g.subject))],
    areas = [...new Set(groups.map((g) => g.area))],
    languages = [
      ...new Set([...(p.sectors || []), ...groups.map((g) => g.language)]),
    ];
  const phone = usePhoneLayout();
  const pending =
    a.state.profile?.id === p.id && a.state.profile.reviewStatus !== "approved";
  const shareButton = !pending && (
    <button
      aria-label={tr("Profili paylaş")}
      title={tr("Profili paylaş")}
      className="button profile-share"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(url);
          a.notice("Profilin keçidi kopyalandı.");
        } catch {
          setCopy(true);
        }
      }}
    >
      <Share2 />
      <span>{tr("Profili paylaş")}</span>
    </button>
  );
  const backLink = (
    <Link
      className="back"
      to={
        p.sample
          ? "/bonuslar?numune=1"
          : directory
            ? "/muellimler" + (query ? "?q=" + encodeURIComponent(query) : "")
            : a.backSearch
      }
    >
      <ArrowLeft />
      {tr(
        p.sample
          ? "VIP və tema nümunələri"
          : directory
            ? "Müəllimlər"
            : "Dərs cədvəlinə qayıt",
      )}
    </Link>
  );
  return (
    <div className="teacher-page">
      {!preview &&
        (phone ? (
          <div className="profile-tools">
            {backLink}
            {shareButton}
          </div>
        ) : (
          backLink
        ))}
      {pending && !preview && (
        <p role="status">
          {tr("Profilin təsdiqdən sonra axtarışda görünəcək.")}
        </p>
      )}
      <section className={"folio-cover theme-" + (p.theme || "ink")}>
        <div className="folio-identity">
          <TeacherAvatar p={p} preview={preview} />
          <div>
            <div className="folio-label">
              {p.sample || /^t[123]$/.test(p.id)
                ? tr("Nümunə müəllim profili")
                : tr("Müəllim profili")}
            </div>
            <h1>{p.name}</h1>
            {p.workplace && (
              <p className="workplace">
                <School />
                {p.workplace}
              </p>
            )}
            <div className="folio-meta">
              {subjects.length > 0 && (
                <span>
                  <BookOpen />
                  {subjects.map(tr).join(", ")}
                </span>
              )}
              {languages.length > 0 && (
                <span>
                  {tr("Tədris bölmələri · ")}
                  {languages.map(tr).join(", ")}
                </span>
              )}
              {p.experience > 0 && (
                <span>
                  {p.experience}
                  {tr(" il təcrübə")}
                </span>
              )}
            </div>
          </div>
        </div>
        {p.vip && <span className="vip-label">{tr("VIP müəllim")}</span>}
        <Illustration name={subjectArt(subjects[0] || "")} />
      </section>
      {!preview &&
        !p.sample &&
        (!a.state.me || a.state.me.role === "family") && (
          <div className="contact-strip">
            <div>
              <strong>{tr("Müəllimlə danış")}</strong>
              <p>
                {tr(
                  "Dərs barədə maraq dəvəti göndər. Müəllim qəbul edəndə yazışma açılır.",
                )}
              </p>
            </div>
            <Link
              className="button dark"
              to={"/mesajlar?muellim=" + encodeURIComponent(p.id)}
            >
              {tr("Maraq dəvəti")}
            </Link>
          </div>
        )}
      <div className="folio-bar">
        <div className="tabs" aria-label={tr("Profil bölmələri")}>
          {[
            ["groups", "Qruplar", groups.length],
            ["posts", "Portfel", posts.length],
          ].map(([v, label, n]) => (
            <button
              key={v}
              aria-pressed={tab === v}
              aria-current={tab === v ? "page" : undefined}
              onClick={() => setTab(String(v))}
            >
              {tr(label)} ({tr(n)})
            </button>
          ))}
          <button
            className="about-tab"
            aria-pressed={tab === "about"}
            aria-current={tab === "about" ? "page" : undefined}
            onClick={() => setTab("about")}
          >
            {phone && siteLanguage === "ru" ? "О себе" : tr("Haqqında")}
          </button>
        </div>
        {!preview && !phone && shareButton}
      </div>
      {copy && (
        <Field label="Profilin keçidi">
          <input value={url} readOnly onFocus={(e) => e.target.select()} />
        </Field>
      )}
      <div className="folio-columns" data-tab={tab} key={tab}>
        {tab !== "about" && (
          <section>
            <h2>
              <Notebook />
              {tab === "groups"
                ? tr("Dərs qrupları")
                : tr("Nailiyyətlər və paylaşımlar")}
            </h2>
            {tab === "posts" && categories.length > 1 && (
              <div className="post-filters">
                {["", ...categories].map((k) => (
                  <button
                    key={k}
                    aria-pressed={activeFilter === k}
                    onClick={() => setFilter(k)}
                  >
                    {k
                      ? tr(entryLabels[k as PortfolioEntry["kind"]])
                      : tr("Hamısı")}
                  </button>
                ))}
              </div>
            )}
            {tab === "groups" ? (
              groups.length ? (
                groups.map((g) => (
                  <Offer key={g.id} g={g} preview={!!preview} />
                ))
              ) : (
                <Empty title={tr("Hazırda açıq qrup yoxdur")}>
                  {!preview && (
                    <Link to={a.backSearch}>{tr("Digər qruplara bax")}</Link>
                  )}
                </Empty>
              )
            ) : posts.length ? (
              posts
                .filter((e) => !activeFilter || e.kind === activeFilter)
                .map((e) => (
                  <Post
                    key={e.id}
                    entry={e}
                    preview={preview}
                    group={groups.find((g) => g.id === e.gid)}
                  />
                ))
            ) : (
              <p>{tr("Müəllim hələ paylaşım əlavə etməyib.")}</p>
            )}
          </section>
        )}
        <aside>
          <section className="panel teacher-story">
            <h2>{tr("Müəllim haqqında")}</h2>
            <p>{p.intro || tr("Təqdimat hələ əlavə edilməyib.")}</p>
            {p.method && (
              <>
                <h3>{tr("Tədris üsulu")}</h3>
                <p>{p.method}</p>
              </>
            )}
            {areas.length > 0 && (
              <p>
                <MapPin /> {areas.join(" · ")}
              </p>
            )}
            <div className="credential">
              {p.credential === "independent" ? <Check /> : <Award />}
              {tr(credentials[p.credential])}
            </div>
          </section>
          {social.length > 0 && (
            <section className="panel">
              <h3>{tr("Sosial profillər")}</h3>
              {social.map((e) => (
                <p key={e.id}>
                  <a href={e.url} target="_blank" rel="noreferrer">
                    <Link2 /> {e.title}
                  </a>
                </p>
              ))}
            </section>
          )}
          {tab === "groups" && posts.length > 0 && (
            <section className="panel latest">
              <div className="post-kind">{tr(entryLabels[posts[0].kind])}</div>
              <h3>{posts[0].title}</h3>
              <p>{posts[0].body}</p>
              <button
                className="textbtn"
                onClick={(event) => {
                  setFilter("");
                  setTab("posts");
                  event.currentTarget
                    .closest(".teacher-page")
                    ?.querySelector(".folio-bar")
                    ?.scrollIntoView({ block: "start" });
                }}
              >
                {tr("Portfelə bax")}
              </button>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
