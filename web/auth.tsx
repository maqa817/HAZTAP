import { t as tr } from "./i18n";
import { useState } from "react";
import {
  ArrowLeft,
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
} from "./cloud";
import { api, demoAccounts, type State } from "../shared/domain";
import { useApp } from "./context";
import { Field, Modal } from "./ui";

export function RecoveryForm({ initialEmail = "" }: { initialEmail?: string }) {
  const [email, setEmail] = useState(initialEmail);
  const [status, setStatus] = useState<"ready" | "sending" | "sent">("ready");
  const [error, setError] = useState("");
  if (!cloud && !firebaseAuth)
    return <p>{tr("E-poçtla bərpa xidməti qoşulmayıb.")}</p>;
  if (status === "sent")
    return (
      <p role="status" className="summary-box">
        {tr(
          firebaseAuth
            ? "Bu e-poçtla hesab varsa, bərpa məktubu göndərildi. Keçidi istənilən cihazda aça bilərsən."
            : "Bu e-poçtla hesab varsa, bərpa məktubu göndərildi. Məktubdakı keçidi bu brauzerdə aç.",
        )}
      </p>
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
  initial,
  signin,
  onAuthenticated,
}: {
  close: () => void;
  stay: boolean;
  initial: "login" | "register" | "demo";
  signin: (path: string, body: Record<string, unknown>) => Promise<boolean>;
  onAuthenticated: (state: State) => void;
}) {
  const a = useApp(),
    [mode, setMode] = useState(initial),
    [kind, setKind] = useState<"student" | "teacher">("student"),
    [email, setEmail] = useState(""),
    [name, setName] = useState(""),
    [password, setPassword] = useState(""),
    [referral, setReferral] = useState(
      new URL(location.href).searchParams.get("ref") || "",
    ),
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
      <Modal title="Şifrəni yenilə" className="auth-dialog" close={close}>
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
      <Modal title="Hesab ayarları" className="auth-dialog" close={close}>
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
  return (
    <Modal
      className="auth-dialog"
      title={
        mode === "demo"
          ? tr("Demo hesab seçin")
          : mode === "register"
            ? tr("Hesab yaradın")
            : tr("Hesaba daxil olun")
      }
      close={close}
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
            aria-pressed={m === mode}
            onClick={() => {
              setMode(m as typeof mode);
              setFeedback("");
              setPassword("");
            }}
            key={m}
          >
            {tr(n)}
          </button>
        ))}
      </div>
      <div
        className={
          "account-note " +
          (mode === "register" && kind === "teacher" ? "account-teacher" : "")
        }
      >
        <p>
          {mode === "register"
            ? kind === "teacher"
              ? tr(
                  "Profilində tədris üsulunu paylaş, qrup aç və ilk şagirdlərin sorğularını qəbul et.",
                )
              : tr(
                  "Dərs vaxtını seç, sınağa yazıl və müəllimin cavabını kabinetində gör.",
                )
            : mode === "demo"
              ? tr(
                  "HAZTAP-ı ailənin, müəllimin və ya operatorun gözü ilə kəşf et.",
                )
              : tr("Dərs cədvəlin və sorğuların öz kabinetindədir.")}
        </p>
      </div>
      {feedback && (
        <p role="status" className="summary-box">
          {tr(feedback)}
        </p>
      )}
      {mode !== "demo" && (
        <p className="auth-privacy">
          {tr(
            "Kabinetdə etdiyin əməliyyatlar qeyd olunur. Administrator maraq dəvətlərini və platformadakı yazışmaları görə bilir.",
          )}
        </p>
      )}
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
            if (sending) return;
            setFeedback("");
            setSending(true);
            try {
              const code =
                kind === "student" ? referral.trim().toUpperCase() : "";
              if (firebaseAuth) {
                const registering = mode === "register";
                if (registering && code)
                  await api("", "check-referral", { code });
                const state = await firebaseSignIn(
                  email.trim(),
                  password,
                  registering ? { name, kind, referral: code } : undefined,
                );
                if (!state) {
                  setFeedback(
                    registering
                      ? "E-poçtdakı keçidi istənilən cihazda aç. Təsdiqdən sonra hesabına daxil ol."
                      : "Əvvəlcə e-poçtunu təsdiqlə. Yeni keçid üçün qeydiyyat formasını eyni e-poçt və şifrə ilə doldur.",
                  );
                  return;
                }
                onAuthenticated(state);
              } else if (!cloud) {
                await signin(mode, {
                  email,
                  password,
                  name,
                  kind,
                  referral: code,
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
                          data: { name, kind, referral: code },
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
              <Field
                label={kind === "student" ? "Ad və ya ləqəb" : "Ad və soyad"}
              >
                <input
                  autoComplete="name"
                  maxLength={80}
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </Field>
              {kind === "student" && (
                <Field label="Dəvət kodu (istəyə görə)">
                  <input
                    value={referral}
                    maxLength={60}
                    onChange={(e) => setReferral(e.target.value)}
                    placeholder="HAZ-…"
                  />
                </Field>
              )}
            </>
          )}
          <Field label="E-poçt">
            <input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              maxLength={254}
            />
          </Field>
          <Field
            label={mode === "register" ? "Şifrə (ən az 10 simvol)" : "Şifrə"}
          >
            <input
              type="password"
              autoComplete={
                mode === "register" ? "new-password" : "current-password"
              }
              minLength={mode === "register" ? 10 : 1}
              required
              maxLength={200}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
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
          <button className="button blue wide" disabled={a.busy || sending}>
            {mode === "register" ? tr("Hesabı yarat") : tr("Hesaba daxil ol")}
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
}
