import { useState, useRef } from "react";
import {
  ArrowUpRight,
  Copy,
  Crown,
  Link2,
  Ticket,
  Check,
  ArrowRight,
  CalendarDays,
  Printer,
  Target,
} from "lucide-react";
import { money, teacherPath, type TeacherPage } from "../shared/domain";
import { t as tr, when } from "./i18n";
import { useApp } from "./context";
import { Field, Link, Modal } from "./ui";
import { Illustration, subjectArt } from "./illustrations";
import type { Wallet, Product } from "./community";

type Actions = {
  busy: boolean;
  error: string;
  run: (op: string, data: Record<string, unknown>) => Promise<boolean>;
};
const themes: Record<string, string> = {
  ink: "Standart",
  cobalt: "Kobalt studiyası",
  copper: "Mis emalatxanası",
  pine: "Şam meşəsi",
  violet: "Bənövşə",
};
function Preview({
  theme,
  name,
  vip,
  subject = "",
}: {
  theme: string;
  name: string;
  vip: boolean;
  subject?: string;
}) {
  return (
    <div className={"bonus-preview theme-" + theme}>
      <div>
        {vip && (
          <span>
            <Crown aria-hidden /> VIP
          </span>
        )}
        <strong>{name}</strong>
        <small>{tr(themes[theme] || theme)}</small>
      </div>
      <Illustration name={subject ? subjectArt(subject) : "literature"} />
    </div>
  );
}

export function BonusExamples({ people }: { people: TeacherPage[] }) {
  const a = useApp();
  return (
    <section className="bonus-examples">
      {a.url.searchParams.get("numune") === "1" && (
        <Link className="back" to="/bonuslar">
          {tr("Bonuslara qayıt")}
        </Link>
      )}
      <h2>{tr("VIP və tema nümunələri")}</h2>
      <p>
        {tr(
          "Bunlar sınaq profilləridir. Dərsə yazılmaq və mesaj göndərmək mümkün deyil.",
        )}
      </p>
      <div className="example-list">
        {people.map((p) => (
          <Link key={p.id} to={teacherPath(p.id)}>
            <Preview
              name={p.name}
              theme={p.theme || "ink"}
              vip={!!p.vip}
              subject={p.name.split(" · ")[1]}
            />
            <span>
              {tr("Profilə keç")} <ArrowRight />
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

function StudyPlan({ plan, u }: { plan: Wallet["plan"]; u: Actions }) {
  const [completed, setCompleted] = useState(plan?.completed ?? 0);
  const a = useApp();
  const [subject, setSubject] = useState(
    plan?.subject || a.state.students.find((s) => s.subject)?.subject || "",
  );
  const tasks = [
    "Mövzunu oxu və üç əsas fikri yaz.",
    "10 sualı vaxt tutaraq həll et.",
    "Səhvlərini araşdır və səbəblərini qeyd et.",
    "Mövzunu öz sözlərinlə izah et.",
    "Çətinlik çəkdiyin sualları yenidən həll et.",
    "20 suallıq sınaq işlə və nəticəni yaz.",
    "Nəticələri müqayisə et və növbəti mövzunu seç.",
  ];
  return (
    <details className="study-plan">
      <summary>
        <CalendarDays />
        {tr("7 günlük hazırlıq planı")} ·{" "}
        {tasks.filter((_, i) => completed & (1 << i)).length}/7
      </summary>
      <div className="study-body">
        <Field label="Fənn və ya mövzu">
          <input
            value={subject}
            maxLength={60}
            onChange={(e) => setSubject(e.target.value)}
          />
        </Field>
        <h2>{subject || tr("7 günlük hazırlıq planı")}</h2>
        <ol>
          {tasks.map((task, i) => (
            <li key={task}>
              <label>
                <input
                  type="checkbox"
                  checked={Boolean(completed & (1 << i))}
                  onChange={() => setCompleted((c) => c ^ (1 << i))}
                />
                <span>{tr(task)}</span>
              </label>
            </li>
          ))}
        </ol>
        <button
          disabled={
            u.busy ||
            !subject.trim() ||
            (plan?.subject === subject.trim() && completed === plan.completed)
          }
          className="button blue"
          onClick={() => u.run("studyPlan", { subject, completed })}
        >
          {tr("Planı saxla")}
        </button>
        <button className="button" onClick={() => window.print()}>
          <Printer />
          {tr("Çap et və ya PDF saxla")}
        </button>
      </div>
    </details>
  );
}

function TopUp({ item, u }: { item: Product; u: Actions }) {
  const [receipt, setReceipt] = useState("");
  return (
    <article className="bonus-item">
      <h3>{item.title}</h3>
      <p>
        {money(item.price)} · {item.cost} {tr("xal")}
      </p>
      <a href={item.link} target="_blank" rel="noreferrer">
        {tr("Ödəniş səhifəsi ")}
        <ArrowUpRight />
      </a>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (await u.run("topup", { sku: item.id, evidence: receipt }))
            setReceipt("");
        }}
      >
        <Field label="Ödəniş qəbzinin nömrəsi">
          <input
            required
            maxLength={120}
            value={receipt}
            onChange={(e) => setReceipt(e.target.value)}
          />
        </Field>
        <button className="button" disabled={u.busy}>
          {tr("Yoxlamaya göndər")}
        </button>
      </form>
    </article>
  );
}

export function BonusWallet({
  w,
  u,
  hasSamples,
}: {
  w: Wallet;
  u: Actions;
  hasSamples: boolean;
}) {
  const a = useApp(),
    me = a.state.me!,
    teacher = me.role === "teacher";
  const [selected, select] = useState<Product | null>(null);
  const [filter, setFilter] = useState(0),
    [all, showAll] = useState(false);
  const [receipt, setReceipt] = useState<Product | null>(null);
  const [copyFallback, setCopyFallback] = useState("");
  const keys = useRef<Record<number, string>>({});
  const currentTheme = w.style?.theme || "ink",
    until = w.style?.vipUntil || 0,
    active = until > Date.now();
  const owned = (item: Product) =>
    item.kind === "theme" && w.rewards.some((r) => r.sku === item.id);
  const catalog = w.catalog
    .filter((s) => s.kind !== "pack")
    .sort(
      (x, y) =>
        Number(y.kind === "vip") - Number(x.kind === "vip") ||
        Number(y.stock > 0) - Number(x.stock > 0),
    );
  const goal =
    catalog.find((s) => s.id === w.goal && !owned(s)) ||
    catalog.find((s) => !owned(s));
  const remaining = goal ? Math.max(0, goal.cost - w.points) : 0;
  const history = w.ledger.filter((l) => filter === 0 || l.delta * filter > 0);
  const codes = w.rewards.filter((r) => r.code);
  const sample = a.state.teachers.some((p) => p.id === me.id && p.sample);
  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      a.notice("Kopyalandı.");
      setCopyFallback("");
    } catch {
      setCopyFallback(text);
    }
  }
  async function redeem(item: Product) {
    const key = (keys.current[item.id] ||= crypto.randomUUID());
    if (await u.run("redeem", { sku: item.id, cost: item.cost, key })) {
      delete keys.current[item.id];
      select(null);
      setReceipt(item);
    }
  }
  return (
    <div className="bonus">
      <section className="balance-book">
        <div className="balance-face">
          <div>
            <h1>{tr("Bonuslar")}</h1>
            <strong>{w.points}</strong> <span>{tr("bonus xalı")}</span>
            {teacher && active && (
              <p>
                <Crown /> VIP · {when(until)}
              </p>
            )}
            {!teacher && (
              <p>
                <Ticket />
                {tr("İmtahan kodlarım")} · {codes.length}
              </p>
            )}
          </div>
          <Illustration name={teacher ? "award" : "planner"} />
        </div>
        {goal && (
          <div className="goal">
            <span>
              <Target />
              {tr("Hədəfim")}
              {catalog.filter((s) => !owned(s)).length > 1 && (
                <select
                  className="goal-select"
                  aria-label={tr("Hədəf seç")}
                  disabled={u.busy}
                  value=""
                  onChange={(e) =>
                    u.run("goal", { sku: Number(e.target.value) })
                  }
                >
                  <option disabled value="">
                    {tr("Hədəf seç")}
                  </option>
                  {catalog
                    .filter((s) => !owned(s))
                    .map((s) => (
                      <option
                        key={s.id}
                        value={s.id}
                        disabled={goal.id === s.id}
                      >
                        {tr(s.title)}
                      </option>
                    ))}
                </select>
              )}
            </span>
            <h2>{tr(goal.title)}</h2>
            {goal.kind === "exam" && !goal.stock && (
              <small>{tr("Kodlar gözlənilir")}</small>
            )}
            <progress
              aria-label={tr("Hədəfim")}
              max={goal.cost}
              value={Math.max(0, Math.min(w.points, goal.cost))}
            />
            <div>
              <strong>
                {w.points} / {goal.cost} {tr("xal")}
              </strong>
              <span>
                {remaining
                  ? remaining + " " + tr("xal çatmır")
                  : tr("Kifayət qədər xalın var")}
              </span>
            </div>
            {remaining > 0 && w.referralPoints > 0 && !sample && (
              <small>
                {tr("Lazım olan şagird dəvəti")} ·{" "}
                {Math.ceil(remaining / w.referralPoints)}
              </small>
            )}
          </div>
        )}
      </section>
      {!sample && (
        <section className="invite-strip">
          <div>
            <h2>{tr("Dəvət kodun")}</h2>
            <p>
              {tr("Şagird qeydiyyatda kodunu istifadə edəndə ")}
              {w.referralPoints}
              {tr(" xal qazanırsan.")} {tr("Uğurlu dəvətlər")} · {w.invited}
            </p>
          </div>
          <div>
            <button
              className="button"
              aria-label={tr("Dəvət kodunu kopyala")}
              onClick={() => copy(me.code)}
            >
              <code>{me.code}</code>
              <Copy />
            </button>
            <button
              className="button blue"
              onClick={() =>
                copy(location.origin + "/?ref=" + encodeURIComponent(me.code))
              }
            >
              <Link2 />
              {tr("Dəvət linkini kopyala")}
            </button>
          </div>
        </section>
      )}
      {copyFallback && (
        <Field label="Kopyala">
          <input
            readOnly
            value={copyFallback}
            onFocus={(e) => e.target.select()}
          />
        </Field>
      )}
      {!teacher && <StudyPlan plan={w.plan} u={u} />}
      {receipt && (
        <p role="status" className="bonus-success">
          <Check />
          {tr(receipt.title)} · {tr("Alındı")} · −{receipt.cost} {tr("xal")}
        </p>
      )}
      {codes.length > 0 && (
        <section className="earned-codes">
          <h2>{tr("İmtahan kodlarım")}</h2>
          {codes.map((r) => (
            <div key={r.id}>
              <span>
                {tr(r.title)}
                <small>{when(r.at)}</small>
              </span>
              <button className="button" onClick={() => copy(r.code)}>
                <code>{r.code}</code>
                <Copy aria-label={tr("Kopyala")} />
              </button>
            </div>
          ))}
        </section>
      )}
      <div className="bonus-heading">
        <h2>{tr(teacher ? "Profil emalatxanası" : "Sınaq imtahanları")}</h2>
        {teacher && (
          <Link to={teacherPath(me.id)}>
            {tr("Profilə keç")} <ArrowRight />
          </Link>
        )}
      </div>
      {u.error && !selected && (
        <p role="alert" className="error">
          {tr(u.error)}
        </p>
      )}
      {!teacher && !catalog.length && <p>{tr("Kodlar gözlənilir")}</p>}
      <div className="bonus-shop">
        {catalog.map((s) => {
          const exam = s.kind === "exam",
            vip = s.kind === "vip",
            pending = vip && !!a.state.profile?.reviewStatus && a.state.profile.reviewStatus !== "approved",
            soldOut = exam && !s.stock,
            applied = owned(s) && currentTheme === s.variant;
          return (
            <article
              key={s.id}
              className={"bonus-item " + (vip ? "vip-offer" : "")}
            >
              {exam ? (
                <div className="exam-ticket">
                  <Ticket />
                  <span>{tr("Sınaq imtahanı")}</span>
                  <strong>
                    {s.stock} {tr("kod mövcuddur")}
                  </strong>
                </div>
              ) : vip ? (
                <div className="vip-offer-art">
                  <Crown />
                  <span>
                    {s.variant} {tr("gün")}
                  </span>
                </div>
              ) : (
                <Preview name={me.name} theme={s.variant} vip={active} />
              )}
              <div className="offer-name">
                <h3>{tr(s.title)}</h3>
                <b>{owned(s) ? tr("Sənindir") : s.cost + " " + tr("xal")}</b>
              </div>
              {pending && <p>{tr("VIP üçün profil təsdiqi gözlənilir.")}</p>}
              {vip && (
                <p>
                  {tr(
                    "Axtarış filtrlərinə uyğun qrupların VIP nişanı ilə önə çıxır.",
                  )}{" "}
                  {active && tr("Yeni müddət mövcud VIP vaxtına əlavə olunur.")}
                </p>
              )}
              <div className="offer-actions">
                {owned(s) ? (
                  <button
                    className="button wide"
                    disabled={u.busy || applied}
                    onClick={() => u.run("theme", { theme: s.variant })}
                  >
                    {tr(applied ? "Profilində aktivdir" : "Temanı tətbiq et")}
                  </button>
                ) : (
                  <>
                    <button
                      className="button blue"
                      disabled={pending || u.busy || soldOut || w.points < s.cost}
                      onClick={() => {
                        setReceipt(null);
                        select(s);
                      }}
                    >
                      {soldOut
                        ? tr("Kodlar gözlənilir")
                        : w.points < s.cost
                          ? s.cost - w.points + " " + tr("xal çatmır")
                          : tr(
                              exam
                                ? "İmtahan kodunu al"
                                : vip && active
                                  ? "VIP müddətini uzat"
                                  : "Aktivləşdir",
                            )}
                    </button>
                    <button
                      className="button choose-goal"
                      aria-label={tr("Hədəf seç") + " · " + tr(s.title)}
                      title={tr("Hədəf seç")}
                      aria-pressed={goal?.id === s.id}
                      disabled={u.busy || goal?.id === s.id}
                      onClick={() => u.run("goal", { sku: s.id })}
                    >
                      <Target />
                    </button>
                  </>
                )}
              </div>
            </article>
          );
        })}
        {w.catalog
          .filter((s) => s.kind === "pack")
          .map((s) => (
            <TopUp key={s.id} item={s} u={u} />
          ))}
      </div>
      {teacher && currentTheme !== "ink" && (
        <button
          className="textbtn"
          disabled={u.busy}
          onClick={() => u.run("theme", { theme: "ink" })}
        >
          {tr("Standart temaya qayıt")}
        </button>
      )}
      {hasSamples && (
        <Link className="sample-access" to="/bonuslar?numune=1">
          {tr("VIP və tema nümunələri")} <ArrowRight />
        </Link>
      )}
      <section className="bonus-history">
        <div className="bonus-heading">
          <h2>{tr("Xal tarixçəsi")}</h2>
          <div>
            {(
              [
                [0, "Hamısı"],
                [1, "Qazanılan"],
                [-1, "Xərclənən"],
              ] as const
            ).map(([v, label]) => (
              <button
                key={v}
                aria-pressed={filter === v}
                onClick={() => {
                  setFilter(v);
                  showAll(false);
                }}
              >
                {tr(label)}
              </button>
            ))}
          </div>
        </div>
        {history.length ? (
          history.slice(0, all ? history.length : 5).map((l, i) => (
            <div className="ledger-line" key={i}>
              <span>
                {tr(l.reason)}
                <small>{when(l.at)}</small>
              </span>
              <b className={l.delta > 0 ? "plus" : ""}>
                {l.delta > 0 ? "+" : ""}
                {l.delta}
              </b>
            </div>
          ))
        ) : (
          <p>{tr("Bu bölmədə hələ əməliyyat yoxdur.")}</p>
        )}
        {history.length > 5 && (
          <button className="textbtn" onClick={() => showAll(!all)}>
            {tr(all ? "Daha az göstər" : "Hamısını göstər")}
          </button>
        )}
        {w.payments.map((p) => (
          <p key={p.id}>
            {tr("Qəbz № ")}
            {p.id} · {p.points} {tr("xal")} · {money(p.price)} ·{" "}
            {tr(
              p.status === "approved"
                ? "Təsdiqlənib"
                : p.status === "pending"
                  ? "Gözləyir"
                  : "Rədd edilib",
            )}
          </p>
        ))}
      </section>
      {selected && (
        <Modal
          title="Xalları istifadə et"
          className="redeem-dialog"
          close={() => {
            if (!u.busy) select(null);
          }}
        >
          {selected.kind === "theme" && (
            <Preview name={me.name} theme={selected.variant} vip={active} />
          )}
          <h3>{tr(selected.title)}</h3>
          {selected.kind === "vip" && (
            <p>
              {tr("Bitmə vaxtı: ")}
              {when(
                Math.max(Date.now(), until) +
                  Number(selected.variant) * 86400000,
              )}
            </p>
          )}
          <p>
            {tr("Balans")} · {w.points} − {selected.cost} ={" "}
            <strong>
              {w.points - selected.cost} {tr("xal")}
            </strong>
          </p>
          {u.error && (
            <p className="error" role="alert">
              {tr(u.error)}
            </p>
          )}
          <button
            className="button blue wide"
            disabled={u.busy || w.points < selected.cost}
            onClick={() => redeem(selected)}
          >
            {tr("Təsdiqlə")}
          </button>
          <button
            className="button wide"
            disabled={u.busy}
            onClick={() => select(null)}
          >
            {tr("İmtina et")}
          </button>
        </Modal>
      )}
    </div>
  );
}
