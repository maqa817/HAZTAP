import { when, t as tr } from "./i18n";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  ArrowUpRight,
  Coins,
  Crown,
  Gift,
  Mail,
  Paintbrush,
  Ticket,
  ShieldCheck,
  Copy,
} from "lucide-react";
import { api, money } from "../shared/domain";
import { useApp } from "./context";
import { Field, Link } from "./ui";
import { Desk } from "./desk";
import { authErrorMessage, cloud, firebaseAuth, requestRecoveryEmail } from "./cloud";

type Product = {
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
type Wallet = {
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
    <section className="studio-panel">
      <h1>{admin ? tr("İdarəetmə mərkəzi") : tr("Şəxsi kabinet")}</h1>
      <p>
        {admin
          ? tr("Bu bölmə üçün administrator hesabı tələb olunur.")
          : tr("Bu bölməni açmaq üçün hesabına daxil ol.")}
      </p>
      <button className="button blue" onClick={() => a.account(true)}>
        {tr("Hesaba daxil ol")}
      </button>
    </section>
  );
}
export function PasswordPage() {
  const [phase, setPhase] = useState<
    "checking" | "missing" | "ready" | "sent" | "done"
  >("checking");
  const [email, setEmail] = useState("");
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
        current === "done" || current === "sent"
          ? current
          : session
            ? "ready"
            : "missing",
      );
    });
    return () => data.subscription.unsubscribe();
  }, []);
  return (
    <section className="studio-panel">
      <h1>{tr("Şifrəni yenilə")}</h1>
      {phase === "checking" && <p role="status">{tr("Keçid yoxlanılır…")}</p>}
      {phase === "missing" &&
        (cloud || firebaseAuth ? (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if ((!cloud && !firebaseAuth) || busy) return;
              setBusy(true);
              setMessage("");
              try {
                await requestRecoveryEmail(email);
                setPhase("sent");
              } catch (error) {
                setMessage(authErrorMessage(error));
              } finally {
                setBusy(false);
              }
            }}
          >
            <p>
              {tr(
                firebaseAuth ? "Şifrəni yeniləmək üçün e-poçt ünvanını yaz." : "Bu brauzerdə şifrəni yeniləmək üçün aktiv sessiya yoxdur. Yeni keçid istə və e-poçtdakı son məktubu bu brauzerdə aç.",
              )}
            </p>
            <Field label="E-poçt">
              <input
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Field>
            <button className="button blue" disabled={busy}>
              {tr("Yeni bərpa keçidi istə")}
            </button>
          </form>
        ) : (
          <p>{tr("E-poçtla bərpa xidməti qoşulmayıb.")}</p>
        ))}
      {phase === "sent" && (
        <p role="status">
          {tr(
            firebaseAuth ? "Bu e-poçtla hesab varsa, bərpa məktubu göndərildi. Keçidi istənilən cihazda aça bilərsən." : "Bu e-poçtla hesab varsa, bərpa məktubu göndərildi. Məktubdakı keçidi bu brauzerdə aç.",
          )}
        </p>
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
              await cloud.auth.signOut({ scope: "local" });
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
              minLength={10}
              maxLength={200}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          <button className="button blue" disabled={busy}>
            {tr("Şifrəni saxla")}
          </button>
        </form>
      )}
      <p role="status">{tr(message)}</p>
      {phase === "done" && (
        <Link className="button blue" to="/kabinet">
          {tr("Kabinetə keç")}
        </Link>
      )}
      <Link to="/">{tr("Cədvələ qayıt")}</Link>
    </section>
  );
}
export function BonusPage() {
  const a = useApp(),
    me = a.state.me,
    u = useActions(),
    { data: w, error } = useData<Wallet>(me ? "community" : "", u.version);
  const keys = useRef<Record<number, string>>({}),
    [receipt, setReceipt] = useState<Record<number, string>>({});
  if (!me) return <Gate />;
  if (!w) return <p role="status">{tr(error) || tr("Balans yüklənir…")}</p>;
  const teacher = me.role === "teacher";
  return (
    <>
      <div className="studio-mast">
        <div>
          <Coins />
          <h1>{tr("Bonuslar")}</h1>
          <p>{teacher ? tr("Profil emalatxanası") : tr("Sınaq imtahanları")}</p>
        </div>
        <div className="point-counter">
          <strong>{w.points}</strong>
          <span>{tr("bonus xalı")}</span>
        </div>
      </div>
      <Issue text={u.error} />
      <section className="ref-card">
        <div>
          <h2>{tr("Dəvət kodun")}</h2>
          <p>
            {tr("Şagird qeydiyyatda kodunu istifadə edəndə ")}
            {w.referralPoints}
            {tr(" xal qazanırsan.")}
          </p>
        </div>
        <div>
          <code>{me.code}</code>
          <button
            className="iconbtn"
            aria-label={tr("Dəvət kodunu kopyala")}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(me.code);
                a.notice("Dəvət kodu kopyalandı.");
              } catch {
                a.notice(me.code);
              }
            }}
          >
            <Copy />
          </button>
        </div>
      </section>
      <div className="reward-grid">
        {w.catalog.map((s) => {
          const Icon =
              s.kind === "exam"
                ? Ticket
                : s.kind === "vip"
                  ? Crown
                  : s.kind === "pack"
                    ? Coins
                    : Paintbrush,
            owned = s.kind === "theme" && w.rewards.some((r) => r.sku === s.id);
          return (
            <article
              key={s.id}
              className={"reward-card reward-" + (s.variant || s.kind)}
            >
              <div className="reward-object" aria-hidden="true">
                <Icon />
              </div>
              <h2>{s.title}</h2>
              <p>
                {s.kind === "pack"
                  ? money(s.price) + " · " + s.cost + " xal"
                  : s.cost + " xal"}
                {s.kind === "exam" && " · " + s.stock + tr(" kod mövcuddur")}
              </p>
              {s.kind === "vip" && (
                <p>
                  {tr(
                    "Axtarış filtrlərinə uyğun qrupların VIP nişanı ilə önə çıxır.",
                  )}
                  {w.style &&
                    w.style.vipUntil > Date.now() &&
                    tr(" Bitmə vaxtı: ") + when(w.style.vipUntil)}
                </p>
              )}
              {s.kind === "pack" ? (
                <>
                  <a href={s.link} target="_blank" rel="noreferrer">
                    {tr("Ödəniş səhifəsi ")}
                    <ArrowUpRight />
                  </a>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (
                        await u.run("topup", {
                          sku: s.id,
                          evidence: receipt[s.id],
                        })
                      )
                        setReceipt({ ...receipt, [s.id]: "" });
                    }}
                  >
                    <Field label="Ödəniş qəbzinin nömrəsi">
                      <input
                        required
                        maxLength={120}
                        value={receipt[s.id] || ""}
                        onChange={(e) =>
                          setReceipt({ ...receipt, [s.id]: e.target.value })
                        }
                      />
                    </Field>
                    <button disabled={u.busy} className="button">
                      {tr("Yoxlamaya göndər")}
                    </button>
                  </form>
                </>
              ) : owned ? (
                <button
                  className="button"
                  disabled={u.busy || w.style?.theme === s.variant}
                  onClick={() => u.run("theme", { theme: s.variant })}
                >
                  {w.style?.theme === s.variant
                    ? tr("Profilində aktivdir")
                    : tr("Temanı tətbiq et")}
                </button>
              ) : (
                <button
                  className="button dark"
                  disabled={
                    u.busy ||
                    w.points < s.cost ||
                    (s.kind === "exam" && !s.stock)
                  }
                  onClick={async () => {
                    const key = (keys.current[s.id] ||= crypto.randomUUID());
                    if (await u.run("redeem", { sku: s.id, key }))
                      delete keys.current[s.id];
                  }}
                >
                  {s.kind === "exam" && !s.stock
                    ? tr("Kodlar gözlənilir")
                    : w.points < s.cost
                      ? tr("Xal çatmır")
                      : s.kind === "exam"
                        ? tr("İmtahan kodunu al")
                        : tr("Aktivləşdir")}
                </button>
              )}
            </article>
          );
        })}
      </div>
      {teacher && !w.catalog.some((s) => s.kind === "pack") && (
        <p>{tr("Satış üçün xal paketi hələ əlavə edilməyib.")}</p>
      )}
      {teacher && w.style?.theme && w.style.theme !== "ink" && (
        <button
          className="textbtn"
          onClick={() => u.run("theme", { theme: "ink" })}
        >
          {tr("Standart temaya qayıt")}
        </button>
      )}
      {!!w.rewards.filter((r) => r.code).length && (
        <section className="studio-panel">
          <h2>{tr("İmtahan kodlarım")}</h2>
          {w.rewards
            .filter((r) => r.code)
            .map((r) => (
              <p key={r.id}>
                {r.title} · <code>{r.code}</code>
              </p>
            ))}
        </section>
      )}
      <section className="studio-panel">
        <h2>{tr("Xal tarixçəsi")}</h2>
        {w.ledger.length ? (
          w.ledger.map((l, i) => (
            <div className="ledger-line" key={i}>
              <span>
                {l.reason}
                <small>{when(l.at)}</small>
              </span>
              <b>
                {l.delta > 0 ? "+" : ""}
                {l.delta}
              </b>
            </div>
          ))
        ) : (
          <p>{tr("İlk xalın dəvət qəbul ediləndə burada görünəcək.")}</p>
        )}
        {w.payments.map((p) => (
          <p key={p.id}>
            {tr("Qəbz № ")}
            {p.id} · {p.points}
            {tr(" xal · ")}
            {money(p.price)} · {tr(status(p.status))}
          </p>
        ))}
      </section>
    </>
  );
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
      <p>
        {tr(status(t.status))}
        {tr(" · Administrator dəvətləri və yazışmaları görə bilir.")}
      </p>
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
                      "Müəllim dəvəti qəbul etdikdən sonra mesaj yaza bilərsən. Administrator yazışmaları görə bilir.",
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
    [section, setSection] = useState("accounts"),
    [page, setPage] = useState(0),
    [selected, setSelected] = useState<string | number | null>(null),
    op = a.state.me?.role === "operator",
    u = useActions();
  const { data, error } = useData<{
    rows: Row[];
    more: boolean;
    referralPoints: number;
  }>(
    op && section !== "operations"
      ? "admin?section=" + section + "&page=" + page
      : "",
    u.version,
  );
  const row = data?.rows.find((r) => r.id === selected);
  if (!op) return <Gate admin />;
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
      <nav className="admin-tabs" aria-label={tr("Admin bölmələri")}>
        {adminTabs.map(([k, n]) => (
          <button
            key={k}
            aria-pressed={section === k}
            onClick={() => {
              setSection(k);
              setPage(0);
              setSelected(null);
            }}
          >
            {tr(n)}
          </button>
        ))}
      </nav>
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
