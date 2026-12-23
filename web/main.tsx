import {MapPinned} from "lucide-react";
import {useSession} from "./session";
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
  Menu,
  Sun, Moon,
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
import { api, type State } from "../shared/domain";
import { Context } from "./context";
import { Receipt } from "./receipt";
import { Teacher } from "./teacher";
import { AuthPanel } from "./auth";
import { TermsPage } from "./terms";
import { Discovery } from "./search";
import { Detail } from "./group";
import { Desk } from "./desk";
import { Empty, Link, Mark } from "./ui";
import "./styles.css";
import "./journal.css";
import "./studio.css";
import "./mobile.css";
import "./city.css";
import "./edition.css";
import "./auth.css";
import "./bonus.css";
import "./access.css";
import "./night.css";
import "./profile-studio.css";
import "./class-journal.css";
import "./teacher-search.css";
import "./production.css";
const appView=document.documentElement.classList.contains("app-view");
function App() {
  const [dark,setDark]=useState(()=>document.documentElement.dataset.mode==="dark");
  const [language, setLanguage] = useState(siteLanguage);
  const [lastRequest, setLastRequest] = useState<{
    gid: number;
    student: number;
    actor?: string;
  } | null>(null);
  const [teacherSignup,startTeacher]=useState(false);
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
  const session=useSession(state?.me?.id,url.pathname);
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
  const sequence = useRef(0),
    locked = useRef(false);
  const [invite, setInvite] = useState(() => {
    const code = url.searchParams.get("ref")?.trim().toUpperCase() || "";
    return /^HAZ-[A-Z0-9-]{1,56}$/.test(code) ? code : "";
  });
  const checkedInvite = useRef(false);
  useEffect(() => {
    if (!state || !invite) return;
    if (state.me) {
      setInvite("");
      return;
    }
    if (!checkedInvite.current) {
      checkedInvite.current = true;
      setInitialAuth("register");
      setAccount(true);
    }
  }, [state, invite]);
  const [unfinished, setUnfinished] = useState(false);
  const reload = async () => {
    const n = ++sequence.current;
    try {
      let incomplete = false;
      const d = await api<State>("", "state").catch((error) => {
        if (error.status !== 400 || error.message !== "Şagird və ya müəllim hesabı seçin.")
          throw error;
        // Registration can be interrupted between Firebase and profile creation.
        // Never sign out here: a registration may still be in flight.
        incomplete = true;
        return api<State>("", "state", undefined, null);
      });
      if (n === sequence.current) {
        setUnfinished(incomplete);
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
      await Promise.race([session.logout(),new Promise(resolve=>setTimeout(resolve,1500))]);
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
  const account = (keep = false,teacher=false) => {
    startTeacher(teacher);
    setInitialAuth(teacher?"register":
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
    ["/", "Müəllimlər", GraduationCap],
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
  const activePath = url.pathname.startsWith("/muellim/") || url.pathname === "/muellimler"
    ? "/"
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
  const title = url.pathname === "/istifade-sertleri" ? tr("İstifadə şərtləri") : url.pathname.startsWith("/muellim/")
    ? state?.teachers.find((p) => p.id === url.pathname.split("/")[2])?.name
    : url.pathname.startsWith("/qrup/")
      ? group?.person.name
      : tr(nav.find(([path]) => path === url.pathname)?.[1] ?? "Müəllimlər");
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
        account,
        url,
        backSearch,
      }}
    >
      <a className="skip" href="#main">
        {tr("Əsas məzmuna keç")}
      </a>
      <div className="teacher-promo"><Gift aria-hidden="true"/><span>{tr("Müəllimlər üçün ilk 3 ay ödənişsizdir!")}</span>{!state?.me&&state&&<button onClick={()=>account(false,true)}>{tr("Müəllim kimi qeydiyyat")}</button>}</div>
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
              </Link>
            ))}
          </nav>
          <div className="user-buttons">
            <button className="mode-toggle" aria-label={tr(dark?"Açıq rejim":"Tünd rejim")} aria-pressed={dark} onClick={()=>{const next=dark?"light":"dark";document.documentElement.dataset.mode=next;localStorage.setItem("haztap-mode",next);setDark(!dark)}}>{dark?<Sun/>:<Moon/>}</button>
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
                  startTeacher(false);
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
        {unfinished && !state?.me && (
          <div className="summary-box">
            {tr("Profil tapılmadı. Qeydiyyatı əvvəlki e-poçt və şifrənlə tamamla.")}{" "}
            <button className="button blue" onClick={() => {
              startTeacher(false);
              setInitialAuth("register");
              setStay(true);
              setAccount(true);
            }}>{tr("Qeydiyyatı tamamla")}</button>{" "}
            <button className="button" disabled={busy} onClick={logout}>
              {tr("Qonaq kimi davam et")}
            </button>
          </div>
        )}
        {err && (
          <div className="error" role="alert">
            {tr(err)} <button onClick={reload}>{tr("Yenidən yoxla")}</button>
          </div>
        )}
        {url.pathname === "/istifade-sertleri" ? (
          <TermsPage />
        ) : url.pathname === "/sifre-yenile" ? (
          <PasswordPage />
        ) : !state ? (
          !err && <p role="status">{tr("Müəllimlər yüklənir…")}</p>
        ) : url.pathname === "/" || url.pathname === "/muellimler" ? (
          <Discovery />
        ) : url.pathname === "/bonuslar" ? (
          <BonusPage key={state.me?.id} />
        ) : url.pathname === "/mesajlar" ? (
          <Inbox key={state.me?.id} />
        ) : url.pathname === "/admin" ? (
          <AdminPage key={state.me?.id} />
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
              <Link to="/">{tr("Müəllimlərə qayıt")}</Link>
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
        {(appView?[nav[0],["/muellimler","Xəritə",MapPinned] as const,...nav.slice(1,3)]:nav.slice(0,3)).map(([to, label, Icon]) => (
          <Link
            key={to}
            to={to === "/" && url.pathname !== "/" ? backSearch : to}
            aria-current={(url.pathname==="/muellimler"?to==="/muellimler":activePath===to)?"page":undefined}
          >
            <Icon aria-hidden="true" />
            <span>
              {to === "/" && language === "ru"
                ? "Учителя"
                : tr(
                    to === "/"
                      ? "Müəllimlər"
                      : to === "/kabinet"
                        ? "Kabinet"
                        : label,
                  )}
            </span>
          </Link>
        ))}
      </nav>
      <footer className="shell">
        <span className="brand">
          <Mark />
          HAZTAP
        </span>
        <Link to="/istifade-sertleri">{tr("İstifadə şərtləri")}</Link>
        {demos && <small>{tr("Demo qruplarında uydurma profillər göstərilir.")}</small>}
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
          invite={invite}
          close={() => setAccount(false)}
          stay={stay}
          initial={initialAuth} teacherSignup={teacherSignup}
          onAuthenticated={(next) => {
            sequence.current++;
            setUnfinished(false);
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
  .then(() => root.render(location.pathname==="/admin-setup" ? <Setup/> : <App/>))
  .catch(() =>
    root.render(
      <main>
        <p>HAZTAP-a qoşulmaq mümkün olmadı.</p>
        <button onClick={() => location.reload()}>{tr("Yenidən yoxla")}</button>
      </main>,
    ),
  );

import {Setup} from "./Setup"
