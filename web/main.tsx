import {
  t as tr,
  changeLanguage,
  siteLanguage,
  type SiteLanguage,
} from "./i18n";
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  CalendarDays,
  ChevronDown,
  CircleUserRound,
  GitCompareArrows,
  Menu,
  NotebookTabs,
  GraduationCap,
  X,
} from "lucide-react";
import "@fontsource-variable/bricolage-grotesque/index.css";

import "@fontsource-variable/dm-sans/index.css";
import "@fontsource-variable/source-serif-4/index.css";

import { cloud, demos, firebaseAuth, initCloud } from "./cloud";
import { BonusPage, Inbox, AdminPage, PasswordPage } from "./community";
import { Gift, Mail, ShieldCheck } from "lucide-react";
import { api, type State, type Group } from "../shared/domain";
import { Context } from "./context";
import { Receipt } from "./receipt";
import { Teacher, TeacherDirectory } from "./teacher";
import { AuthPanel } from "./auth";
import { Discovery } from "./search";
import { Compare, Detail } from "./group";
import { Desk } from "./desk";
import { Empty, Link, Mark } from "./ui";
import "./styles.css";
import "./journal.css";
import "./studio.css";
import "./mobile.css";
import "./city.css";
import "./edition.css";
function App() {
  const [language, setLanguage] = useState(siteLanguage);
  const [lastRequest, setLastRequest] = useState<{
    gid: number;
    student: number;
    actor?: string;
  } | null>(null);
  const [initialAuth, setInitialAuth] = useState<"login" | "register" | "demo">(
    "login",
  );
  const [url, setUrl] = useState(() => new URL(location.href)),
    [state, setState] = useState<State | null>(null),
    [err, setErr] = useState(""),
    [toast, setToast] = useState(""),
    [busy, setBusy] = useState(false),
    [accountDialog, setAccount] = useState(false),
    [stay, setStay] = useState(false),
    [menu, setMenu] = useState(false);
  const [backSearch, setBackSearch] = useState(
    location.pathname === "/"
      ? location.pathname + location.search
      : sessionStorage.getItem("haztap-search") || "/",
  );
  useEffect(() => {
    if (!menu) return;
    const dismiss = (event: PointerEvent) => {
      if (
        event.target instanceof Element &&
        !event.target.closest(".nav, .menu")
      )
        setMenu(false);
    };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [menu]);
  const rememberSearch = (s: string) => {
    sessionStorage.setItem("haztap-search", s);
    setBackSearch(s);
  };
  const [savedIds, setSelected] = useState<number[]>(() => {
    try {
      const saved: unknown = JSON.parse(
        localStorage.getItem("haztap-compare") || "[]",
      );
      return Array.isArray(saved)
        ? [...new Set(saved.filter(Number.isSafeInteger))].slice(0, 3)
        : [];
    } catch {
      return [];
    }
  });
  const selected = savedIds.filter((id) =>
    state?.groups.some((g) => g.id === id && g.status === "active"),
  );
  const sequence = useRef(0),
    locked = useRef(false);
  const reload = async () => {
    const n = ++sequence.current;
    try {
      const d = await api<State>("", "state");
      if (n === sequence.current) {
        setState(d);
        setErr("");
      }
    } catch (e) {
      if (n === sequence.current) setErr((e as Error).message);
    }
  };
  useEffect(() => {
    reload();
    const pop = () => {
        setUrl(new URL(location.href));
        if (location.pathname === "/")
          rememberSearch(location.pathname + location.search);
        setMenu(false);
        setAccount(false);
      },
      focus = () => {
        if (!document.hidden) reload();
      };
    window.addEventListener("popstate", pop);
    window.addEventListener("focus", focus);
    const timer = setInterval(focus, 20000);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", focus);
      window.removeEventListener("popstate", pop);
    };
  }, []);
  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => setToast(""), 6000);
      return () => clearTimeout(t);
    }
  }, [toast]);
  const go = (path: string, replace = false) => {
    const next = new URL(path, location.origin);
    if (next.pathname === "/") rememberSearch(next.pathname + next.search);
    if (replace) history.replaceState({}, "", path);
    else history.pushState({}, "", path);
    setUrl(next);
    setMenu(false);
    if (next.pathname !== url.pathname) {
      const returningToResults =
        next.pathname === "/" && next.searchParams.has("filter");
      requestAnimationFrame(() => {
        const section = document.getElementById(
          returningToResults ? "axtaris" : "main",
        );
        section?.focus({ preventScroll: true });
        if (returningToResults) section?.scrollIntoView({ block: "start" });
        else window.scrollTo(0, 0);
      });
    }
  };
  const perform = async (path: string, p: Record<string, unknown>) => {
    if (locked.current) return false;
    locked.current = true;
    setBusy(true);
    setErr("");
    try {
      await api("", path, p);
      await reload();
      return true;
    } catch (e) {
      setErr((e as Error).message);
      return false;
    } finally {
      locked.current = false;
      setBusy(false);
    }
  };
  const act = async (op: string, p: Record<string, unknown>) => {
    const ok = await perform("action", { op, ...p });
    if (ok && op === "book")
      setLastRequest({
        gid: Number(p.gid),
        student: Number(p.student),
        actor: state?.me?.id,
      });
    else if (ok) setToast("Dəyişiklik yadda saxlanıldı.");
    return ok;
  };
  const login = async (id: string) => {
    const ok = await perform("demo", { account: id });
    if (ok) {
      setAccount(false);
      if (!stay) go("/kabinet");
      setToast("Demo hesaba daxil oldunuz.");
    }
    return ok;
  };
  const logout = async () => {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setErr("");
    try {
      if (firebaseAuth) await firebaseAuth.signOut();
      else if (cloud) {
        const { error } = await cloud.auth.signOut();
        if (error) throw error;
      } else await api("", "logout", {});
      setLastRequest(null);
      setToast("");
      setState(null);
      setAccount(false);
      go("/");
      await reload();
    } catch (error) {
      setErr((error as Error).message);
    } finally {
      locked.current = false;
      setBusy(false);
    }
  };
  const toggle = (g: Group) => {
    if (!selected.includes(g.id) && selected.length >= 3) {
      setToast("Ən çox üç qrup seçə bilərsiniz.");
      return;
    }
    const ids = selected.includes(g.id)
      ? selected.filter((id) => id !== g.id)
      : [...selected, g.id];
    setSelected(ids);
    localStorage.setItem("haztap-compare", JSON.stringify(ids));
  };
  const account = (keep = false) => {
    setInitialAuth(
      demos &&
        (keep ? Number(url.pathname.split("/")[2]) < 100000 : state?.me?.demo)
        ? "demo"
        : "login",
    );
    setStay(keep);
    setAccount(true);
    setMenu(false);
  };
  const nav = [
    ["/", "Dərs cədvəli", CalendarDays],
    ["/muellimler", "Müəllimlər", GraduationCap],
    ["/muqayise", "Müqayisə", GitCompareArrows],
    [
      "/kabinet",
      state?.me?.role === "teacher" || state?.me?.role === "operator"
        ? "Kabinet"
        : "Rezervasiyalarım",
      NotebookTabs,
    ],
    ...(state?.me?.role === "operator"
      ? [["/admin", "Admin", ShieldCheck] as const]
      : [["/bonuslar", "Bonuslar", Gift] as const]),
    ...(state?.me && state.me.role !== "operator"
      ? [["/mesajlar", "Mesajlar", Mail] as const]
      : []),
  ] as const;
  const activePath = url.pathname.startsWith("/muellim/")
    ? "/muellimler"
    : url.pathname.startsWith("/qrup/")
      ? "/"
      : url.pathname;
  const receipt =
    lastRequest?.actor === state?.me?.id &&
    state?.bookings.find(
      (b) =>
        b.status === "pending" &&
        b.student === lastRequest?.student &&
        b.gid === lastRequest?.gid,
    );
  const gid = Number(url.pathname.split("/")[2]),
    group = state?.groups.find((g) => g.id === gid);
  const title = url.pathname.startsWith("/muellim/")
    ? state?.teachers.find((p) => p.id === url.pathname.split("/")[2])?.name
    : url.pathname.startsWith("/qrup/")
      ? group?.title
      : tr(nav.find(([path]) => path === url.pathname)?.[1] ?? "Dərs cədvəli");
  useEffect(() => {
    document.title = title ? title + " · HAZTAP" : "HAZTAP";
  }, [title]);
  return (
    <Context.Provider
      value={{
        state: state!,
        go,
        act,
        login,
        logout,
        busy,
        error: err,
        notice: setToast,
        reload,
        selected,
        toggle,
        account,
        url,
        backSearch,
      }}
    >
      <a className="skip" href="#main">
        {tr("Əsas məzmuna keç")}
      </a>
      <header
        onKeyDown={(e) => {
          if (e.key !== "Escape" || !menu) return;
          setMenu(false);
          e.currentTarget.querySelector<HTMLButtonElement>(".menu")?.focus();
        }}
      >
        <div className="top shell">
          <Link to="/" className="brand" aria-label="HAZTAP">
            <Mark />
            <span>HAZTAP</span>
          </Link>
          <nav
            id="site-nav"
            className={"nav " + (menu ? "expanded" : "")}
            aria-label={tr("Əsas menyu")}
          >
            {nav.map(([to, label, Icon]) => (
              <Link
                key={to}
                to={to}
                className={activePath === to ? "current" : ""}
                aria-current={activePath === to ? "page" : undefined}
              >
                <Icon />
                {tr(label)}
                {to === "/muqayise" && selected.length > 0 && (
                  <b>{selected.length}</b>
                )}
              </Link>
            ))}
          </nav>
          <div className="user-buttons">
            <select
              className="site-language"
              aria-label={tr("Saytın dili")}
              value={language}
              onChange={(e) => {
                const next = e.target.value as SiteLanguage;
                changeLanguage(next);
                setLanguage(next);
              }}
            >
              <option value="az" lang="az">
                AZ
              </option>
              <option value="ru" lang="ru">
                RU
              </option>
              <option value="en" lang="en">
                EN
              </option>
            </select>
            <button
              className={state?.me ? "account signed-in" : "account"}
              aria-label={state?.me?.name || tr("Daxil ol")}
              onClick={() => account()}
            >
              <CircleUserRound />
              <span>{state?.me?.name || tr("Daxil ol")}</span>
              <ChevronDown />
            </button>
            {!state?.me && (
              <button
                className="signup"
                onClick={() => {
                  setStay(false);
                  setInitialAuth("register");
                  setAccount(true);
                }}
              >
                {tr("Qeydiyyat")}
              </button>
            )}
            <button
              className="menu iconbtn"
              aria-label={tr("Menyu")}
              aria-controls="site-nav"
              aria-expanded={menu}
              onClick={(e) => {
                setMenu(!menu);
                if (!menu && e.detail === 0) {
                  requestAnimationFrame(() =>
                    document
                      .querySelector<HTMLAnchorElement>("#site-nav a")
                      ?.focus(),
                  );
                }
              }}
            >
              {menu ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </header>
      <main className="shell" id="main" tabIndex={-1}>
        {err && (
          <div className="error" role="alert">
            {tr(err)} <button onClick={reload}>{tr("Yenidən yoxla")}</button>
          </div>
        )}
        {url.pathname === "/sifre-yenile" ? (
          <PasswordPage />
        ) : !state ? (
          !err && <p role="status">{tr("Dərs cədvəli yüklənir…")}</p>
        ) : url.pathname === "/" ? (
          <Discovery />
        ) : url.pathname === "/muellimler" ? (
          <TeacherDirectory />
        ) : url.pathname === "/bonuslar" ? (
          <BonusPage key={state.me?.id} />
        ) : url.pathname === "/mesajlar" ? (
          <Inbox key={state.me?.id} />
        ) : url.pathname === "/admin" ? (
          <AdminPage key={state.me?.id} />
        ) : url.pathname === "/muqayise" ? (
          <Compare />
        ) : url.pathname === "/kabinet" ? (
          <>
            {receipt && (
              <Receipt booking={receipt} close={() => setLastRequest(null)} />
            )}
            <Desk key={state.me?.id || "visitor"} />
          </>
        ) : url.pathname.startsWith("/muellim/") ? (
          state.teachers.some((p) => p.id === url.pathname.split("/")[2]) ? (
            <Teacher
              key={url.pathname}
              p={state.teachers.find(
                (p) => p.id === url.pathname.split("/")[2],
              )!}
            />
          ) : (
            <Empty title={tr("Müəllim tapılmadı")}>
              <Link to="/">{tr("Dərs cədvəlinə qayıt")}</Link>
            </Empty>
          )
        ) : url.pathname.startsWith("/qrup/") && group ? (
          <Detail key={gid} g={group} />
        ) : (
          <Empty title={tr("Qrup tapılmadı")}>
            <p>{tr("Elan bağlanıb və ya keçid dəyişib.")}</p>
            <Link to="/" className="button blue">
              {tr("Cədvələ qayıt")}
            </Link>
          </Empty>
        )}
      </main>
      <nav className="phone-tabs" aria-label={tr("Tez seçim")}>
        {nav.slice(0, 4).map(([to, label, Icon], index) => (
          <Link
            key={to}
            to={to === "/" && url.pathname !== "/" ? backSearch : to}
            aria-current={activePath === to ? "page" : undefined}
          >
            <Icon aria-hidden="true" />
            <span>
              {index === 1 && language === "ru"
                ? "Учителя"
                : tr(index === 0 ? "Qruplar" : index === 3 ? "Kabinet" : label)}
            </span>
            {to === "/muqayise" && selected.length > 0 && (
              <b>{selected.length}</b>
            )}
          </Link>
        ))}
      </nav>
      <footer className="shell">
        <span className="brand">
          <Mark />
          HAZTAP
        </span>
        <small>
          {demos
            ? tr("Demo qruplarında uydurma profillər göstərilir.")
            : tr("HAZTAP · Bakı")}
        </small>
      </footer>
      {toast && (
        <div role="status" className="toast">
          {tr(toast)}
          <button
            aria-label={tr("Bildirişi bağla")}
            onClick={() => setToast("")}
          >
            <X />
          </button>
        </div>
      )}
      {accountDialog && (
        <AuthPanel
          close={() => setAccount(false)}
          stay={stay}
          initial={initialAuth}
          onAuthenticated={(next) => {
            sequence.current++;
            setState(next);
            setErr("");
            setAccount(false);
            if (!stay && url.pathname !== "/admin") go("/kabinet");
          }}
          signin={async (path, p) => {
            const ok = await perform(path, p);
            if (ok) {
              setAccount(false);
              if (url.pathname !== "/admin" && !stay) go("/kabinet");
              setToast(
                path === "register"
                  ? "Hesab yaradıldı."
                  : "Hesaba daxil oldunuz.",
              );
            }
            return ok;
          }}
        />
      )}
    </Context.Provider>
  );
}
const root = createRoot(document.getElementById("root")!);
initCloud()
  .then(() => root.render(<App />))
  .catch(() =>
    root.render(
      <main>
        <p>HAZTAP-a qoşulmaq mümkün olmadı.</p>
        <button onClick={() => location.reload()}>{tr("Yenidən yoxla")}</button>
      </main>,
    ),
  );
