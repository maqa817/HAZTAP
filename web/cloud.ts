import type { SupabaseClient } from "@supabase/supabase-js";
import { api, setWebTokenProvider } from "../shared/domain";
export let cloud: SupabaseClient | null = null;
export let demos = false;
const emailLimitMessage =
  "E-poçt göndəriş limiti dolub. Gələnlər və Spam qovluqlarında son HAZTAP məktubunu yoxla. İşlək keçid yoxdursa, təxminən bir saat sonra yenidən cəhd et.";
let lastRecovery: { email: string; until: number; message: string } | undefined;

export function authErrorMessage(error: unknown, fallback?: string) {
  const details = error as { code?: string; status?: number; message?: string } | null;
  if (details?.code === "over_email_send_rate_limit" || /email rate limit exceeded/i.test(details?.message ?? ""))
    return emailLimitMessage;
  if (details?.status === 429)
    return "Qısa müddətdə çox sorğu göndərilib. Bir qədər gözlə və yenidən cəhd et.";
  return fallback ?? details?.message ?? "Sorğunu tamamlamaq mümkün olmadı.";
}

export async function requestRecoveryEmail(address: string) {
  if (!cloud) throw Error("E-poçt bərpası üçün poçt xidməti qoşulmalıdır.");
  const email = address.trim().toLowerCase();
  if (lastRecovery?.email === email && lastRecovery.until > Date.now())
    throw Error(lastRecovery.message);
  const { error } = await cloud.auth.resetPasswordForEmail(email, {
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

export async function initCloud() {
  const cfg = await api<{
    cloud: { url: string; key: string } | null;
    demo: boolean;
  }>("", "config");
  demos = cfg.demo;
  if (!cfg.cloud) return;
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
