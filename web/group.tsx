import { schedule, trial, when, t as tr, gradeLabel } from "./i18n";
import React, { useState, useEffect, useRef } from "react";
import { ArrowLeft, Flag, ShieldCheck, Share2, Ticket } from "lucide-react";
import { credentials, money, type Group } from "../shared/domain";
import { comparison, exercises } from "../shared/journal";
import { readFilters } from "./search";
import {
  Capacity,
  ClassDays,
  Illustration,
  SessionPicker,
  subjectArt,
} from "./illustrations";
import { useApp } from "./context";
import { Area, CompareButton, Empty, Field, Link, Modal, Seat } from "./ui";
export function Compare() {
  const a = useApp(),
    groups = a.selected
      .map((id) => a.state.groups.find((g) => g.id === id))
      .filter((g): g is Group => !!g);
  const filters = readFilters(new URL(a.backSearch, location.origin));
  const [onlyDifferences, setOnlyDifferences] = useState(false);
  const rows = comparison(groups, filters);
  const filtered = groups.length > 1 && onlyDifferences;
  return (
    <>
      <Link to={a.backSearch} className="back">
        <ArrowLeft />
        {tr("Cədvələ qayıt")}
      </Link>
      <div className="chapter chapter-plan">
        <div>
          <h1>{tr("Qrupların müqayisəsi")}</h1>
          <p>
            {tr(
              "Dərs vaxtı, yol və aylıq xərc. Seçdiyin qrupları yanaşı nəzərdən keçir.",
            )}
          </p>
        </div>
        <Illustration name="planner" />
      </div>
      {groups.length ? (
        <>
          <div
            className="compare-grid"
            style={{ "--count": groups.length } as React.CSSProperties}
          >
            {groups.map((g) => (
              <div
                className="panel"
                key={g.id}
                data-art={subjectArt(g.subject)}
              >
                <Illustration name={subjectArt(g.subject)} />
                <Area name={g.area} />
                <h2>{g.person.name}</h2>
                <p>{g.title}</p>
                <ClassDays g={g} />
                <strong className="compare-price">
                  {money(g.price)}
                  {tr(" / ay")}
                </strong>
                <CompareButton g={g} />
                <Link className="button blue" to={"/qrup/" + g.id}>
                  {tr("Qrupa bax")}
                </Link>
              </div>
            ))}
          </div>
          {groups.length > 1 && (
            <label className="difference-switch">
              <input
                type="checkbox"
                checked={onlyDifferences}
                onChange={(e) => setOnlyDifferences(e.target.checked)}
              />
              {tr("Yalnız fərqləri göstər (")}
              {rows.filter((row) => row.different).length})
            </label>
          )}
          {filtered && !rows.some((row) => row.different) && (
            <p>{tr("Seçilən göstəricilərin hamısı eynidir.")}</p>
          )}
          <div className="compare-table">
            {rows
              .filter((row) => !filtered || row.different)
              .map(({ label, values, different }) => (
                <section key={label} data-different={different}>
                  <h3>{tr(label)}</h3>
                  <div
                    className="compare-values"
                    style={{ "--count": groups.length } as React.CSSProperties}
                  >
                    {groups.map((g, index) => (
                      <p key={g.id}>
                        <small>{g.person.name}</small>
                        {values[index]}
                      </p>
                    ))}
                  </div>
                </section>
              ))}
          </div>
        </>
      ) : (
        <Empty title={tr("Müqayisə üçün qrup seçin")}>
          <p>
            {tr(
              "Cədvəldə iki və ya üç qrupun “Müqayisə et” düyməsinə toxunun.",
            )}
          </p>
          <Link className="button blue" to={a.backSearch}>
            {tr("Qruplara bax")}
          </Link>
        </Empty>
      )}
    </>
  );
}
export function Detail({ g }: { g: Group }) {
  const a = useApp();
  const init =
    g.sessions.find((s) => s.at === Number(a.url.searchParams.get("ders"))) ||
    g.sessions[0];
  const [sid, setSid] = useState(init?.id || 0),
    [form, setForm] = useState(false),
    [report, setReport] = useState(false),
    [note, setNote] = useState(""),
    [student, setStudent] = useState(0),
    [key, setKey] = useState(""),
    [share, setShare] = useState("");
  const s = g.sessions.find((s) => s.id === sid) || g.sessions[0],
    available = g.status === "active" && g.free > 0 && !g.stale && s;
  const awaitedLogin = useRef(false);
  useEffect(() => {
    if (
      awaitedLogin.current &&
      a.state.me?.role === "family" &&
      a.state.me.demo === g.id < 100000
    ) {
      awaitedLogin.current = false;
      setStudent(a.state.students[0]?.id || 0);
      setKey("web-" + Date.now() + "-" + Math.random());
      setForm(true);
    }
  }, [a.state.me?.id]);
  const open = () => {
    if (a.state.me?.role !== "family" || a.state.me.demo !== g.id < 100000) {
      awaitedLogin.current = true;
      a.account(true);
      return;
    }
    setStudent(a.state.students[0]?.id || 0);
    setKey("web-" + Date.now() + "-" + Math.random());
    setForm(true);
  };
  const fromProfile = a.url.searchParams.get("menbe") === "profil";
  const bookingIntent = useRef(a.url.searchParams.get("yazil") === "1");
  useEffect(() => {
    if (bookingIntent.current) {
      bookingIntent.current = false;
      if (available) open();
    }
  }, []);
  const send = async () => {
    if (
      await a.act("book", {
        gid: g.id,
        sid: s.id,
        student,
        key,
        terms: {
          price: g.price,
          trial: g.trial,
          duration: g.duration,
          lessons: g.lessons,
        },
      })
    ) {
      setForm(false);
      a.go("/kabinet");
    }
  };
  return (
    <>
      <Link
        className="back"
        to={fromProfile ? "/muellim/" + g.teacher : a.backSearch}
      >
        <ArrowLeft />
        {fromProfile
          ? tr("Müəllimin profilinə qayıt")
          : tr("Dərs cədvəlinə qayıt")}
      </Link>
      <div className="detail-grid">
        <div>
          <div
            className="detail-title chapter chapter-lesson"
            data-art={subjectArt(g.subject)}
          >
            <div>
              <Area name={g.area} />
              <h1>{g.title}</h1>
              <Link className="profile-link" to={"/muellim/" + g.teacher}>
                {g.person.name}
              </Link>
              <p>
                {tr(g.subject)} · {gradeLabel(g.grade)} · {tr(g.goal)} ·{" "}
                {tr(g.language)}
                {tr(" bölməsi")}
              </p>
            </div>
            <Illustration name={subjectArt(g.subject)} />
          </div>
          <div className="panel teacher">
            <div className="person-head">
              <span className="avatar large">
                {g.person.name
                  .split(" ")
                  .map((n) => n[0])
                  .join("")}
              </span>
              <div>
                <small>
                  {g.id < 100000 ? tr("Nümunə müəllim profili") : tr("Müəllim")}
                </small>
                <h2>{g.person.name}</h2>
                <Link to={"/muellim/" + g.teacher}>
                  {tr("Müəllimin profilinə bax")}
                </Link>
                <Link
                  className="button"
                  to={
                    "/mesajlar?muellim=" +
                    encodeURIComponent(g.teacher) +
                    "&qrup=" +
                    g.id
                  }
                >
                  {tr("Dərs barədə soruş")}
                </Link>
              </div>
            </div>
            <p>{g.person.intro}</p>
            <h3>{tr("Dərs necə keçir?")}</h3>
            <p>{g.person.method}</p>
            <p className="subtle">
              {g.person.experience}
              {tr(" il təcrübə")}
            </p>
            <div className="credential">
              <ShieldCheck />
              {tr(credentials[g.person.credential])}
            </div>
            {g.person.credential === "reviewed" && (
              <small>
                {tr(
                  "Operator təqdim olunan sənədlə tanış olub. Sənədi verən qurumla ayrıca yoxlama aparılmayıb.",
                )}
              </small>
            )}
          </div>
          <section className="panel">
            <h2>{tr("Qrup haqqında")}</h2>
            <dl>
              {[
                ["Dərs günləri", schedule(g)],
                ["Saat", g.time],
                ["Səviyyə", g.level],
                ["Dərs formatı", g.format + " · " + g.kind],
                ["Qrup ölçüsü", g.capacity + " nəfər"],
                ["Yer məlumatı yenilənib", when(g.checked)],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt>{tr(k)}</dt>
                  <dd>{tr(v)}</dd>
                </div>
              ))}
            </dl>
          </section>
          {exercises[g.subject] && (
            <section className="warmup">
              <small>HAZTAP · {tr(g.subject)}</small>
              <h2>{tr("Bir dəqiqəlik məşq")}</h2>
              <p>{tr(exercises[g.subject].question)}</p>
              <details>
                <summary>{tr("Həllinə bax")}</summary>
                <p>{tr(exercises[g.subject].answer)}</p>
              </details>
            </section>
          )}
          <section className="panel">
            <h3>{tr("Müəllimin digər qrupları")}</h3>
            {a.state.groups
              .filter(
                (x) =>
                  x.id !== g.id &&
                  x.teacher === g.teacher &&
                  x.status === "active",
              )
              .map((x) => (
                <p key={x.id}>
                  <Link to={"/qrup/" + x.id}>
                    {x.title} · {gradeLabel(x.grade)} · {x.area} · {x.time}
                  </Link>
                </p>
              ))}
            {a.state.groups.filter(
              (x) => x.teacher === g.teacher && x.status === "active",
            ).length < 2 && <p>{tr("Hazırda başqa açıq qrup yoxdur.")}</p>}
          </section>
        </div>
        <aside>
          <div className="panel booking-box">
            {(!g.free || g.stale || g.free === 1) && <Seat g={g} />}
            <Capacity g={g} />
            <div className="big-price">
              {money(g.price)} <small>{tr("/ ay")}</small>
            </div>
            <p>
              {g.lessons}
              {tr(" dərs · hər dərs ")}
              {g.duration}
              {tr(" dəqiqə")}
            </p>
            <SessionPicker
              g={g}
              selected={s?.id}
              select={setSid}
              label="Dərsin tarixini seç"
            />
            <h3>
              <Ticket />
              {trial(g.trial)}
            </h3>
            <p>
              {g.trial
                ? tr(
                    "Sorğu göndəriləndə qrupda bir yer müəllimin cavabına qədər saxlanılır. İlk ay üçün qərarı sınaqdan sonra verirsiniz.",
                  )
                : tr(
                    "Qeydiyyat birbaşa ödənişli qrup üçündür. Aylıq ödəniş müəllimə edilir.",
                  )}
            </p>
            <button
              className="button blue wide"
              disabled={!available}
              onClick={open}
            >
              {available
                ? g.trial
                  ? tr("Sınaq dərsinə yazıl")
                  : tr("Qrupa yazıl")
                : tr("Hazırda qeydiyyat bağlıdır")}
            </button>
            <CompareButton g={g} />
          </div>
          <div className="actions">
            <button
              className="button"
              onClick={async () => {
                const url = location.origin + "/qrup/" + g.id;
                try {
                  await navigator.clipboard.writeText(url);
                  a.notice("Qrupun keçidi kopyalandı.");
                } catch {
                  setShare(url);
                }
              }}
            >
              <Share2 />
              {tr("Keçidi paylaş")}
            </button>
            <button className="button" onClick={() => setReport(true)}>
              <Flag />
              {tr("Problem bildir")}
            </button>
          </div>
          {share && (
            <Field label="Qrupun keçidi">
              <input
                readOnly
                value={share}
                onFocus={(e) => e.target.select()}
              />
            </Field>
          )}
        </aside>
      </div>
      {form && s && (
        <Modal title={tr("Dərs üçün sorğu")} close={() => setForm(false)}>
          <p>
            {g.person.name} · {g.area}
          </p>
          <div className="summary-box request-ticket">
            <small>{tr("Dərs üçün yer sorğusu")}</small>
            <b>{when(s.at)}</b>
            <span>
              {money(g.price)}
              {tr(" / ay · ")}
              {g.lessons}
              {tr(" dərs")}
            </span>
            <span>{trial(g.trial)}</span>
            {g.trial === 2 && g.sessions.find((x) => x.at > s.at) && (
              <span>
                {tr("İkinci dərs · ")}
                {when(g.sessions.find((x) => x.at > s.at)!.at)}
              </span>
            )}
          </div>
          <Field label="Şagird">
            <select
              value={student}
              onChange={(e) => setStudent(+e.target.value)}
            >
              {a.state.students.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </Field>
          <p>
            {tr(
              "Müəllim 24 saat ərzində, ən gec dərsin başlanmasına qədər cavab verməlidir. Cavab gəlməsə, yer avtomatik boşalır.",
            )}
          </p>
          <button
            disabled={a.busy || !student}
            className="button blue"
            onClick={send}
          >
            {tr("Sorğunu göndər")}
          </button>
        </Modal>
      )}
      {report && (
        <Modal title={tr("Problem bildir")} close={() => setReport(false)}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (await a.act("report", { gid: g.id, note })) {
                setReport(false);
                a.notice("Müraciət operatora göndərildi.");
              }
            }}
          >
            <Field label="Hansı məlumatı yoxlayaq?">
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                required
                maxLength={500}
              />
            </Field>
            <button className="button blue">{tr("Müraciəti göndər")}</button>
          </form>
        </Modal>
      )}
    </>
  );
}
