import { useState, useEffect } from "react";
import { api, activityFile } from "../shared/domain";
import { t as tr, when } from "./i18n";
import { Field, Link } from "./ui";
import { ShieldCheck, Download, RefreshCw, Clock3, Search } from "lucide-react";

type Review = {
  id: string;
  name: string;
  intro: string;
  method: string;
  experience: number;
  workplace: string;
  version: number;
  status: string;
  note: string;
  updated: number;
  flags: string[];
  groupsCount: number;
  ai: null | { risk: string; reason: string; at: number };
};
function useList<T>(path: string) {
  const [version, setVersion] = useState(0),
    [result, show] = useState<{ path: string; data: T } | null>(null),
    [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setError("");
    api<T>("", path)
      .then((data) => {
        if (active) show({ path, data });
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [path, version]);
  return {
    data: result?.path === path ? result.data : null,
    error,
    refresh: () => setVersion((v) => v + 1),
  };
}
function Pages({
  page,
  more,
  move,
}: {
  page: number;
  more: boolean;
  move: (n: number) => void;
}) {
  if (!more && !page) return null;
  return (
    <div className="actions">
      <button
        className="button"
        disabled={page === 0}
        onClick={() => move(page - 1)}
      >
        {tr("Geri")}
      </button>
      <span>{page + 1}</span>
      <button
        className="button"
        disabled={!more}
        onClick={() => move(page + 1)}
      >
        {tr("İrəli")}
      </button>
    </div>
  );
}
export function ReviewQueue({ openLog }: { openLog: (id: string) => void }) {
  const [status, filter] = useState("pending"),
    [page, move] = useState(0),
    [busy, wait] = useState(""),
    [error, issue] = useState("");
  const list = useList<{
    rows: Review[];
    more: boolean;
    enabled: boolean;
    canLink: boolean;
    webOrigin?: string;
    pending: number;
  }>("teacher-checks?status=" + status + "&page=" + page);
  const data = list.data;
  async function connect(action: string, code = "", nonce = "") {
    wait("router");
    issue("");
    try {
      const result = await api<{ url?: string; nonce?: string }>(
        "",
        "router-link",
        { action, code, nonce },
      );
      if (result.url && result.nonce) {
        sessionStorage.setItem("haztap-openrouter", result.nonce);
        location.assign(result.url);
      } else list.refresh();
    } catch (err) {
      issue((err as Error).message);
    } finally {
      wait("");
    }
  }
  useEffect(() => {
    const code = new URLSearchParams(location.search).get("code");
    const nonce = sessionStorage.getItem("haztap-openrouter");
    if (!code || !nonce) return;
    sessionStorage.removeItem("haztap-openrouter");
    history.replaceState({}, "", "/admin");
    void connect("finish", code, nonce);
  }, []);
  async function act(r: Review, decision: string, note = "") {
    if (busy) return;
    wait(r.id);
    issue("");
    try {
      await api("", decision === "ai" ? "teacher-ai" : "teacher-decision", {
        teacher: r.id,
        version: r.version,
        status: decision,
        note,
      });
      list.refresh();
    } catch (e) {
      issue((e as Error).message);
    } finally {
      wait("");
    }
  }
  return (
    <section className="review-panel">
      <div className="section-head">
        <h2>
          {tr("Müəllim müraciətləri")} · {data?.pending ?? "…"}
        </h2>
        <button
          className="iconbtn"
          aria-label={tr("Yenilə")}
          onClick={list.refresh}
        >
          <RefreshCw />
        </button>
      </div>
      <div className="actions">
        {[
          ["pending", "Gözləyir"],
          ["changes", "Düzəliş istənilib"],
          ["approved", "Təsdiqlənib"],
        ].map(([id, label]) => (
          <button
            key={id}
            className={"button" + (id === status ? " blue" : "")}
            onClick={() => {
              move(0);
              filter(id);
              issue("");
            }}
          >
            {tr(label)}
          </button>
        ))}
      </div>
      <p>
        {tr(
          "Yerli yoxlama yalnız diqqət tələb edən əlamətləri göstərir. Son qərarı administrator verir.",
        )}
      </p>
      {data && !data.enabled && (
        <p>{tr("OpenRouter açarı qoşulmayıb. Yerli yoxlama aktivdir.")}</p>
      )}
      {data?.canLink &&
        (location.origin === data.webOrigin ? (
          <button
            className="button"
            disabled={!!busy}
            onClick={() => {
              if (!data.enabled) void connect("start");
              else if (confirm(tr("OpenRouter bağlantısı silinsin?")))
                void connect("remove");
            }}
          >
            {tr(
              data.enabled ? "OpenRouter bağlantısını kəs" : "OpenRouter qoş",
            )}
          </button>
        ) : (
          <a href={data.webOrigin + "/admin"}>{tr("OpenRouter bağlantısı")}</a>
        ))}
      {(error || list.error) && (
        <p role="alert" className="error">
          {tr(error || list.error)}
        </p>
      )}
      {data?.rows.length === 0 && <p>{tr("Bu bölmədə hələ qeyd yoxdur.")}</p>}
      {data?.rows.map((r) => (
        <article key={r.id + "-" + r.version} className="check-row">
          <div>
            <h3>{r.name}</h3>
            <small>
              {when(r.updated)} · {r.experience} {tr("il təcrübə")} ·{" "}
              {r.groupsCount} {tr("qrup")}
            </small>
            {r.workplace && (
              <p>
                <b>{tr("İş yeri")}</b> · {r.workplace}
              </p>
            )}
            <p>{r.intro || tr("Profil tamamlanmayıb")}</p>
            <p>{r.method}</p>
            <Link to={"/muellim/" + r.id}>{tr("Profilə keç")}</Link>{" "}
            <button className="textbtn" onClick={() => openLog(r.id)}>
              {tr("Fəaliyyət tarixçəsi")}
            </button>
          </div>
          <div className="check-result">
            <strong>
              <ShieldCheck />
              {tr("Yerli yoxlama")}
            </strong>
            {r.flags.length ? (
              <ul>
                {r.flags.map((flag) => (
                  <li key={flag}>{tr(flag)}</li>
                ))}
              </ul>
            ) : (
              <p>{tr("Şübhəli əlamət aşkarlanmadı.")}</p>
            )}
            {r.ai ? (
              <div className={"ai-note " + r.ai.risk}>
                <b>
                  {tr("AI risk qiyməti")} ·{" "}
                  {tr(
                    r.ai.risk === "low"
                      ? "Aşağı"
                      : r.ai.risk === "medium"
                        ? "Orta"
                        : "Yüksək",
                  )}
                </b>
                <p>{r.ai.reason}</p>
              </div>
            ) : (
              data.enabled && (
                <button
                  className="button"
                  disabled={!!busy || !r.intro}
                  onClick={() => act(r, "ai")}
                >
                  {tr(busy === r.id ? "Gözləyir" : "AI ilə yoxla")}
                </button>
              )
            )}
            {r.note && <p>{r.note}</p>}
            {status !== "approved" && (
              <button
                className="button blue"
                disabled={!!busy || !r.intro || !r.method}
                onClick={() => act(r, "approved")}
              >
                {tr("Profili təsdiqlə")}
              </button>
            )}
            {status !== "changes" && (
              <details>
                <summary>{tr("Düzəliş istə")}</summary>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    act(
                      r,
                      "changes",
                      String(new FormData(e.currentTarget).get("note")),
                    );
                  }}
                >
                  <Field label="Müəllim üçün qeyd">
                    <textarea name="note" required maxLength={400} />
                  </Field>
                  <button className="button" disabled={!!busy}>
                    {tr("Göndər")}
                  </button>
                </form>
              </details>
            )}
          </div>
        </article>
      ))}
      <Pages page={page} move={move} more={!!data?.more} />
    </section>
  );
}
type Session = {
  started: number;
  last: number;
  ended: number | null;
  page: string;
};
type EventRow = { event: string; at: number; reference: string };
type Actor = {
  id: string;
  name: string;
  role: string;
  sessions: number;
  updated: number;
  email?: string;
};
const labels: Record<string, string> = {
  register: "Qeydiyyat",
  acceptTerms: "Şərtlər qəbul edildi",
  login: "Giriş",
  logout: "Hesabdan çıxış",
  session: "Sessiya başladı",
  leave: "Səhifə bağlandı",
  view: "Səhifəyə keçid",
  profile: "Profil yeniləndi",
  savePortfolio: "Portfel yeniləndi",
  reviewRequested: "Profil yoxlamaya göndərildi",
  saveGroup: "Qrup yadda saxlanıldı",
  redeem: "Bonus alındı",
  book: "Dərsə müraciət",
  invite: "Maraq dəvəti",
  send: "Mesaj göndərildi",
  "profile:approved": "Profil təsdiqləndi",
  "profile:changes": "Düzəliş istənilib",
};
const stamp = (v: number) =>
  new Date(v).toLocaleString("az-AZ", { timeZone: "Asia/Baku", hour12: false });
export function ActivityPanel({
  id,
  choose,
}: {
  id: string;
  choose: (v: string) => void;
}) {
  const [page, move] = useState(0),
    [q, setQ] = useState(""),
    [error, issue] = useState("");
  const list = useList<{
    people?: Actor[];
    user?: Actor;
    events?: EventRow[];
    sessions?: Session[];
    more: boolean;
  }>("timeline?" + new URLSearchParams({ account: id, q, page: String(page) }));
  const data = list.data;
  const open = (next: string) => {
    move(0);
    choose(next);
  };
  async function download() {
    try {
      const url = URL.createObjectURL(await activityFile(id));
      const a = document.createElement("a");
      a.href = url;
      a.download =
        "haztap-" +
        (id ? "account" : "activity") +
        "-" +
        new Date().toISOString().slice(0, 10) +
        ".txt";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (e) {
      issue((e as Error).message);
    }
  }
  return (
    <section className="review-panel">
      <div className="section-head">
        <h2>{data?.user?.name || tr("Sessiyalar")}</h2>
        <button className="button blue" onClick={download}>
          <Download />
          {tr(id ? "Hesabın TXT faylı" : "Hamısını TXT yüklə")}
        </button>
      </div>
      <div className="actions">
        {id ? (
          <button className="button" onClick={() => open("")}>
            {tr("Bütün hesablar")}
          </button>
        ) : (
          <label className="timeline-search">
            <Search />
            <input
              type="search"
              placeholder={tr("Ad və ya e-poçt")}
              aria-label={tr("Ad və ya e-poçt")}
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                move(0);
              }}
            />
          </label>
        )}
        <button className="button" onClick={list.refresh}>
          <RefreshCw />
          {tr("Yenilə")}
        </button>
      </div>
      {(list.error || error) && (
        <p role="alert" className="error">
          {tr(list.error || error)}
        </p>
      )}
      {data?.people?.map((person) => (
        <button
          key={person.id}
          className="log-person"
          onClick={() => open(person.id)}
        >
          <span>
            <strong>{person.name}</strong>
            <small>{person.email}</small>
          </span>
          <span>
            {tr(
              person.role === "teacher"
                ? "Müəllim"
                : person.role === "operator"
                  ? "Administrator"
                  : "Şagird",
            )}
          </span>
          <span>
            {person.sessions} {tr("sessiya")}
            <small>{person.updated ? stamp(person.updated) : "—"}</small>
          </span>
        </button>
      ))}
      {data?.user && (
        <>
          <h3>{tr("Sessiyalar")} · Bakı</h3>
          {!data.sessions?.length && (
            <p>{tr("Bu bölmədə hələ qeyd yoxdur.")}</p>
          )}
          {data.sessions?.map((s, i) => (
            <div key={i} className="activity-line">
              <Clock3 />
              <span>
                {stamp(s.started)}
                <small>
                  {tr(s.ended ? "Bitdi" : "Son aktivlik")} ·{" "}
                  {stamp(s.ended || s.last)}
                </small>
              </span>
              <code>{s.page}</code>
            </div>
          ))}
          <h3>{tr("Fəaliyyət tarixçəsi")}</h3>
          {data.events?.map((e, i) => (
            <div key={i} className="activity-line">
              <time>{stamp(e.at)}</time>
              <span>{tr(labels[e.event] || e.event)}</span>
              <small>{e.reference}</small>
            </div>
          ))}
        </>
      )}
      <Pages page={page} more={!!data?.more} move={move} />
    </section>
  );
}
