import type { SupabaseClient } from "@supabase/supabase-js";
import type { Auth } from "@firebase/auth";
import { api, setWebTokenProvider, type State } from "../shared/domain";
export let cloud: SupabaseClient | null = null;
export let firebaseAuth: Auth | null = null;
export let demos = false;
const emailLimitMessage =
  "E-poçt göndəriş limiti dolub. Gələnlər və Spam qovluqlarında son HAZTAP məktubunu yoxla. İşlək keçid yoxdursa, təxminən bir saat sonra yenidən cəhd et.";
let lastRecovery: { email: string; until: number; message: string } | undefined;

export function authErrorMessage(error: unknown, fallback?: string) {
  const details = error as { code?: string; status?: number; message?: string } | null;
  switch (details?.code) {
    case "auth/network-request-failed":
      return "Bağlantı alınmadı. İnterneti yoxlayıb yenidən cəhd et.";
    case "auth/invalid-email":
      return "E-poçt ünvanını yoxla.";
    case "auth/invalid-credential":
    case "auth/user-not-found":
    case "auth/wrong-password":
      return "E-poçt və ya şifrə yanlışdır.";
    case "auth/email-already-in-use":
      return "Bu e-poçtla hesab artıq mövcuddur. Hesabına daxil ol.";
    case "auth/too-many-requests":
    case "auth/quota-exceeded":
      return "Qısa müddətdə çox sorğu göndərilib. Bir qədər gözlə və yenidən cəhd et.";
  }
  if (details?.code === "over_email_send_rate_limit" || /email rate limit exceeded/i.test(details?.message ?? ""))
    return emailLimitMessage;
  if (details?.status === 429)
    return "Qısa müddətdə çox sorğu göndərilib. Bir qədər gözlə və yenidən cəhd et.";
  return fallback ?? details?.message ?? "Sorğunu tamamlamaq mümkün olmadı.";
}

export async function requestRecoveryEmail(address: string) {
  if (!cloud && !firebaseAuth) throw Error("E-poçt bərpası üçün poçt xidməti qoşulmalıdır.");
  const email = address.trim().toLowerCase();
  if (lastRecovery?.email === email && lastRecovery.until > Date.now())
    throw Error(lastRecovery.message);
  if (firebaseAuth) {
    const { sendPasswordResetEmail } = await import("@firebase/auth");
    try {
      await sendPasswordResetEmail(firebaseAuth, email);
    } catch (error) {
      if ((error as { code?: string }).code !== "auth/user-not-found") throw error;
    }
    lastRecovery = { email, until: Date.now() + 60_000, message: "Sorğu artıq göndərilib. E-poçtunda son HAZTAP məktubunu yoxla." };
    return;
  }
  const { error } = await cloud!.auth.resetPasswordForEmail(email, {
    redirectTo: location.origin + "/sifre-yenile",
  });
  if (!error || error.status === 429) {
    lastRecovery = {
      email,
      until: Date.now() + 60_000,
      message: error ? authErrorMessage(error) : "Sorğu artıq göndərilib. E-poçtunda son HAZTAP məktubunu yoxla.",
    };
  }
  if (error) throw error;
}

export async function resetWithCode(email: string, input: string, password: string) {
  const auth = firebaseAuth!;
  const { verifyPasswordResetCode, confirmPasswordReset } = await import("@firebase/auth");
  const invalid = "Bərpa kodu yanlışdır və ya vaxtı bitib. E-poçtu və son məktubdakı keçidi yoxla.";
  let code = input.trim();
  if (URL.canParse(code)) {
    const link = new URL(code);
    if (link.protocol !== "https:" || link.searchParams.get("mode") !== "resetPassword")
      throw Error(invalid);
    code = link.searchParams.get("oobCode") || "";
  }
  if (!code) throw Error(invalid);
  try {
    const target = await verifyPasswordResetCode(auth, code);
    if (target.toLowerCase() !== email.trim().toLowerCase()) throw Error(invalid);
    await confirmPasswordReset(auth, code, password);
  } catch (error) {
    const reason = (error as { code?: string }).code;
    if (reason === "auth/network-request-failed" || reason === "auth/too-many-requests") throw error;
    if (reason === "auth/weak-password" || reason === "auth/password-does-not-meet-requirements")
      throw Error("Daha güclü şifrə seç.");
    throw Error(invalid);
  }
}

export async function firebaseSignIn(
  email: string,
  password: string,
  profile?: {
    name: string;
    kind: "student" | "teacher";
    referral: string;
    termsVersion?: string;
  },
) {
  const auth = firebaseAuth!;
  const {
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    signOut,
  } = await import("@firebase/auth");
  if (profile) {
    if (!profile.name.trim()) throw Error("Adını yaz.");
    try {
      await createUserWithEmailAndPassword(auth, email, password);
    } catch (error) {
      if ((error as { code?: string }).code !== "auth/email-already-in-use")
        throw error;
      await signInWithEmailAndPassword(auth, email, password);
    }
  } else {
    await signInWithEmailAndPassword(auth, email, password);
  }
  try {
    if (profile) await api("", "firebase-profile", profile);
    const state = await api<State>("", "state");
    if (!state.me) throw Error("Hesaba daxil olmaq mümkün olmadı.");
    return state;
  } catch (error) {
    await signOut(auth);
    throw error;
  }
}

export async function initCloud() {
  const cfg = await api<{
    cloud: { provider: "firebase"; projectId: string; apiKey: string; authDomain: string }
      | { provider?: never; url: string; key: string } | null;
    demo: boolean;
  }>("", "config");
  demos = cfg.demo;
  if (!cfg.cloud) return;
  if (cfg.cloud.provider === "firebase") {
    const [{ initializeApp }, { initializeAuth, indexedDBLocalPersistence, browserLocalPersistence }] = await Promise.all([
      import("@firebase/app"), import("@firebase/auth"),
    ]);
    const { projectId, apiKey, authDomain } = cfg.cloud;
    const auth = initializeAuth(initializeApp({ projectId, apiKey, authDomain }), {
      persistence: [indexedDBLocalPersistence, browserLocalPersistence],
    });
    await auth.authStateReady();
    firebaseAuth = auth;
    setWebTokenProvider(async () => auth.currentUser?.getIdToken());
    return;
  }
  const { createClient } = await import("@supabase/supabase-js");
  const fragment = new URLSearchParams(location.hash.slice(1));
  const passwordCallback = ["invite", "recovery"].includes(
    fragment.get("type") || "",
  );
  const incomingSession = passwordCallback && fragment.has("access_token");
  const callbackFailed =
    fragment.has("error_code") || fragment.has("error_description");
  cloud = createClient(cfg.cloud.url, cfg.cloud.key, {
    auth: {
      flowType: incomingSession ? "implicit" : "pkce",
      storageKey: "haztap-auth",
    },
  });
  if (passwordCallback || callbackFailed) {
    await cloud.auth.getSession();
    history.replaceState(null, "", "/sifre-yenile");
  }
  setWebTokenProvider(
    async () => (await cloud!.auth.getSession()).data.session?.access_token,
  );
}
