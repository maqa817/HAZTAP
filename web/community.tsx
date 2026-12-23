import {ReviewQueue,ActivityPanel} from "./reviews";
import { when, t as tr } from "./i18n";
import { Illustration } from "./illustrations";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { Mail, ShieldCheck } from "lucide-react";
import { api, money } from "../shared/domain";
import { useApp } from "./context";
import { Field, Link } from "./ui";
import { Desk } from "./desk";
import { cloud } from "./cloud";
import { RecoveryForm } from "./auth";

import { BonusWallet, BonusExamples } from "./bonus";

export type Product = {
  id: number;
  kind: string;
  title: string;
  cost: number;
  stock: number;
  link: string;
  price: number;
  variant: string;
};
type Thread = {
  id: number;
  teacher: string;
  learner: string;
  learnerName: string;
  teacherName: string;
  groupTitle?: string;
  status: string;
};
type Chat = {
  thread: Thread;
  more: boolean;
  messages: {
    id: number;
    name: string;
    sender: string;
    body: string;
    at: number;
  }[];
};
export type Wallet = {
  plan: { subject: string; completed: number } | null;
  goal: number | null;
  invited: number;
  points: number;
  referralPoints: number;
  catalog: Product[];
  threads: Thread[];
  ledger: { delta: number; reason: string; at: number }[];
  rewards: {
    id: number;
    sku: number;
    title: string;
    code: string;
    at: number;
  }[];
  payments: { id: number; price: number; points: number; status: string }[];
  style: { theme: string; vipUntil: number } | null;
};
type Row = Record<string, string | number | null>;
const statusNames: Record<string, string> = {
  pending: "Gözləyir",
  accepted: "Yazışma açıqdır",
  closed: "Bağlanıb",
  declined: "Rədd edilib",
  approved: "Təsdiqlənib",
};
const status = (key: string) => statusNames[key] || key;
const action = (op: string, data: Record<string, unknown>) =>
  api("", "community-action", { op, ...data });
function useData<T>(path: string, version = 0, interval = 0) {
  const [result, setResult] = useState<{
    path: string;
    data?: T;
    error?: string;
  }>({ path: "" });
  useEffect(() => {
    let active = true,
      seq = 0;
    const read = async () => {
      const n = ++seq;
      try {
        const data = await api<T>("", path);
        if (active && seq === n) setResult({ path, data });
      } catch (e) {
        if (active && seq === n)
          setResult({ path, error: (e as Error).message });
      }
    };
    if (path) void read();
    const timer =
      interval &&
      window.setInterval(() => {
        if (!document.hidden) void read();
      }, interval);
    return () => {
      active = false;
      if (timer) clearInterval(timer);
    };
  }, [path, version, interval]);
  return result.path === path ? result : { path };
}
function useActions() {
  const app = useApp(),
    lock = useRef(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [version, refresh] = useState(0);
  async function run(op: string, fields: Record<string, unknown>) {
    if (lock.current) return false;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await action(op, fields);
      refresh((v) => v + 1);
      await app.reload();
      app.notice("Yadda saxlanıldı.");
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return { busy, error, version, run };
}
function Issue({ text }: { text?: string }) {
  return text ? (
    <p role="alert" className="error">
      {tr(text)}
    </p>
  ) : null;
}
function Gate({ admin = false }: { admin?: boolean }) {
  const a = useApp();
  return (
    <section className="chapter">
      <div>
        <h1>
          {admin
            ? tr("İdarəetmə mərkəzi")
            : a.url.pathname === "/bonuslar"
              ? tr("Bonuslar")
              : tr("Mesajlar")}
        </h1>
        <p>
          {admin
            ? tr("Bu bölmə üçün administrator hesabı tələb olunur.")
            : tr("Bu bölməni açmaq üçün hesabına daxil ol.")}
        </p>
        <button className="button blue" onClick={() => a.account(true)}>
          {tr("Hesaba daxil ol")}
        </button>
      </div>
      <Illustration
        name={a.url.pathname === "/bonuslar" ? "award" : "literature"}
      />
    </section>
  );
}
export function PasswordPage() {
  const a = useApp();
  const [phase, setPhase] = useState<"checking" | "missing" | "ready" | "done">(
    "checking",
  );
  const [password, setPassword] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!cloud) {
      setPhase("missing");
      return;
    }
    const { data } = cloud.auth.onAuthStateChange((_event, session) => {
      setPhase((current) =>
        current === "done" ? current : session ? "ready" : "missing",
      );
    });
    return () => data.subscription.unsubscribe();
  }, []);
  return (
    <section className="studio-panel password-panel">
      <h1>{tr("Şifrəni yenilə")}</h1>
      {phase === "checking" && <p role="status">{tr("Keçid yoxlanılır…")}</p>}
      {phase === "missing" && (
        <RecoveryForm initialEmail={a.state?.me?.email} />
      )}
      {phase === "ready" && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!cloud) {
              setMessage("Supabase qoşulmayıb.");
              return;
            }
            setBusy(true);
            try {
              const { error } = await cloud.auth.updateUser({ password });
              if (error) {
                if (
                  error.name === "AuthSessionMissingError" ||
                  error.status === 401 ||
                  (error.status === 403 && error.code === "session_not_found")
                ) {
                  setPhase("missing");
                  setPassword("");
                  setMessage("");
                  return;
                }
                throw error;
              }
              setPhase("done");
              setPassword("");
              setMessage(
                "Şifrə dəyişdirildi. Yeni şifrə ilə giriş edə bilərsən.",
              );
              const { error: signOutError } = await cloud.auth.signOut({
                scope: "local",
              });
              if (signOutError) throw signOutError;
              await a.reload();
            } catch (e) {
              setMessage((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <Field label="Yeni şifrə">
            <input
              required
              autoComplete="new-password"
              type="password"
              minLength={8}
              maxLength={200}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          <button className="button blue wide" disabled={busy}>
            {tr("Şifrəni saxla")}
          </button>
        </form>
      )}
      {message && <p role="status">{tr(message)}</p>}
      <div className="actions">
        {phase === "done" && (
          <Link className="button blue" to="/kabinet">
            {tr("Kabinetə keç")}
          </Link>
        )}
        <Link className="button" to="/">
          {tr("Cədvələ qayıt")}
        </Link>
      </div>
    </section>
  );
}
export function BonusPage() {
  const a = useApp(),
    me = a.state.me,
    u = useActions(),
    { data: w, error } = useData<Wallet>(
      me && me.role !== "operator" && a.url.searchParams.get("numune") !== "1"
        ? "community"
        : "",
      u.version,
      60000,
    );
  const samples = a.state.teachers.filter((p) => p.sample);
  if (samples.length && a.url.searchParams.get("numune") === "1")
    return <BonusExamples people={samples} />;
  if (!me)
    return (
      <>
        <Gate />
        {samples.length > 0 && <BonusExamples people={samples} />}
      </>
    );
  if (me.role === "operator")
    return (
      <section className="studio-panel">
        <h1>{tr("Bonuslar")}</h1>
        <Link to="/admin">{tr("İdarəetmə mərkəzi")}</Link>
        {samples.length > 0 && <BonusExamples people={samples} />}
      </section>
    );
  if (!w) return <p role="status">{tr(error) || tr("Balans yüklənir…")}</p>;
  return <BonusWallet w={w} u={u} hasSamples={samples.length > 0} />;
}
function Conversation({ id, admin = false }: { id: number; admin?: boolean }) {
  const a = useApp(),
    u = useActions(),
    [before, setBefore] = useState(0),
    [history, setHistory] = useState<number[]>([]),
    { data: c, error } = useData<Chat>(
      "thread?id=" + id + "&before=" + before,
      u.version,
      before ? 0 : 4500,
    );
  const [draft, setDraft] = useState(""),
    sendKey = useRef("");
  if (!c) return <p>{tr(error) || tr("Yazışma yüklənir…")}</p>;
  const t = c.thread;
  return (
    <section className="chat-box">
      <h2>
        {t.learnerName} ↔ {t.teacherName}
      </h2>
      {t.groupTitle && <p>{t.groupTitle}</p>}
      <p>{tr(status(t.status))}</p>
      <Issue text={u.error} />
      {t.status === "pending" && a.state.me?.id === t.teacher && (
        <div className="actions">
          {(["accepted", "declined"] as const).map((s) => (
            <button
              className="button"
              key={s}
              disabled={u.busy}
              onClick={() => u.run("answerInvite", { id, status: s })}
            >
              {s === "accepted" ? tr("Dəvəti qəbul et") : tr("Dəvəti rədd et")}
            </button>
          ))}
        </div>
      )}
      {c.more && (
        <button
          className="textbtn"
          onClick={() => {
            setHistory([...history, before]);
            setBefore(c.messages[0].id);
          }}
        >
          {tr("Əvvəlki mesajlar")}
        </button>
      )}
      {c.messages.map((m) => (
        <div
          className={"bubble " + (m.sender === a.state.me?.id ? "mine" : "")}
          key={m.id}
        >
          <small>
            {m.name} · {when(m.at)}
          </small>
          <p>{m.body}</p>
        </div>
      ))}
      {before > 0 && (
        <button
          className="textbtn"
          onClick={() => {
            setBefore(history.at(-1) || 0);
            setHistory(history.slice(0, -1));
          }}
        >
          {tr("Sonrakı mesajlar")}
        </button>
      )}
      {t.status === "accepted" && !admin && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (
              await u.run("sendMessage", {
                id,
                body: draft,
                key: (sendKey.current ||= crypto.randomUUID()),
              })
            ) {
              setDraft("");
              sendKey.current = "";
              setBefore(0);
              setHistory([]);
            }
          }}
        >
          <Field label="Mesaj">
            <textarea
              required
              maxLength={2000}
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                sendKey.current = "";
              }}
            />
          </Field>
          <button className="button blue" disabled={u.busy || !draft.trim()}>
            {tr("Göndər")}
          </button>
        </form>
      )}
      {["pending", "accepted"].includes(t.status) && (
        <button
          className="textbtn"
          disabled={u.busy}
          onClick={() => u.run("closeThread", { id })}
        >
          {tr("Yazışmanı bağla")}
        </button>
      )}
    </section>
  );
}
export function Inbox() {
  const a = useApp(),
    me = a.state.me,
    u = useActions(),
    { data: w, error } = useData<Wallet>(
      me ? "community" : "",
      u.version,
      6000,
    ),
    target = a.url.searchParams.get("muellim"),
    [selected, select] = useState(0);
  if (!me) return <Gate />;
  if (!w) return <p>{tr(error) || tr("Dəvətlər yüklənir…")}</p>;
  const existing = w.threads.find((t) => t.teacher === target);
  const teacher = a.state.teachers.find((t) => t.id === target);
  const mismatch = teacher && me.demo !== /^t[123]$/.test(teacher.id);
  return (
    <>
      <div className="studio-mast">
        <div>
          <Mail />
          <h1>{tr("Mesajlar")}</h1>
          <p>{tr("Dərsdən əvvəl müəllimlə tanış ol.")}</p>
        </div>
      </div>
      <Issue text={u.error} />
      {teacher && !existing && (
        <section className="ref-card">
          <div>
            <h2>{teacher.name}</h2>
            <p>
              {mismatch
                ? tr("Demo və şəxsi hesablar ayrı işləyir.")
                : me.role === "family"
                  ? tr(
                      "Müəllim dəvəti qəbul etdikdən sonra mesaj yaza bilərsən.",
                    )
                  : tr("Dəvəti şagird hesabı göndərir.")}
            </p>
          </div>
          <button
            className="button blue"
            disabled={
              u.busy ||
              me.role !== "family" ||
              !!mismatch ||
              me.kind === "guardian"
            }
            onClick={() =>
              u.run("invite", {
                teacher: target,
                gid: Number(a.url.searchParams.get("qrup")) || undefined,
              })
            }
          >
            {tr("Maraq dəvəti göndər")}
          </button>
        </section>
      )}
      <div className="inbox-grid">
        <aside className="studio-panel">
          <h2>{tr("Yazışmalar")}</h2>
          {w.threads.map((t) => (
            <button
              className="thread-link"
              key={t.id}
              onClick={() => select(t.id)}
            >
              {me.role === "teacher" ? t.learnerName : t.teacherName}
              <small>{tr(status(t.status))}</small>
            </button>
          ))}
          {!w.threads.length && <p>{tr("Hələ dəvət yoxdur.")}</p>}
        </aside>
        {(selected || existing?.id || w.threads[0]?.id) && (
          <Conversation
            key={selected || existing?.id || w.threads[0].id}
            id={selected || existing?.id || w.threads[0].id}
          />
        )}
      </div>
    </>
  );
}

const adminTabs = [
  ["checks","Müəllim müraciətləri"],
  ["sessions","Sessiyalar"],
  ["operations", "Qruplar və rezervasiyalar"],
  ["accounts", "İstifadəçilər"],
  ["threads", "Yazışmalar"],
  ["shop", "Bonus mağazası"],
  ["stock", "İmtahan kodları"],
  ["payments", "Ödəniş qəbzləri"],
  ["rewards", "Alınan bonuslar"],
  ["ledger", "Xal hərəkətləri"],
  ["posts", "Portfel paylaşımları"],
  ["events", "Fəaliyyət jurnalı"],
];
const columns: Record<string, string> = {
  id: "№",
  name: "Ad",
  role: "Rol",
  contact: "Əlaqə",
  code: "Kod",
  referrer: "Dəvət edən",
  restriction: "Məhdudiyyət",
  points: "Xal",
  kind: "Növ",
  title: "Adı",
  cost: "Xal",
  active: "Aktiv",
  link: "Ödəniş keçidi",
  price: "Qiymət",
  stock: "Qalan",
  redeemed: "İstifadə №",
  evidence: "Qəbz",
  status: "Status",
  at: "Vaxt",
  delta: "Xal",
  reason: "Səbəb",
  learnerName: "Şagird",
  teacherName: "Müəllim",
  event: "Əməliyyat",
  reference: "Qeyd",
  body: "Mətn",
};
const names: Record<string, string> = {
  teacher: "Müəllim",
  family: "Şagird / ailə",
  operator: "Administrator",
  theme: "Tema",
  vip: "VIP",
  exam: "Sınaq imtahanı",
  pack: "Xal paketi",
};
function value(k: string, v: Row[string]) {
  if (v === null || v === "") return "—";
  if(k==="event")return ({view:"Səhifəyə keçid",login:"Giriş",logout:"Çıxış",session:"Sessiya başladı",leave:"Səhifə bağlandı",profile:"Profil yeniləndi",saveGroup:"Qrup yaradıldı",journalGroup:"Jurnalda qrup yaradıldı",pupilsAdded:"Şagirdlər əlavə edildi",register:"Qeydiyyat",referral:"Dəvətlə qeydiyyat","profile:approved":"Profil təsdiqləndi","teacher:approved":"Müəllim təsdiqləndi",reviewRequested:"Yoxlama sorğusu",acceptTerms:"Şərtlərin qəbulu",savePortfolio:"Portfel yeniləndi"})[v]||v
if (k === "at") return when(Number(v));
  if (k === "price") return money(Number(v));
  if (k === "active") return tr(v ? "Bəli" : "Xeyr");
  return k === "status"
    ? tr(status(String(v)))
    : ["role", "kind"].includes(k)
      ? tr(names[v] || v)
      : v;
}
function Form({
  children,
  save,
  busy,
  label = "Yadda saxla",
}: {
  children: ReactNode;
  save: (f: FormData) => Promise<boolean>;
  busy: boolean;
  label?: string;
}) {
  return (
    <form
      className="admin-form"
      onSubmit={async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const form = e.currentTarget;
        if (await save(new FormData(form))) form.reset();
      }}
    >
      {children}
      <button className="button dark" disabled={busy}>
        {tr(label)}
      </button>
    </form>
  );
}
function ItemForm({
  row,
  ops,
}: {
  row?: Row;
  ops: ReturnType<typeof useActions>;
}) {
  const [kind, setKind] = useState(String(row?.kind || "exam"));
  return (
    <Form
      busy={ops.busy}
      save={(f) =>
        ops.run("saveItem", {
          id: row?.id,
          title: f.get("title"),
          kind,
          cost: Number(f.get("cost")),
          link: f.get("link"),
          price: Math.round(Number(f.get("price")) * 100),
          active: f.has("active"),
        })
      }
    >
      {!row && (
        <Field label="Məhsul növü">
          <select value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="exam">{tr("Sınaq imtahanı")}</option>
            <option value="pack">{tr("Müəllim üçün xal paketi")}</option>
          </select>
        </Field>
      )}
      <Field label="Məhsulun adı">
        <input
          name="title"
          required
          maxLength={100}
          defaultValue={String(row?.title || "")}
        />
      </Field>
      <Field label={kind === "pack" ? "Paketdə xal sayı" : "Qiymət (xal)"}>
        <input
          type="number"
          required
          name="cost"
          min={1}
          max={1000000}
          defaultValue={Number(row?.cost || 100)}
        />
      </Field>
      {kind === "pack" && (
        <>
          <Field label="Ödəniş qiyməti (₼)">
            <input
              name="price"
              type="number"
              step=".01"
              min=".01"
              required
              defaultValue={Number(row?.price || 0) / 100 || ""}
            />
          </Field>
          <Field label="Ödəniş provayderinin HTTPS keçidi">
            <input
              type="url"
              name="link"
              required
              defaultValue={String(row?.link || "")}
            />
          </Field>
        </>
      )}
      <label>
        <input
          type="checkbox"
          name="active"
          defaultChecked={!row || !!row.active}
        />{" "}
        {tr("Mağazada göstər")}
      </label>
    </Form>
  );
}
export function AdminPage() {
  const a = useApp(),
    [section, setSection] = useState("checks"),
    [accountId, chooseAccount] = useState(""),
    [page, setPage] = useState(0),
    [selected, setSelected] = useState<string | number | null>(null),
    op = a.state.me?.role === "operator",
    u = useActions();
  const { data, error } = useData<{
    rows: Row[];
    more: boolean;
    referralPoints: number;
  }>(
    op && !["operations","sessions","checks"].includes(section)
      ? "admin?section=" + section + "&page=" + page
      : "",
    u.version,
  );
  const row = data?.rows.find((r) => r.id === selected);
  if (!op) return <Gate admin />;
  function openSection(next:string){
    setSection(next);
    chooseAccount("");
    setPage(0);
    setSelected(null);
  }
  return (
    <>
      <div className="studio-mast">
        <div>
          <ShieldCheck />
          <h1>{tr("İdarəetmə mərkəzi")}</h1>
          <p>
            {a.state.me?.demo
              ? tr("Demo məlumatları")
              : tr("HAZTAP məlumat bazası")}{" "}
            · {a.state.me?.name}
          </p>
        </div>
      </div>
      <select className="admin-switch" aria-label={tr("Admin bölmələri")} value={section} onChange={e=>openSection(e.target.value)}>
        {adminTabs.map(([k,n])=><option key={k} value={k}>{tr(n)}</option>)}
      </select>
      <nav className="admin-tabs" aria-label={tr("Admin bölmələri")}>
        {adminTabs.map(([k, n]) => (
          <button
            key={k}
            aria-pressed={section === k}
            onClick={()=>openSection(k)}
          >
            {tr(n)}
          </button>
        ))}
      </nav>
      {section==="checks"&&<ReviewQueue openLog={id=>{chooseAccount(id);setSection("sessions")}}/>}
      {section==="sessions"&&<ActivityPanel id={accountId} choose={chooseAccount}/>}
      {section === "operations" && <Desk />}
      <Issue text={error || u.error} />
      {section === "shop" && (
        <section className="studio-panel">
          <details>
            <summary>{tr("Yeni imtahan və ya xal paketi")}</summary>
            <ItemForm ops={u} />
          </details>
          <details>
            <summary>
              {tr("Dəvət üçün xal dəyəri · ")}
              {data?.referralPoints}
            </summary>
            <Form
              busy={u.busy}
              save={(f) =>
                u.run("referralRate", { points: Number(f.get("points")) })
              }
            >
              <Field label="Yeni qeydiyyata görə xal">
                <input
                  name="points"
                  type="number"
                  required
                  min={1}
                  max={100000}
                  defaultValue={data?.referralPoints}
                />
              </Field>
            </Form>
          </details>
        </section>
      )}
      {data && (
        <section className="studio-panel">
          <h2>{adminTabs.find((t) => t[0] === section)?.[1]}</h2>
          {data.rows.length ? (
            <div
              className="admin-scroll"
              tabIndex={0}
              role="region"
              aria-label={tr("Məlumat cədvəli")}
            >
              <table>
                <thead>
                  <tr>
                    <th>{tr("Seç")}</th>
                    {Object.keys(data.rows[0])
                      .filter((k) => columns[k] && k !== "id")
                      .map((k) => (
                        <th key={k}>{tr(columns[k])}</th>
                      ))}
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((r) => (
                    <tr key={r.id} data-selected={selected === r.id}>
                      <td>
                        <button
                          className="button"
                          onClick={() => setSelected(r.id)}
                          aria-label={tr("Qeydi aç ") + r.id}
                        >
                          {tr("Aç")}
                        </button>
                      </td>
                      {Object.entries(r)
                        .filter(([k]) => columns[k] && k !== "id")
                        .map(([k, v]) => (
                          <td key={k}>{value(k, v)}</td>
                        ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p>{tr("Bu bölmədə hələ qeyd yoxdur.")}</p>
          )}
          <div className="actions">
            <button
              disabled={!page}
              className="button"
              onClick={() => {
                setPage(page - 1);
                setSelected(null);
              }}
            >
              {tr("Geri")}
            </button>
            <span>{page + 1}</span>
            <button
              disabled={!data.more}
              className="button"
              onClick={() => {
                setPage(page + 1);
                setSelected(null);
              }}
            >
              {tr("İrəli")}
            </button>
          </div>
        </section>
      )}
      {row && (
        <section key={section + row.id} className="studio-panel">
          <h2>
            {row.title || row.name || tr("Qeyd")} · {row.id}
          </h2>
          {section==="accounts"&&<button className="button" onClick={()=>{chooseAccount(String(row.id));setSelected(null);setSection("sessions")}}>{tr("Fəaliyyət tarixçəsi")}</button>}
          {section === "threads" ? (
            <Conversation admin id={Number(row.id)} />
          ) : (
            <dl>
              {Object.entries(row)
                .filter(([k]) => columns[k])
                .map(([k, v]) => (
                  <div key={k}>
                    <dt>{tr(columns[k])}</dt>
                    <dd>{value(k, v)}</dd>
                  </div>
                ))}
            </dl>
          )}
          {section === "shop" && (
            <>
              <ItemForm row={row} ops={u} />
              {row.kind === "exam" && (
                <Form
                  label="Kodları əlavə et"
                  busy={u.busy}
                  save={(f) =>
                    u.run("stock", { sku: row.id, codes: f.get("codes") })
                  }
                >
                  <Field label="Hər sətirdə bir istifadə edilməmiş imtahan kodu">
                    <textarea required name="codes" maxLength={12000} />
                  </Field>
                </Form>
              )}
            </>
          )}
          {section === "payments" && row.status === "pending" && (
            <Form
              label="Qəbz barədə qərarı saxla"
              busy={u.busy}
              save={(f) =>
                u.run("settleTopup", { id: row.id, status: f.get("status") })
              }
            >
              <p>
                {tr(
                  "Qəbzin nömrəsini, ödəniş məbləğini və valyutanı provayderin hesabında yoxla. Təsdiq müəllimin balansına xal əlavə edir.",
                )}
              </p>
              <Field label="Ödəniş qərarı">
                <select required name="status" defaultValue="">
                  <option value="">{tr("Qərar seç")}</option>
                  <option value="approved">
                    {tr("Ödənişi yoxladım, təsdiqlə")}
                  </option>
                  <option value="declined">{tr("Rədd et")}</option>
                </select>
              </Field>
            </Form>
          )}
          {section === "accounts" && row.role !== "operator" && (
            <>
              <Form
                label="Balansı yenilə"
                busy={u.busy}
                save={(f) =>
                  u.run("adjust", {
                    account: row.id,
                    delta: Number(f.get("delta")),
                    reason: f.get("reason"),
                    key: crypto.randomUUID(),
                  })
                }
              >
                <Field label="Xal dəyişikliyi (+/−)">
                  <input required type="number" name="delta" />
                </Field>
                <Field label="Dəyişiklik səbəbi">
                  <input required name="reason" maxLength={180} />
                </Field>
              </Form>
              <Form
                label={
                  row.restriction ? "Girişi bərpa et" : "Hesaba girişi dayandır"
                }
                busy={u.busy}
                save={(f) =>
                  u.run("restrict", {
                    account: row.id,
                    block: !row.restriction,
                    reason: f.get("reason"),
                  })
                }
              >
                {!row.restriction && (
                  <Field label="Məhdudiyyət səbəbi">
                    <input name="reason" required maxLength={180} />
                  </Field>
                )}
              </Form>
            </>
          )}
          {section === "accounts" && (
            <Form
              label="Adı yenilə"
              busy={u.busy}
              save={(f) =>
                u.run("renameAccount", { account: row.id, name: f.get("name") })
              }
            >
              <Field label="Hesab adı">
                <input
                  name="name"
                  required
                  maxLength={80}
                  defaultValue={String(row.name)}
                />
              </Field>
            </Form>
          )}
          {section === "accounts" && row.role === "teacher" && (
            <button
              className="button"
              onClick={() => {
                if (confirm("VIP və cari tema söndürülsün?"))
                  void u.run("resetStyle", { account: row.id });
              }}
            >
              {tr("VIP və cari temanı söndür")}
            </button>
          )}
          {section === "stock" && !row.redeemed && (
            <button
              className="button"
              onClick={() => {
                if (confirm("Bu kod stokdan silinsin?"))
                  void u.run("removeStock", { id: row.id });
              }}
            >
              {tr("Kodu stokdan sil")}
            </button>
          )}
          {section === "posts" && (
            <button
              className="button"
              onClick={() => {
                if (window.confirm("Bu paylaşım silinsin?"))
                  void u.run("moderatePost", { id: row.id });
              }}
            >
              {tr("Paylaşımı sil")}
            </button>
          )}
        </section>
      )}
    </>
  );
}
