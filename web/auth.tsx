import { t as tr } from "./i18n";
import { useState } from "react";
import { BookOpen, GraduationCap, UserRound } from "lucide-react";
import { authErrorMessage, cloud, demos, firebaseAuth, firebaseSignIn, requestRecoveryEmail } from "./cloud";
import { api, demoAccounts } from "../shared/domain";
import { useApp } from "./context";
import { Field, Modal } from "./ui";
export function AuthPanel({
  close,
  stay,
  initial,
  signin,
}: {
  close: () => void;
  stay: boolean;
  initial: "login" | "register" | "demo";
  signin: (path: string, body: Record<string, unknown>) => Promise<boolean>;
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
  const bookingLogin = stay && a.url.pathname.startsWith("/qrup/");
  const personalGroup =
    bookingLogin && Number(a.url.pathname.split("/")[2]) >= 100000;
  return (
    <Modal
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
              setForgot(false);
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
              if (forgot) {
                await requestRecoveryEmail(email);
                setFeedback(
                  "Hesab mövcuddursa, şifrəni yeniləmək üçün e-poçtunu yoxla.",
                );
              } else if (firebaseAuth) {
                const registering = mode === "register";
                if (registering && code) await api("", "check-referral", { code });
                const signedIn = await firebaseSignIn(email.trim(), password,
                  registering ? { name, kind, referral: code } : undefined);
                if (!signedIn) {
                  setFeedback(registering
                    ? "E-poçtdakı keçidi istənilən cihazda aç. Təsdiqdən sonra hesabına daxil ol."
                    : "Əvvəlcə e-poçtunu təsdiqlə. Yeni keçid üçün qeydiyyat formasını eyni e-poçt və şifrə ilə doldur.");
                  return;
                }
                await a.reload();
                close();
                if (!stay) a.go(a.url.pathname === "/admin" ? "/admin" : "/kabinet");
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
                await api("", "state");
                await a.reload();
                close();
                if (!stay)
                  a.go(a.url.pathname === "/admin" ? "/admin" : "/kabinet");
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
          {!forgot && (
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
          )}
          <button className="button blue wide" disabled={a.busy || sending}>
            {forgot
              ? tr("Bərpa məktubunu göndər")
              : mode === "register"
                ? tr("Hesabı yarat")
                : tr("Hesaba daxil ol")}
          </button>
        </form>
      )}
      {mode === "login" && (
        <button
          className="textbtn"
          onClick={() => {
            setFeedback("");
            setForgot(!forgot);
          }}
        >
          {forgot ? tr("Girişə qayıt") : tr("Şifrəni unutdum")}
        </button>
      )}
      {a.state?.me && (
        <button className="textbtn" onClick={a.logout}>
          {tr("Hesabdan çıx")}
        </button>
      )}
    </Modal>
  );
}
