import {useEffect as useChatEffect,useRef as useChatRef} from "react";
function GuestChat({teacher}:{teacher:string}){
 const [open,toggle]=useState(false),[draft,edit]=useState(""),[busy,wait]=useState(false),[err,error]=useState(""),[closed,close]=useState(false),[messages,show]=useState<any[]>([])
 const key=useChatRef(""),seq=useChatRef(0),list=useChatRef<HTMLDivElement>(null)
 const en=siteLanguage==="en",ru=siteLanguage==="ru",t=(az:string,e:string,r:string)=>en?e:ru?r:az
 async function query(send=false){
 const n=++seq.current
 try{
 if(send)wait(true)
 const response=await fetch("/api/guest-chat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(send?{teacher,body:draft.trim(),key:key.current||=crypto.randomUUID()}:{teacher}),signal:AbortSignal.timeout(12000)})
 const x=await response.json()
 if(!response.ok)throw Error(x.error)
 if(n!==seq.current)return
 show(x.messages);close(!!x.closed);error("")
 if(send){edit("");key.current=""}
 }catch(e){if(n===seq.current)error(e instanceof Error?e.message:"Bağlantı xətası")}
 finally{if(send)wait(false)}
 }
 useChatEffect(()=>{if(!open||busy)return;let alive=true,timer:ReturnType<typeof setTimeout>
 async function poll(){if(!document.hidden)await query();if(alive)timer=setTimeout(poll,4000)}
 poll();return()=>{alive=false;clearTimeout(timer)}},[open,busy])
 useChatEffect(()=>{if(list.current)list.current.scrollTop=list.current.scrollHeight},[messages.at(-1)?.id,open])
 return <section className="panel guest-chat">
 <button type="button" aria-expanded={open} className="button dark" onClick={()=>toggle(!open)}>{open?t("Söhbəti yığ","Minimize chat","Свернуть чат"):t("Müəllimə yaz","Message teacher","Написать преподавателю")}</button>
 {open&&<><p>{t("Qonaq kimi yazırsan. Cavabları bu brauzerdə görə bilərsən.","Chat as a guest. Replies appear in this browser.","Вы пишете как гость. Ответы доступны в этом браузере.")}</p>
 <div ref={list} role="log" aria-live="polite" className="guest-log">{messages.map(m=><div key={m.id} className={m.mine?"mine":""}>{m.body}<small>{new Date(m.at).toLocaleTimeString("az-AZ",{hour:"2-digit",minute:"2-digit"})}</small></div>)}</div>
 {err&&<p role="alert">{err}</p>}
 {closed?<p>{t("Söhbət bağlanıb.","Chat closed.","Чат закрыт.")}</p>:<form onSubmit={e=>{e.preventDefault();if(!busy&&draft.trim())query(true)}}>
 <textarea required rows={2} disabled={busy} maxLength={2000} value={draft} aria-label={tr("Mesaj")} placeholder={t("Mesajını yaz…","Write a message…","Напишите сообщение…")} onChange={e=>{edit(e.target.value);key.current=""}}/>
 <button className="button blue" disabled={!draft.trim()||busy}>{t("Göndər","Send","Отправить")}</button></form>}</>}
 </section>
}
import {Nearby,LessonPlace} from "./nearby";
import { Crown as VipCrown } from "lucide-react";
import { Clock24 } from "./ui";
import {
  availability,
  schedule,
  when,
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
  days,
  local,
  time,
  search,
  nextSession,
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
        {entry.kind==="achievement" && siteLanguage==="az" ? "Şagird uğuru" : tr(entryLabels[entry.kind])}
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
          {tr(group.subject)} · {gradeLabel(group.grade)} · {group.area} ·{" "}
          {group.time}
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
          <LessonPlace g={g}/>
        </span>
        {(!g.free || g.stale || g.free === 1) && <Seat g={g} />}
      </div>
      <h3>
        {tr(g.subject)} · {gradeLabel(g.grade)}
      </h3>
<p>{tr(g.level)} · {tr(g.format)}</p>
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

      {!preview && (
        <>
<details className="pick-dates"><summary>{g.trial ? trial(g.trial) : tr("Dərsin tarixi")}</summary>          {s && (
            <SessionPicker
              g={g}
              selected={s.id}
              select={setSelected}
              label={g.trial ? "Sınaq dərsinin tarixi" : "Dərsin tarixi"}
            />
          )}</details>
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
            <Link
              className="button"
              to={
                "/qrup/" + g.id + "?menbe=profil" + (s ? "&ders=" + s.at : "")
              }
            >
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

export function TeacherCards({
  people,
  byTeacher,
  filters,
}: {
  people: TeacherPage[];
  byTeacher: Map<string, Group[]>;
  filters: Record<string, string>;
}) {
  const value = filters.q || "";
  return (
    <div className="directory-grid">
      {people.map((person) => {
        const groups = byTeacher.get(person.id) || [];
        const subjects = groups.length ? [...new Set(groups.map((g) => tr(g.subject)))] : person.subject?[tr(person.subject)]:[];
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
            : subjectArt(groups[0]?.subject || person.subject || "");
        const min = Math.min(...prices),
          max = Math.max(...prices);
        return (
          <article key={person.id} className="teacher-card" data-art={cover}>
            <div className={"teacher-banner theme-" + person.theme}>
              <TeacherAvatar p={person} />
              <div className="teacher-name">
                {person.vip&&<span className="vip-label"><VipCrown/> VIP</span>}
                <h2>{person.name}</h2>

                <p>{subjects.join(", ")}</p>
              </div>
            </div>
            {groups.length > 0 && (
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
            )}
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


            <Link
              className="teacher-link"
              aria-label={tr("Profilə keç") + " · " + person.name}
              to={
                teacherPath(person.id) +
                "?from=teachers&" +
                new URLSearchParams(filters)
              }
            >
              {tr("Profilə keç")} <ArrowRight />
            </Link>
          </article>
        );
      })}
    </div>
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
"about",
  );
  const categories = [...new Set(posts.map((e) => e.kind))];
  const activeFilter = categories.includes(filter as PortfolioEntry["kind"])
    ? filter
    : "";
  const directory = a.url.searchParams.get("from") === "teachers";
  const [criteria, setCriteria] = useState<Record<string, string>>(() => {
    if (!directory || preview) return {};
    const { from, sort, ...rest } = Object.fromEntries(a.url.searchParams);
    return rest;
  });
  const update = (key: string, value: string) =>
    setCriteria({ ...criteria, [key]: value });
  const filtered = Object.values(criteria).some(Boolean);
  const available = filtered
    ? search(
        groups.filter(
          (g) =>
            !criteria.q ||
            matchesQuery(criteria.q, [
              p.name,
              p.workplace || "",
              g.subject,
              tr(g.subject),
              g.area,
              tr(g.area),
            ]),
        ),
        criteria,
      )
        .map((g) => ({
          ...g,
          sessions: g.sessions.filter(
            (s) =>
              (!criteria.day ||
                local(s.at).getUTCDay() === Number(criteria.day)) &&
              (!criteria.date ||
                local(s.at).toISOString().slice(0, 10) === criteria.date) &&
              (!criteria.after || time(s.at) >= criteria.after) &&
              (!criteria.before || time(s.at) <= criteria.before),
          ),
        }))
        .filter((g) => g.sessions.length)
    : groups;
  const backParams = new URLSearchParams(a.url.searchParams);
  backParams.delete("from");
  const home = backParams.size ? "/?filter=1&" + backParams : "/";
  const url = location.origin + teacherPath(p.id),
    subjects = groups.length?[...new Set(groups.map((g) => g.subject))]:p.subject?[p.subject]:[],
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
      to={p.sample ? "/bonuslar?numune=1" : directory ? home : a.backSearch}
    >
      <ArrowLeft />
      {tr(
        p.sample
          ? "VIP və tema nümunələri"
          : directory
            ? "Müəllimlər"
            : "Müəllimlərə qayıt",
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
            {(p.sample || /^t[123]$/.test(p.id)) && (
              <div className="folio-label">{tr("Nümunə müəllim profili")}</div>
            )}
            <h1>{p.name}</h1>

            <div className="folio-meta">
              {subjects.length > 0 && (
                <span>
                  <BookOpen />
                  {subjects.map(tr).join(", ")}
                </span>
              )}
              {languages.length > 0 && (
                <span>
                  <span className="visually-hidden">
                    {tr("Tədris bölmələri · ")}
                  </span>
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

      <div className="folio-bar">
        <div className="tabs" aria-label={tr("Profil bölmələri")}>
          <button
            className="about-tab"
            aria-pressed={tab === "about"}
            aria-current={tab === "about" ? "page" : undefined}
            onClick={() => setTab("about")}
          >
            {phone && siteLanguage === "ru" ? "О себе" : tr("Haqqında")}
          </button>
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

        </div>
        {!preview && !phone && shareButton}
      </div>
      {copy && (
        <Field label="Profilin keçidi">
          <input value={url} readOnly onFocus={(e) => e.target.select()} />
        </Field>
      )}
<div className="folio-columns compact-local" data-tab={tab} key={p.id+tab}>
{tab==="about" && <div className="local-bio panel teacher-story">
<div><p>{p.intro.split("\n")[0]}</p>
{p.intro.includes("\n") && <p><GraduationCap size={18}/> {p.intro.split("\n").slice(1).join("\n")}</p>}
{p.workplace && <p><School size={18}/> {p.workplace}</p>}</div>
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
</div>}
{tab==="about" && !preview && !p.sample && (a.state.me?.role==="family"? <section className="panel"><Link className="button dark" to={"/mesajlar?muellim="+encodeURIComponent(p.id)}>{tr("Maraq dəvəti")}</Link></section> : a.state.me?.id!==p.id && <GuestChat key={p.id} teacher={p.id}/>)}
{tab==="groups" && groups.length>0 && <h2 className="local-title">{tr("Qruplar")}</h2>}
{tab!=="about" && (          <section>
            <h2 className="visually-hidden">
              <Notebook />
              {tab === "groups"
                ? tr("Dərs qrupları")
                : tr("Nailiyyətlər və paylaşımlar")}
            </h2>
            {tab === "groups" && !preview && (groups.length > 2 || filtered) && (
              <div className="lesson-filter">
                <Field label="Dərs günü">
                  <select
                    value={criteria.day || ""}
                    onChange={(e) =>
                      setCriteria({
                        ...criteria,
                        day: e.target.value,
                        date: "",
                      })
                    }
                  >
                    <option value="">{tr("Hamısı")}</option>
                    {[1, 2, 3, 4, 5, 6, 0].map((day) => (
                      <option value={day} key={day}>
                        {tr(days[day])}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Ən tez">
                  <Clock24
                    value={criteria.after || ""}
                    onChange={v=>update("after", v)}/>
                </Field>
                <Field label="Ən gec">
                  <Clock24
                    value={criteria.before || ""}
                    onChange={v=>update("before", v)}/>
                </Field>
                <div>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={!!criteria.open}
                      onChange={(e) =>
                        update("open", e.target.checked ? "1" : "")
                      }
                    />
                    {tr("Boş yeri olanlar")}
                  </label>
                  {filtered && (
                    <button className="textbtn" onClick={() => setCriteria({})}>
                      {tr("Bütün qrupları göstər")} ({groups.length})
                    </button>
                  )}
                </div>
                {filtered && (
                  <small role="status">
                    {tr("Uyğun qruplar")} · {available.length} {criteria.date}
                  </small>
                )}
              </div>
            )}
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
              available.length ? (
                available.map((g) => (
                  <Offer key={g.id} g={g} preview={!!preview} />
                ))
              ) : (
                <Empty
                  title={tr(
                    filtered
                      ? "Uyğun qrup tapılmadı"
                      : "Hazırda açıq qrup yoxdur",
                  )}
                >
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
{tab==="groups"&&!preview&&<Nearby groups={groups} profile/>}
</div>
<style>{`
.guest-chat{margin-top:18px}.guest-chat form{display:flex;align-items:end;gap:10px;flex-wrap:wrap}.guest-chat textarea{flex:1 1 230px;min-width:0;max-width:100%;resize:vertical;border:1px solid var(--line);padding:12px;border-radius:12px;font:inherit;color:inherit;background:transparent}.guest-chat .guest-log{max-height:320px;overflow:auto;display:flex;flex-direction:column;gap:8px;margin:14px 0}.guest-log>div{align-self:flex-start;padding:10px 14px;border-radius:14px;background:#eef2fa;color:#172548;max-width:85%;white-space:pre-wrap;overflow-wrap:anywhere}.guest-log .mine{align-self:flex-end;background:#2349b7;color:white}.guest-log small{display:block;text-align:right;opacity:.8;font-size:11px}
.teacher-page .folio-columns.compact-local{display:block!important;max-width:100%;width:100%}
.teacher-page .compact-local>section{display:block!important}
.teacher-page .local-bio.panel{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:16px}
.teacher-page .local-bio p{margin:0;line-height:1.55}
.teacher-page .local-bio p:first-child{color:inherit;font-size:1.04rem;margin-bottom:10px}
.teacher-page .local-bio svg{vertical-align:middle;margin-right:6px}
.teacher-page .local-bio .contact-strip{margin:0;padding:0;width:auto;background:none;border:0;box-shadow:none}
.teacher-page .local-title{font-size:1.2rem;margin:24px 0 14px}
.teacher-page .compact-local[data-tab=posts]>section{display:grid!important;grid-template-columns:repeat(auto-fit,minmax(min(320px,100%),1fr));gap:16px}
.compact-local .folio-post h3{margin:12px 0 6px}
.compact-local .folio-post p{margin:0}
.compact-local .pick-dates summary{cursor:pointer;padding:10px 0;font-weight:650}.compact-local .post-filters{grid-column:1/-1}
.teacher-page .folio-bar .tabs .about-tab{order:-1}
`}</style>
</div>);}
