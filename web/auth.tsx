import { t as tr } from "./i18n";
import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  BookOpen,
  GraduationCap,
  KeyRound,
  LogOut,
  UserRound,
} from "lucide-react";
import {
  authErrorMessage,
  cloud,
  demos,
  firebaseAuth,
  firebaseSignIn,
  requestRecoveryEmail,
  resetWithCode,
} from "./cloud";
import { api, demoAccounts, type State } from "../shared/domain";
import { useApp } from "./context";
import { Field, Modal } from "./ui";
import { Illustration } from "./illustrations";
import { TermsText } from "./terms";
import terms from "../shared/terms.json";

function PasswordField({
  fresh,
  value,
  change,
}: {
  fresh: boolean;
  value: string;
  change: (value: string) => void;
}) {
  const [visible, show] = useState(false);
  return (
    <div className="password-entry">
      <Field label="Şifrə">
        <input
          type={visible ? "text" : "password"}
          autoComplete={fresh ? "new-password" : "current-password"}
          minLength={fresh ? 8 : 1}
          required
          maxLength={200}
          value={value}
          onChange={(e) => change(e.target.value)}
        />
      </Field>
      <button
        type="button"
        aria-label={tr(visible ? "Şifrəni gizlət" : "Şifrəni göstər")}
        onClick={() => show(!visible)}
      >
        {visible ? <EyeOff /> : <Eye />}
      </button>
    </div>
  );
}

function ResetByCode({ email }: { email: string }) {
  const [input, setInput] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [status, setStatus] = useState<"ready" | "busy" | "done">("ready");
  if (status === "done")
    return (
      <p role="status">
        {tr("Şifrə dəyişdirildi. Yeni şifrə ilə giriş edə bilərsən.")}
      </p>
    );
  return (
    <details className="reset-code">
      <summary>{tr("Kodu və ya keçidi burada daxil et")}</summary>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (status !== "ready") return;
          setStatus("busy");
          setError("");
          try {
            await resetWithCode(email, input, password);
            setInput("");
            setPassword("");
            setStatus("done");
          } catch (err) {
            setError(authErrorMessage(err));
            setStatus("ready");
          }
        }}
      >
        <Field label="Bərpa kodu və ya keçid">
          <input
            type="text"
            autoComplete="one-time-code"
            autoCapitalize="none"
            spellCheck={false}
            required
            maxLength={4096}
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />
        </Field>
        <PasswordField fresh value={password} change={setPassword} />
        {error && (
          <p className="error" role="alert">
            {tr(error)}
          </p>
        )}
        <button className="button blue wide" disabled={status === "busy"}>
          {tr("Şifrəni yenilə")}
        </button>
      </form>
    </details>
  );
}

export function RecoveryForm({ initialEmail = "" }: { initialEmail?: string }) {
  const { state } = useApp();
  const [email, setEmail] = useState(initialEmail);
  const [status, setStatus] = useState<"ready" | "sending" | "sent">("ready");
  const [error, setError] = useState("");
  if (!cloud && !firebaseAuth)
    return <p>{tr("E-poçtla bərpa xidməti qoşulmayıb.")}</p>;
  if (status === "sent")
    return (
      <>
        <p role="status" className="summary-box">
          {tr(
            firebaseAuth
              ? "Bu e-poçtla hesab varsa, bərpa məktubu göndərildi. Keçidi istənilən cihazda aça bilərsən."
              : "Bu e-poçtla hesab varsa, bərpa məktubu göndərildi. Məktubdakı keçidi bu brauzerdə aç.",
          )}
        </p>
        {firebaseAuth && !state?.me && <ResetByCode email={email} />}
      </>
    );
  return (
    <form
      className="recovery-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (status !== "ready") return;
        setStatus("sending");
        setError("");
        try {
          await requestRecoveryEmail(email);
          setStatus("sent");
        } catch (error) {
          setError(authErrorMessage(error));
          setStatus("ready");
        }
      }}
    >
      <p>{tr("Şifrəni yeniləmək üçün e-poçt ünvanını yaz.")}</p>
      <Field label="E-poçt">
        <input
          type="email"
          autoComplete="email"
          value={email}
          disabled={status === "sending"}
          onChange={(e) => setEmail(e.target.value)}
          required
          maxLength={254}
        />
      </Field>
      {error && (
        <p role="alert" className="error">
          {tr(error)}
        </p>
      )}
      <button className="button blue wide" disabled={status === "sending"}>
        {tr("Bərpa məktubunu göndər")}
      </button>
    </form>
  );
}

export function AuthPanel({
  close,
  stay,
  initial,teacherSignup,
  signin,
  onAuthenticated,
}: {
  close: () => void;
  stay: boolean;
  teacherSignup:boolean;
  initial: "login" | "register" | "demo";
  signin: (path: string, body: Record<string, unknown>) => Promise<boolean>;
  onAuthenticated: (state: State) => void;
}) {
  const a = useApp(),
    [mode, setMode] = useState(initial),
    [accepted, setAccepted] = useState(false),
    [readingTerms, setReadingTerms] = useState(false),
    [kind, setKind] = useState<"student" | "teacher">(teacherSignup?"teacher":"student"),
    [email, setEmail] = useState(""),
    [name, setName] = useState(""),
    [password, setPassword] = useState(""),
    [referral, setReferral] = useState(
      new URL(location.href).searchParams.get("ref") || "",
    ),
    [showReferral, setShowReferral] = useState(Boolean(referral)),
    [feedback, setFeedback] = useState(""),
    [sending, setSending] = useState(false),
    [forgot, setForgot] = useState(false);
  const me = a.state?.me;
  const accountSettings = me && !me.demo;
  const recoveryAvailable = Boolean(cloud || firebaseAuth);
  const reset = () => {
    setFeedback("");
    setPassword("");
    setForgot(true);
  };
  const bookingLogin = stay && a.url.pathname.startsWith("/qrup/");
  const personalGroup =
    bookingLogin && Number(a.url.pathname.split("/")[2]) >= 100000;
  if (forgot)
    return (
      <Modal
        dismissOnBackdrop={false}
        title="Şifrəni yenilə"
        className="auth-dialog"
        close={close}
      >
        <RecoveryForm initialEmail={me?.email || email} />
        <button
          className="button auth-back"
          disabled={a.busy}
          onClick={() => setForgot(false)}
        >
          <ArrowLeft />
          {tr(accountSettings ? "Hesab ayarlarına qayıt" : "Girişə qayıt")}
        </button>
      </Modal>
    );
  if (accountSettings && !bookingLogin)
    return (
      <Modal
        dismissOnBackdrop={false}
        title="Hesab ayarları"
        className="auth-dialog"
        close={close}
      >
        <div className="account-identity">
          <UserRound aria-hidden="true" />
          <div>
            <strong>{me.name}</strong>
            {me.email && <span>{me.email}</span>}
          </div>
        </div>
        <div className="account-actions">
          {recoveryAvailable && (
            <button className="button" disabled={a.busy} onClick={reset}>
              <KeyRound />
              {tr("Şifrəni yenilə")}
            </button>
          )}
          <button
            className="button account-logout"
            disabled={a.busy}
            onClick={a.logout}
          >
            <LogOut />
            {tr("Hesabdan çıx")}
          </button>
        </div>
      </Modal>
    );
  const accountForm = (
    <Modal
      dismissOnBackdrop={false}
      decoration={
        <Illustration name={mode === "register" ? "teacher" : "literature"} />
      }
      className="auth-dialog"
      title={
        mode === "demo"
          ? tr("Demo hesab seçin")
          : mode === "register"
            ? tr("Hesab yaradın")
            : tr("Hesaba daxil olun")
      }
      close={() => {
        if (!sending && !a.busy) close();
      }}
    >
      <div className="auth-tabs">
        {(
          [
            ["login", "Daxil ol"],
            ["register", "Qeydiyyat"],
            ...(demos && !personalGroup ? [["demo", "Demo hesablar"]] : []),
          ] as const
        ).map(([m, n]) => (
          <button
            disabled={sending || a.busy}
            aria-pressed={m === mode}
            onClick={() => {
              if (m === mode) return;
              setMode(m as typeof mode);
              setAccepted(false);
              setFeedback("");
              setPassword("");
            }}
            key={m}
          >
            {tr(n)}
          </button>
        ))}
      </div>
      {mode === "demo" ? (
        <>
          <p>
            {bookingLogin
              ? "Bu nümunə qrupunu sınamaq üçün demo ailə seçin."
              : "Uydurma məlumatlarla ailə, müəllim və operator kabinetlərini sınayın."}
          </p>
          <div className="account-list">
            {demoAccounts
              .filter(([id]) => !bookingLogin || id.startsWith("family"))
              .map(([id, n]) => (
                <button key={id} disabled={a.busy} onClick={() => a.login(id)}>
                  <UserRound />
                  {tr(n)}
                </button>
              ))}
          </div>
        </>
      ) : (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (sending || (mode === "register" && !accepted)) return;
            setFeedback("");
            setSending(true);
            try {
              const code =
                kind === "student" ? referral.trim().toUpperCase() : "";
              const registering = mode === "register";
              const profile = {
                name,
                kind,
                referral: code,
                termsVersion: accepted ? terms.version : undefined,
              };
              if (firebaseAuth) {
                if (registering && code)
                  await api("", "check-referral", { code });
                const state = await firebaseSignIn(
                  email.trim(),
                  password,
                  registering ? profile : undefined,
                );
                onAuthenticated(state);
              } else if (!cloud) {
                await signin(mode, {
                  email,
                  password,
                  ...(registering ? profile : {}),
                });
              } else {
                if (mode === "register" && code)
                  await api("", "check-referral", { code });
                const result =
                  mode === "register"
                    ? await cloud.auth.signUp({
                        email,
                        password,
                        options: {
                          data: profile,
                          emailRedirectTo: location.origin + "/kabinet",
                        },
                      })
                    : await cloud.auth.signInWithPassword({ email, password });
                if (result.error) throw result.error;
                if (!result.data.session) {
                  setFeedback(
                    "Qeydiyyatı tamamlamaq üçün e-poçtdakı keçidi bu brauzerdə aç.",
                  );
                  return;
                }
                try {
                  const state = await api<State>("", "state");
                  if (!state.me)
                    throw Error("Hesaba daxil olmaq mümkün olmadı.");
                  onAuthenticated(state);
                } catch (error) {
                  await cloud.auth.signOut({ scope: "local" });
                  throw error;
                }
              }
            } catch (err) {
              setFeedback(authErrorMessage(err));
            } finally {
              setSending(false);
            }
          }}
        >
          {mode === "register" && (
            <>
              <fieldset className="role-pick">
                <legend>{tr("Hesab növü")}</legend>
                {(
                  [
                    ["student", "Şagird", GraduationCap],
                    ["teacher", "Müəllim", BookOpen],
                  ] as const
                ).map(([k, n, Icon]) => (
                  <label key={k}>
                    <input
                      type="radio"
                      name="kind"
                      value={k}
                      checked={k === kind}
                      onChange={() => setKind(k)}
                    />
                    <span>
                      <Icon />
                      {tr(n)}
                    </span>
                  </label>
                ))}
              </fieldset>
              {kind==="teacher"&&<p className="review-hint">{tr("Hesabın dərhal açılır. Profilin və qrupların admin təsdiqindən sonra görünəcək.")}</p>}
              <Field label={kind === "student" ? "Ad" : "Ad və soyad"}>
                <input
                  autoComplete="name"
                  pattern=".*\S.*"
                  maxLength={80}
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </Field>
            </>
          )}
          <Field label="E-poçt">
            <input
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              maxLength={254}
            />
          </Field>
          <PasswordField
            key={mode}
            fresh={mode === "register"}
            value={password}
            change={setPassword}
          />
          {mode === "login" && recoveryAvailable && (
            <button
              className="auth-forgot"
              type="button"
              disabled={sending}
              onClick={reset}
            >
              {tr("Şifrəni unutdum")}
            </button>
          )}
          {mode === "register" &&
            kind === "student" &&
            (showReferral ? (
              <Field label="Dəvət kodu (istəyə görə)">
                <input
                  value={referral}
                  maxLength={60}
                  onChange={(e) => setReferral(e.target.value)}
                  placeholder="HAZ-…"
                />
              </Field>
            ) : (
              <button
                type="button"
                className="show-referral"
                onClick={() => setShowReferral(true)}
              >
                + {tr("Dəvət kodu (istəyə görə)")}
              </button>
            ))}
          {mode === "register" && (
            <div className="terms-consent">
              <label>
                <input
                  type="checkbox"
                  required
                  checked={accepted}
                  disabled={sending}
                  onChange={(e) => setAccepted(e.target.checked)}
                />
                <span>{tr("İstifadə şərtlərini qəbul edirəm")}</span>
              </label>
              <button type="button" onClick={() => setReadingTerms(true)}>
                {tr("Şərtləri oxu")}
              </button>
            </div>
          )}
          {feedback && (
            <p role="alert" className="error">
              {tr(feedback)}
            </p>
          )}
          <button
            className="button blue wide"
            disabled={a.busy || sending || (mode === "register" && !accepted)}
          >
            {mode === "register" ? tr("Hesabı yarat") : tr("Hesaba daxil ol")}
            <ArrowRight aria-hidden="true" />
          </button>
        </form>
      )}
      {me && (
        <button
          className="button auth-back account-logout"
          disabled={a.busy}
          onClick={a.logout}
        >
          <LogOut />
          {tr("Hesabdan çıx")}
        </button>
      )}
    </Modal>
  );
  return (
    <>
      {accountForm}
      {readingTerms && (
        <Modal
          title="İstifadə şərtləri"
          close={() => setReadingTerms(false)}
          className="terms-dialog"
        >
          <TermsText />
          <button
            className="button blue wide"
            onClick={() => setReadingTerms(false)}
          >
            {tr("Qeydiyyata qayıt")}
          </button>
        </Modal>
      )}
    </>
  );
}
