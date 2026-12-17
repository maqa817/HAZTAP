import { schedule, trial, when, t as tr } from "./i18n";
import { useState } from "react";
import { CalendarDays } from "lucide-react";
import { Illustration } from "./illustrations";
import {
  credentials,
  days,
  local,
  money,
  privateDocument,
  statuses,
  type Booking,
  type Fee,
  type Group,
} from "../shared/domain";
import { examSubjects, sectors, selectableSubject } from "../shared/curriculum";
import { metroStations } from "../shared/metro";
import { agenda } from "../shared/journal";
import { useApp } from "./context";
import { Empty, Field, Link, Modal, Seat } from "./ui";
function eventLabel(event: string) {
  const [action, detail] = event.split(" ");
  const labels: Record<string, string> = {
    restore: "Rezervasiya bərpa edilib",
    report: "Elanla bağlı müraciət",
    refer: "Dəvət qəbul edilib",
    book: "Sorğu yaradılıb",
    student: "Şagird əlavə edilib",
    profile: "Profil yenilənib",
    review: "Sənədə baxılıb",
    document: "Məxfi sənəd təqdim edilib",
    saveGroup: "Qrup yadda saxlanılıb",
    availability: "Yerlər yenilənib",
    listing: "Elanın vəziyyəti dəyişib",
    cancelSession: "Dərs ləğv edilib",
    resolve: "Müraciət bağlanıb",
    settle: "Xidmət haqqı üzrə hesablaşma",
    refund: "Geri ödəniş",
    dispute: "Müraciət yaradılıb",
    cancel: "Rezervasiya ləğv edilib",
    decline: "Sorğu qəbul edilməyib",
    accept: "Yer təsdiqlənib",
    alternative: "Yeni vaxt təklif edilib",
    acceptTime: "Yeni vaxt qəbul edilib",
    attendance: "İştirak qeydə alınıb",
    continue: "Ailə davam edir",
    stop: "Ailə davam etmir",
    pay: "Demo ödəniş təsdiqlənib",
    existing: "Əvvəlki şagird qeyd edilib",
    transfer: "Qrup dəyişdirilib",
    expired: "Cavab müddəti bitib",
  };
  return (
    (labels[action] || action) +
    (["refund", "settle"].includes(action) && detail
      ? " · " + money(Number(detail))
      : "")
  );
}
function BookingCard({ b }: { b: Booking }) {
  const a = useApp(),
    role = a.state.me!.role,
    family = role === "family",
    teacher = role === "teacher",
    op = role === "operator";
  const g = a.state.groups.find((g) => g.id === b.gid),
    [sid, setSid] = useState(""),
    [reason, setReason] = useState(""),
    [note, setNote] = useState(""),
    [dispute, setDispute] = useState(false),
    [move, setMove] = useState("");
  const call = (action: string, body: Record<string, unknown> = {}) =>
    a.act(action, {
      id: b.id,
      ...body,
      ...(body.simulate ? { simulate: !!a.state.me?.demo } : {}),
    });
  const btn = (
    label: string,
    action: string,
    data: Record<string, unknown> = {},
    primary = false,
  ) => (
    <button
      className={"button " + (primary ? "blue" : "")}
      disabled={a.busy}
      onClick={() => call(action, data)}
    >
      {a.state.me?.demo
        ? tr(label)
        : tr(label).replace(/ \((?:demo|демо)\)$/i, "")}
    </button>
  );
  const active = ["pending", "alternative", "confirmed"].includes(b.status);
  return (
    <article className="panel record">
      <div className="section-head">
        <span className="area">
          {tr("Rezervasiya № ")}
          {b.id}
        </span>
        <span className="status">{tr(statuses[b.status])}</span>
      </div>
      <h3>
        {b.title} · {b.studentName}
      </h3>
      <p>
        {b.teacherName} · {b.area}
      </p>
      <div className="summary-box">
        <b>{when(b.agreedAt)}</b>
        <span>
          {money(b.price)}
          {tr(" / ay · ")}
          {b.lessons}
          {tr(" dərs · ")}
          {trial(b.trial)}
        </span>
        {b.meeting && (
          <span>
            {tr("Görüş yeri · ")}
            {b.meeting}
          </span>
        )}
        {b.contact && (
          <span>
            {a.state.me?.demo ? tr("Demo əlaqə") : tr("Əlaqə")} · {b.contact}
          </span>
        )}
      </div>
      {b.second && (
        <p>
          {tr("İkinci sınaq dərsi · ")}
          {when(b.second.at)} · {tr(statuses[b.second.attendance])}
        </p>
      )}
      {b.status === "pending" && (
        <p>
          {tr("Cavab üçün son vaxt · ")}
          {when(b.expires)}
        </p>
      )}
      {b.proposedAt && (
        <p>
          <b>
            {tr("Təklif olunan vaxt · ")}
            {when(b.proposedAt)}
          </b>
          <br />
          {tr("Ailənin təsdiqi gözlənilir.")}
        </p>
      )}
      <div className="actions">
        {!family &&
          b.status === "pending" &&
          btn("Sorğunu qəbul et", "accept", {}, true)}
        {!family &&
          ["pending", "alternative"].includes(b.status) &&
          btn("İmtina et", "decline")}
        {family &&
          b.status === "alternative" &&
          btn("Yeni vaxtı qəbul et", "acceptTime", {}, true)}
        {(family || op) &&
          active &&
          b.payment === "none" &&
          btn("Rezervasiyanı ləğv et", "cancel")}
      </div>
      {teacher && ["pending", "alternative"].includes(b.status) && g && (
        <details>
          <summary>{tr("Başqa vaxt təklif et")}</summary>
          <Field label="Yeni dərs vaxtı">
            <select value={sid} onChange={(e) => setSid(e.target.value)}>
              <option value="">{tr("Vaxt seç")}</option>
              {g.sessions
                .filter((s) => s.at !== b.agreedAt)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {when(s.at)}
                  </option>
                ))}
            </select>
          </Field>
          <button
            disabled={!sid || a.busy}
            className="button"
            onClick={() => call("alternative", { sid: +sid })}
          >
            {tr("Təklifi göndər")}
          </button>
        </details>
      )}
      {b.status === "confirmed" && (
        <>
          <p>
            {tr(statuses[b.attendance])}
            {b.enrollment !== "undecided"
              ? " · " + tr(statuses[b.enrollment])
              : ""}
            {b.payment !== "none"
              ? " · " + (tr(statuses[b.payment]) || "Demo ödəniş təsdiqlənib")
              : ""}
          </p>
          {!family && b.attendance === "unknown" && (
            <div className="actions">
              {btn(
                "İştirak edib (demo)",
                "attendance",
                { value: "attended", simulate: true },
                true,
              )}
              {btn("Gəlməyib (demo)", "attendance", {
                value: "missed",
                simulate: true,
              })}
            </div>
          )}
          {!family &&
            b.second?.attendance === "unknown" &&
            b.attendance === "attended" &&
            b.payment === "none" && (
              <div className="actions">
                {btn("İkinci dərsdə iştirak edib (demo)", "attendance", {
                  value: "attended",
                  simulate: true,
                  second: true,
                })}
                {btn("İkinci dərsə gəlməyib (demo)", "attendance", {
                  value: "missed",
                  simulate: true,
                  second: true,
                })}
              </div>
            )}
          {family &&
            b.enrollment === "undecided" &&
            (b.attendance === "attended" || !b.trial) && (
              <div>
                <h4>{tr("Dərslərə davam edirsiniz?")}</h4>
                <div className="actions">
                  {btn("İlk aya davam et", "continue", {}, true)}
                </div>
                <details>
                  <summary>{tr("Davam etmirik")}</summary>
                  <Field label="Səbəb (istəyə görə)">
                    <select
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                    >
                      {[
                        "",
                        "Dərs vaxtı",
                        "Yol",
                        "Qiymət",
                        "Tədris üsulu",
                        "Qrup səviyyəsi",
                      ].map((x) => (
                        <option key={x} value={x}>
                          {tr(x)}
                        </option>
                      ))}
                    </select>
                  </Field>
                  {btn("Qərarı təsdiqlə", "stop", { reason })}
                </details>
              </div>
            )}
          {!family &&
            b.enrollment === "continuing" &&
            b.payment === "none" &&
            btn("İlk ayın ödənişini təsdiqlə (demo)", "pay", {}, true)}
          {(family || op) && ["confirmed", "carried"].includes(b.payment) && (
            <details>
              <summary>{tr("Eyni müəllimin başqa qrupuna keç")}</summary>
              <Field label="Yeni qrup">
                <select value={move} onChange={(e) => setMove(e.target.value)}>
                  <option value="">{tr("Qrup seç")}</option>
                  {a.state.groups
                    .filter(
                      (x) =>
                        x.teacher === b.teacher &&
                        x.id !== b.gid &&
                        x.free > 0 &&
                        !x.stale &&
                        x.status === "active" &&
                        x.sessions.length,
                    )
                    .map((x) => (
                      <option value={x.id} key={x.id}>
                        {x.title} · {x.time} · {money(x.price)}
                      </option>
                    ))}
                </select>
              </Field>
              {move &&
                btn("Keçidi təsdiqlə", "transfer", {
                  gid: +move,
                  sid: a.state.groups.find((x) => x.id === +move)?.sessions[0]
                    .id,
                })}
            </details>
          )}
        </>
      )}
      {op &&
        g?.sessions.length &&
        ["cancelled", "expired", "declined"].includes(b.status) &&
        b.payment === "none" &&
        btn("Yeri bərpa et və ailəyə təklif göndər", "restore", {
          sid: g.sessions[0].id,
        })}
      {op &&
        b.payment === "none" &&
        active &&
        btn("Əvvəlki şagird kimi qeyd et", "existing")}
      {b.reason && <p>{b.reason}</p>}
      <button className="textbtn" onClick={() => setDispute(true)}>
        {tr("Rezervasiya ilə bağlı problem bildir")}
      </button>
      {dispute && (
        <Modal
          title={tr("Rezervasiya ilə bağlı müraciət")}
          close={() => setDispute(false)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (await call("dispute", { note })) setDispute(false);
            }}
          >
            <Field label="Problemi təsvir edin">
              <textarea
                required
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </Field>
            <button className="button blue">{tr("Müraciəti göndər")}</button>
          </form>
        </Modal>
      )}
    </article>
  );
}
function GroupEditor({ g, close }: { g?: Group; close: () => void }) {
  const a = useApp();
  const [grade, setGrade] = useState(String(g?.grade || 9));
  const [goal, setGoal] = useState(g?.goal || "Buraxılış");
  const field = (
    k: string,
    label: string,
    v: string | number,
    type = "text",
  ) => (
    <Field label={label}>
      <input
        name={k}
        type={type}
        defaultValue={v}
        required={k !== "meeting" || !g}
        min={type === "number" ? 0 : undefined}
        step={k === "price" ? "0.01" : undefined}
      />
    </Field>
  );
  const options = (k: string, label: string, values: string[], v?: string) => (
    <Field label={label}>
      <select name={k} defaultValue={v || values[0]}>
        {values.map((x) => (
          <option key={x} value={x}>
            {tr(x)}
          </option>
        ))}
      </select>
    </Field>
  );
  return (
    <Modal title={g ? tr("Qrupu redaktə et") : tr("Yeni qrup")} close={close}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget),
            obj: Record<string, unknown> = Object.fromEntries(data);
          for (const k of [
            "grade",
            "free",
            "capacity",
            "duration",
            "lessons",
            "trial",
          ])
            obj[k] = Number(obj[k]);
          obj.title =
            String(obj.title || "").trim() || obj.subject + " hazırlığı";
          obj.price = Math.round(Number(obj.price) * 100);
          obj.days = data.getAll("day").join(",");
          if (await a.act("saveGroup", { ...obj, gid: g?.id })) close();
        }}
      >
        <div className="formgrid">
          <Field label="Qrupun adı">
            <input
              name="title"
              defaultValue={g?.title || ""}
              placeholder={tr("Məsələn, İngilis dili hazırlığı")}
            />
          </Field>
          <Field label="Sinif">
            <select
              name="grade"
              value={grade}
              onChange={(e) => {
                setGrade(e.target.value);
                if (e.target.value === "9") setGoal("Buraxılış");
              }}
            >
              <option value="9">{tr("9-cu sinif")}</option>
              <option value="11">{tr("11-ci sinif")}</option>
            </select>
          </Field>
          <Field label="İmtahan növü">
            <select
              name="goal"
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
            >
              <option value="Buraxılış">{tr("Buraxılış")}</option>
              {(grade === "11" || goal === "Qəbul") && (
                <option value="Qəbul">{tr("Qəbul")}</option>
              )}
            </select>
          </Field>
          {options(
            "subject",
            "Fənn",
            [
              ...new Set([
                ...examSubjects(grade, goal),
                ...(g?.subject && selectableSubject(g.subject)
                  ? [g.subject]
                  : []),
              ]),
            ],
            g?.subject || "Riyaziyyat",
          )}
          {options("format", "Format", ["Əyani", "Onlayn"], g?.format)}
          {options("kind", "Dərs növü", ["Qrup", "Fərdi"], g?.kind)}
          <Field label="İctimai ərazi">
            <input
              name="area"
              list="group-metro-stations"
              defaultValue={g?.area || metroStations[0]}
              required
            />
          </Field>
          <datalist id="group-metro-stations">
            {metroStations.map((station) => (
              <option key={station} value={station} />
            ))}
          </datalist>
          {field(
            "meeting",
            g
              ? "Yeni görüş yeri (dəyişmirsə boş saxlayın)"
              : "Məxfi görüş yeri",
            "",
          )}
          {options(
            "language",
            "Tədris bölməsi",
            [...new Set([...sectors, ...(g?.language ? [g.language] : [])])],
            g?.language,
          )}
          {field("level", "Səviyyə", g?.level || "Əsas")}
          {field("price", "Aylıq qiymət (₼)", g ? g.price / 100 : 50, "number")}
          {field("lessons", "Ayda dərs sayı", g?.lessons || 8, "number")}
          {field(
            "duration",
            "Dərsin müddəti (dəq.)",
            g?.duration || 90,
            "number",
          )}
          {field("capacity", "Qrupun tutumu", g?.capacity || 8, "number")}
          {field("free", "Boş yerlər", g?.free ?? 4, "number")}
          {options(
            "trial",
            "Pulsuz sınaq dərsləri",
            ["0", "1", "2"],
            String(g?.trial ?? 1),
          )}
          {field("time", "Başlama vaxtı", g?.time || "16:00", "time")}
        </div>
        <fieldset>
          <legend>{tr("Dərs günləri")}</legend>
          {days.map((v, i) => (
            <label className="check" key={v}>
              <input
                type="checkbox"
                name="day"
                value={i}
                defaultChecked={(g?.days || "1,4")
                  .split(",")
                  .includes(String(i))}
              />
              {tr(v)}
            </label>
          ))}
        </fieldset>
        <button className="button blue">{tr("Qrupu yadda saxla")}</button>
      </form>
    </Modal>
  );
}
function GroupManage({ g }: { g: Group }) {
  const a = useApp(),
    [edit, setEdit] = useState(false),
    [count, setCount] = useState(g.free),
    [sid, setSid] = useState("");
  return (
    <div className="panel">
      <div className="section-head">
        <AreaLabel g={g} />
        <Seat g={g} />
      </div>
      <h3>
        {g.title} · {g.time}
      </h3>
      <p>
        {schedule(g)} · {money(g.price)}
        {tr("/ay · ")}
        {tr(statuses[g.status])}
      </p>
      <div className="actions">
        <Link to={"/qrup/" + g.id} className="button">
          {tr("Ailə görünüşü")}
        </Link>
        {["teacher", "operator"].includes(a.state.me?.role || "") && (
          <button className="button" onClick={() => setEdit(true)}>
            {tr("Redaktə et")}
          </button>
        )}
      </div>
      <details>
        <summary>{tr("Yerlər və qrupun vəziyyəti")}</summary>
        <Field label="Boş yerlərin sayı">
          <input
            type="number"
            min={0}
            max={g.capacity}
            value={count}
            onChange={(e) => setCount(+e.target.value)}
          />
        </Field>
        <div className="actions">
          <button
            className="button"
            onClick={() => a.act("availability", { gid: g.id, free: count })}
          >
            {tr("Yerləri yenilə")}
          </button>
          {[
            "active",
            "paused",
            "closed",
            ...(a.state.me?.role === "operator" ? ["review"] : []),
          ]
            .filter((s) => s !== g.status)
            .map((s) => (
              <button
                key={s}
                className="button"
                onClick={() => a.act("listing", { gid: g.id, status: s })}
              >
                {
                  {
                    active: "Aç",
                    paused: "Fasilə ver",
                    closed: "Qrupu bağla",
                    review: "Yoxlamaya götür",
                  }[s]
                }
              </button>
            ))}
        </div>
        <Field label="Ləğv ediləcək dərs">
          <select value={sid} onChange={(e) => setSid(e.target.value)}>
            <option value="">{tr("Tarix seçin")}</option>
            {g.sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {when(s.at)}
              </option>
            ))}
          </select>
        </Field>
        <button
          className="button"
          disabled={!sid}
          onClick={async () => {
            if (await a.act("cancelSession", { gid: g.id, sid: +sid }))
              setSid("");
          }}
        >
          {tr("Seçilmiş dərsi ləğv et")}
        </button>
      </details>
      {edit && <GroupEditor g={g} close={() => setEdit(false)} />}
    </div>
  );
}
function AreaLabel({ g }: { g: Group }) {
  return <span className="area">{g.area}</span>;
}
function FeeCard({ f }: { f: Fee }) {
  const a = useApp(),
    [v, setV] = useState(String(f.refund / 100));
  return (
    <article className="panel">
      <div className="section-head">
        <h3>
          {money(f.amount)}
          {tr(" xidmət haqqı")}
        </h3>
        <span className="status">
          {f.amount === 0
            ? tr("Geri çevrilib")
            : f.amount === f.collected
              ? tr("Hesablaşılıb")
              : f.collected > f.amount
                ? tr("Kredit qalığı")
                : tr("Ödənilməyib")}
        </span>
      </div>
      <p>
        {f.teacherName} · {f.studentName}
        {tr(" · Rezervasiya № ")}
        {f.booking}
      </p>
      <p>
        {tr("İlk ayın ödənişi ")}
        {money(f.price)}
        {tr(" · son tarix ")}
        {when(f.due)}
        <br />
        {tr("Müəllimdən alınıb ")}
        {money(f.collected)}
        {tr(" · ailəyə qaytarılıb")} {money(f.refund)}
      </p>
      {a.state.me?.role === "operator" && (
        <div>
          {f.collected !== f.amount && (
            <button
              className="button blue"
              onClick={() => a.act("settle", { id: f.id })}
            >
              {a.state.me?.demo
                ? tr("Hesablaşmanı təsdiqlə (demo)")
                : tr("Hesablaşmanı təsdiqlə")}
            </button>
          )}
          <details>
            <summary>{tr("Geri ödəniş düzəlişi")}</summary>
            <Field label="Ailəyə cəmi qaytarılan məbləğ (₼)">
              <input
                type="number"
                value={v}
                step=".01"
                min={f.refund / 100}
                max={f.price / 100}
                onChange={(e) => setV(e.target.value)}
              />
            </Field>
            <button
              className="button"
              onClick={() =>
                a.act("refund", { id: f.id, refund: Math.round(+v * 100) })
              }
            >
              {tr("Düzəlişi qeyd et")}
            </button>
          </details>
        </div>
      )}
    </article>
  );
}
function PrivateFiles() {
  const a = useApp(),
    [file, setFile] = useState<File | null>(null),
    [kind, setKind] = useState("credential"),
    [error, setError] = useState("");
  return (
    <form
      className="panel"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!file) return;
        setError("");
        if (file.size > 500000) {
          setError("Fayl ən çox 500 KB ola bilər.");
          return;
        }
        try {
          const content = await new Promise<string>((resolve, reject) => {
            const r = new FileReader();
            r.onload = () => resolve(String(r.result).split(",")[1]);
            r.onerror = reject;
            r.readAsDataURL(file);
          });
          await a.act("document", {
            kind,
            mime: file.type,
            filename: file.name,
            content,
          });
        } catch {
          setError("Fayl oxunmadı. Başqa fayl seçin.");
        }
      }}
    >
      <h3>{tr("Məxfi sənədlər")}</h3>
      <p>
        {tr(
          "Demo üçün uydurma sənəd seçin. Faylı yalnız siz və operator aça bilər.",
        )}
      </p>
      <Field label="Sənədin növü">
        <select value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="credential">{tr("İxtisas sənədi")}</option>
          <option value="identity">{tr("Şəxsiyyət sənədi")}</option>
        </select>
      </Field>
      <Field label="Demo fayl (PDF, PNG və ya JPEG, ən çox 500 KB)">
        <input
          type="file"
          required
          accept="application/pdf,image/png,image/jpeg"
          onChange={(e) => setFile(e.target.files?.[0] || null)}
        />
      </Field>
      {error && (
        <p role="alert" className="error">
          {tr(error)}
        </p>
      )}
      <button className="button" disabled={a.busy}>
        {tr("Faylı təqdim et")}
      </button>
    </form>
  );
}
import { PortfolioEditor } from "./portfolio-editor";
function Profile() {
  const a = useApp(),
    p =
      a.state.profile ||
      a.state.groups.find((g) => g.teacher === a.state.me?.id)?.person;
  return (
    <form
      className="panel"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const data: Record<string, unknown> = {
          name: f.get("name"),
          workplace:f.get("workplace"),
          intro: f.get("intro"),
          method: f.get("method"),
          experience: Number(f.get("years")),
          sectors: f.getAll("sector"),
        };
        await a.act("profile", data);
      }}
    >
      <h2>{tr("Müəllim profili")}</h2>
      <p>{tr("Özünü və dərslərini qısaca tanıt. Bu məlumatlar ailələrə görünəcək.")}</p>
      <Field label="Ad və soyad">
        <input name="name" required defaultValue={p?.name} />
      </Field>
      <Field label="İş yeri (istəyə görə)"><input name="workplace" maxLength={120} placeholder={tr("Məktəb, lisey və ya tədris mərkəzi")} defaultValue={p?.workplace||""}/></Field>
      <Field label="Özünüzü təqdim edin">
        <textarea name="intro" rows={3} maxLength={600} placeholder={tr("Hansı fənni, hansı siniflərə tədris edirsən?")} required defaultValue={p?.intro} />
      </Field>
      <fieldset>
        <legend>{tr("Tədris bölmələri")}</legend>
        {sectors.map((sector) => (
          <label className="check" key={sector}>
            <input
              name="sector"
              type="checkbox"
              value={sector}
              defaultChecked={p?.sectors?.includes(sector)}
            />
            {tr(sector)}
          </label>
        ))}
      </fieldset>
      <Field label="Tədris üsulu">
        <textarea name="method" rows={3} maxLength={600} placeholder={tr("Məsələn, mövzu izahı, praktika və həftəlik sınaq")} required defaultValue={p?.method} />
      </Field>
      <Field label="Təcrübə (il)">
        <input
          name="years"
          required
          type="number"
          min="0"
          max="65"
          defaultValue={p?.experience}
        />
      </Field>
      <button className="button blue" disabled={a.busy}>{tr("Profili yadda saxla")}</button>
      {p?.reviewStatus==="approved"&&!a.state.me?.demo&&<p>{tr("Əsas məlumatları dəyişəndə profil yenidən yoxlamaya göndərilə bilər.")}</p>}
    </form>
  );
}
export function Desk() {
  const [downloadError, setDownloadError] = useState("");
  const a = useApp(),
    role = a.state.me?.role;
  const [tab, setTab] = useState(
      a.state.me?.role === "teacher" &&
        !a.state.me.demo &&
        !a.state.groups.some((g) => g.teacher === a.state.me?.id)
        ? "profile"
        : "bookings",
    ),
    [creating, setCreating] = useState(false),
    [student, setStudent] = useState("");
  if (!role)
    return (
      <div className="chapter chapter-plan">
        <div>
          <h1>{tr("Rezervasiyalarınız")}</h1>
          <p>
            {tr(
              "Dərsin vaxtı, müəllimin cavabı və görüş yeri ailə kabinetində bir yerdədir.",
            )}
          </p>
          <button className="button blue" onClick={() => a.account()}>
            {tr("Hesabıma daxil ol")}
          </button>
        </div>
        <Illustration name="planner" />
      </div>
    );
  const family = role === "family",
    op = role === "operator",
    groups = a.state.groups.filter((g) =>
      op ? g.id < 100000 === a.state.me?.demo : g.teacher === a.state.me?.id,
    );
  const tabs = family
    ? [
        ["bookings", "Rezervasiyalar"],
        ["students", "Şagirdlər"],
      ]
    : [
        ["bookings", "Sorğular"],
        ["groups", "Qruplar"],
        ["fees", "Xidmət haqları"],
        ...(op
          ? [
              ["queue", "Yoxlama növbəsi"],
              ["events", "Əməliyyat tarixçəsi"],
            ]
          : [["profile", "Profil"]]),
      ];
  const plan = agenda(a.state);
  const sorted = [...a.state.bookings].sort(
    (b, c) => Number(c.status === "pending") - Number(b.status === "pending"),
  );
  return (
    <>
      <div
        className={
          "desk-head chapter " +
          (family ? "chapter-plan" : op ? "chapter-city" : "chapter-lesson")
        }
      >
        <div>
          <span className="area">
            {a.state.me!.demo
              ? "Demo hesab"
              : a.state.me!.kind === "student"
                ? tr("Şagird")
                : a.state.me!.kind === "guardian"
                  ? "Valideyn"
                  : "Hesab"}{" "}
            · {a.state.me!.name}
          </span>
          <h1>
            {family
              ? a.state.me!.kind === "student"
                ? tr("Şagird kabineti")
                : tr("Ailə kabineti")
              : op
                ? tr("Operator kabineti")
                : tr("Müəllim kabineti")}
          </h1>
        </div>
        <button className="button" onClick={() => a.reload()}>
          {tr("Yenilə")}
        </button>
        <Illustration name={family ? "planner" : "teacher"} />
      </div>
      {role==="teacher" && a.state.profile?.reviewStatus && a.state.profile.reviewStatus!=="approved" && <section className="review-hint" role="status"><strong>{tr(a.state.profile.reviewStatus==="changes"?"Düzəliş istənilib":a.state.profile.intro?"Admin təsdiqi gözlənilir":"Profilini tamamla")}</strong>
      <p>{a.state.profile.reviewNote||tr("Profilini yadda saxla və qrupunu hazırla. Təsdiqdən sonra onlar axtarışda görünəcək.")}</p>
      {tab!=="profile"&&<button className="button" onClick={()=>setTab("profile")}>{tr("Profili redaktə et")}</button>}</section>}
      <section className="agenda-note">
        <CalendarDays aria-hidden="true" />
        <div>
          <h2>{tr(plan.title)}</h2>
          <p>{tr(plan.text)}</p>
        </div>
        {plan.tab === "search" ? (
          <Link className="textbtn" to={a.backSearch}>
            {tr("Cədvəli aç")}
          </Link>
        ) : (
          tab !== plan.tab && (
            <button className="textbtn" onClick={() => setTab(plan.tab)}>
              {plan.tab === "queue"
                ? tr("Növbəni aç")
                : plan.tab === "groups"
                  ? tr("Qruplarıma keç")
                  : tr("Sorğulara keç")}
            </button>
          )
        )}
      </section>
      {!family && !op && (
        <section className="today panel">
          <h2>
            <CalendarDays />
            {tr(" Bugünkü dərslər")}
          </h2>
          {groups.flatMap((g) =>
            g.sessions
              .filter(
                (s) =>
                  local(s.at).toISOString().slice(0, 10) ===
                  local(Date.now()).toISOString().slice(0, 10),
              )
              .map((s) => (
                <p key={s.id}>
                  {when(s.at)} · {g.title} · {g.area}
                </p>
              )),
          )}
          {!groups.some((g) =>
            g.sessions.some(
              (s) =>
                local(s.at).toISOString().slice(0, 10) ===
                local(Date.now()).toISOString().slice(0, 10),
            ),
          ) && <p>{tr("Bu gün üçün qarşıda dərs yoxdur.")}</p>}
        </section>
      )}
      <nav className="tabs" aria-label={tr("Kabinet bölmələri")}>
        {tabs.map(([k, v]) => (
          <button
            aria-current={tab === k ? "page" : undefined}
            key={k}
            onClick={() => setTab(k)}
          >
            {tr(v)}
          </button>
        ))}
      </nav>
      <div className="desk-body" key={tab}>
        {tab === "bookings" && (
          <>
            {!sorted.length && (
              <Empty title={tr("Hələ rezervasiya yoxdur")}>
                <Link className="button blue" to={a.backSearch}>
                  {tr("Dərs cədvəlinə bax")}
                </Link>
              </Empty>
            )}
            {sorted.map((b) => (
              <BookingCard key={b.id} b={b} />
            ))}
          </>
        )}
        {tab === "groups" && (
          <>
            {!op && (
              <button className="button blue" onClick={() => setCreating(true)}>
                {tr("Yeni qrup yarat")}
              </button>
            )}
            {groups.map((g) => (
              <GroupManage key={g.id} g={g} />
            ))}
            {creating && <GroupEditor close={() => setCreating(false)} />}
          </>
        )}
        {tab === "fees" && (
          <>
            <p>
              {tr(
                "Ailə ilk ayın təhsil haqqını birbaşa müəllimə ödəyir. Yeni şagird üçün birdəfəlik xidmət haqqı 10 ₼ təşkil edir.",
              )}
            </p>
            {a.state.fees.map((f) => (
              <FeeCard f={f} key={f.id} />
            ))}
            {!a.state.fees.length && (
              <Empty title={tr("Hələ xidmət haqqı yoxdur")}>
                <p>{tr("İlk uyğun ödəniş təsdiqləndikdə burada görünəcək.")}</p>
              </Empty>
            )}
          </>
        )}
        {tab === "students" && (
          <div className="panel">
            <h2>{tr("Ailədəki şagirdlər")}</h2>
            {a.state.students.map((s) => (
              <details key={s.id} open={!a.state.me?.demo}>
                <summary>
                  {s.name}
                  {tr(" · Şagird profili")}
                </summary>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const p = Object.fromEntries(new FormData(e.currentTarget));
                    a.act("learnerProfile", {
                      ...p,
                      student: s.id,
                      grade: Number(p.grade),
                    });
                  }}
                >
                  <Field label="Ad">
                    <input
                      name="name"
                      required
                      maxLength={40}
                      defaultValue={s.name}
                    />
                  </Field>
                  <div className="formgrid">
                    <Field label="Sinif">
                      <select name="grade" defaultValue={s.grade || 9}>
                        <option>9</option>
                        <option>11</option>
                      </select>
                    </Field>
                    <Field label="İmtahan">
                      <select name="goal" defaultValue={s.goal || "Buraxılış"}>
                        <option value="Buraxılış">{tr("Buraxılış")}</option>
                        <option value="Qəbul">{tr("Qəbul")}</option>
                      </select>
                    </Field>
                    <Field label="Fənn">
                      <input
                        name="subject"
                        list={"learner-subjects-" + s.id}
                        required
                        defaultValue={s.subject || "Riyaziyyat"}
                      />
                    </Field>
                    <datalist id={"learner-subjects-" + s.id}>
                      {examSubjects().map((subject) => (
                        <option key={subject} value={subject} />
                      ))}
                    </datalist>
                    <Field label="Üstünlük verilən ərazi">
                      <input
                        name="area"
                        defaultValue={s.area || ""}
                        list={"learner-areas-" + s.id}
                      />
                      <datalist id={"learner-areas-" + s.id}>
                        {metroStations.map((station) => (
                          <option key={station} value={station} />
                        ))}
                      </datalist>
                    </Field>
                  </div>
                  <button className="button blue">
                    {tr("Şagird profilini saxla")}
                  </button>
                </form>
              </details>
            ))}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (await a.act("student", { name: student })) setStudent("");
              }}
            >
              <Field label="Şagirdin adı">
                <input
                  value={student}
                  onChange={(e) => setStudent(e.target.value)}
                  required
                  maxLength={40}
                />
              </Field>
              <button className="button">{tr("Şagird əlavə et")}</button>
            </form>
          </div>
        )}
        {((family && tab === "students") || tab === "profile") && (
          <section className="panel">
            <h3>{tr("Dəvət kodunuz")}</h3>
            <b>{a.state.me!.code}</b>
            <p>
              <Link to="/bonuslar">{tr("Bonus balansına bax")}</Link>
            </p>
          </section>
        )}
        {tab === "profile" && (
          <>
            <Profile />
            <PortfolioEditor />
            <PrivateFiles />
          </>
        )}
        {tab === "queue" && (
          <>
            <h2>{tr("Müraciətlər")}</h2>
            {!a.state.issues.length && <p>{tr("Açıq müraciət yoxdur.")}</p>}
            {a.state.issues.map((i) => (
              <div className="panel" key={i.id}>
                <h3>
                  {tr("Qrup № ")}
                  {i.gid} {i.booking ? tr("· Rezervasiya № ") + i.booking : ""}
                </h3>
                <p>{i.note}</p>
                {i.status === "open" ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      a.act("resolve", {
                        id: i.id,
                        note: new FormData(e.currentTarget).get("note"),
                      });
                    }}
                  >
                    <Field label="Həllin izahı">
                      <input name="note" required />
                    </Field>
                    <div className="actions">
                      <button className="button blue">
                        {tr("Müraciəti bağla")}
                      </button>
                      <button
                        type="button"
                        className="button"
                        onClick={() =>
                          a.act("listing", { gid: i.gid, status: "review" })
                        }
                      >
                        {tr("Qrupu yoxlamaya götür")}
                      </button>
                    </div>
                  </form>
                ) : (
                  <p>
                    {tr("Həll edilib · ")}
                    {i.resolution}
                  </p>
                )}
              </div>
            ))}
            <h2>{tr("Sənədlər")}</h2>
            {downloadError && <p role="alert">{tr(downloadError)}</p>}
            {a.state.reviews.map((r) => (
              <div className="panel" key={r.id}>
                <b>{r.name}</b>
                <p>
                  {tr(credentials[r.credential])} ·{" "}
                  {r.document || tr("Sənəd yoxdur")}
                </p>
                {r.files.map((f) => (
                  <p key={f.kind}>
                    <button
                      type="button"
                      className="button"
                      onClick={async () => {
                        setDownloadError("");
                        try {
                          const blob = await privateDocument(r.id, f.kind);
                          const url = URL.createObjectURL(blob);
                          const link = document.createElement("a");
                          link.href = url;
                          link.download = f.filename;
                          link.click();
                          window.setTimeout(
                            () => URL.revokeObjectURL(url),
                            30000,
                          );
                        } catch {
                          setDownloadError("Sənədi yükləmək mümkün olmadı.");
                        }
                      }}
                    >
                      {f.kind === "identity"
                        ? tr("Şəxsiyyət sənədi")
                        : tr("İxtisas sənədi")}{" "}
                      · {f.filename}
                    </button>
                  </p>
                ))}
                <div className="actions">
                  {r.document &&
                    ["reviewed", "independent"].map((v) => (
                      <button
                        key={v}
                        className="button"
                        onClick={() =>
                          a.act("review", { teacher: r.id, value: v })
                        }
                      >
                        {tr(credentials[v])}
                      </button>
                    ))}
                </div>
              </div>
            ))}
            <h2>{tr("Yenilənməli qruplar")}</h2>
            {groups
              .filter((g) => g.stale)
              .map((g) => (
                <GroupManage key={g.id} g={g} />
              ))}
          </>
        )}
        {op && a.url.pathname !== "/admin" && (
          <Link className="button" to="/admin">
            {tr("İdarəetmə mərkəzini aç")}
          </Link>
        )}
        {tab === "events" && (
          <div className="panel">
            <h2>{tr("Əməliyyat tarixçəsi")}</h2>
            {a.state.events.map((e) => (
              <p key={e.id}>
                {when(e.at)} · {tr(eventLabel(e.event))} · № {e.reference}
              </p>
            ))}
            {!a.state.events.length && (
              <p>{tr("Hələ əməliyyat qeydə alınmayıb.")}</p>
            )}
          </div>
        )}
      </div>
    </>
  );
}
