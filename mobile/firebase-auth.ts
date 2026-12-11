import type { Persistence, ReactNativeAsyncStorage } from "@firebase/auth";
import * as SecureStore from "expo-secure-store";
import { api } from "../shared/domain";

export type FirebaseConfig = {
  provider: "firebase";
  projectId: string;
  apiKey: string;
  authDomain: string;
};

// SecureStore keys accept a subset of Firebase's persistence key characters.
const storageKey = (key: string) =>
  "firebase." +
  Array.from(key, (char) =>
    char.charCodeAt(0).toString(16).padStart(4, "0"),
  ).join("");

export async function createFirebaseSession(
  config: FirebaseConfig,
  base: string,
) {
  const { initializeApp, getApps } = await import("@firebase/app");
  // The SDK's shared type entry omits this React Native-only export.
  const sdk =
    (await import("@firebase/auth")) as typeof import("@firebase/auth") & {
      getReactNativePersistence?(storage: ReactNativeAsyncStorage): Persistence;
    };
  if (!sdk.getReactNativePersistence)
    throw Error("Mobil hesab yaddaşı işə düşmədi.");
  const appName = `haztap-${config.projectId}`;
  const existing = getApps().find((app) => app.name === appName);
  const firebase = existing
    ? sdk.getAuth(existing)
    : sdk.initializeAuth(
        initializeApp(
          {
            projectId: config.projectId,
            apiKey: config.apiKey,
            authDomain: config.authDomain,
          },
          appName,
        ),
        {
          persistence: sdk.getReactNativePersistence({
            getItem: (key) => SecureStore.getItemAsync(storageKey(key)),
            setItem: (key, value) =>
              SecureStore.setItemAsync(storageKey(key), value),
            removeItem: (key) => SecureStore.deleteItemAsync(storageKey(key)),
          }),
        },
      );
  await firebase.authStateReady();
  if (firebase.currentUser && !firebase.currentUser.emailVerified)
    await sdk.signOut(firebase);

  return {
    token: async () => (await firebase.currentUser?.getIdToken()) || "",
    signOut: () => sdk.signOut(firebase),
    async submit(mode: string, fields: Record<string, unknown>) {
      const email = String(fields.email || "").trim();
      if (!email) throw Error("E-poçt ünvanını yaz.");
      if (mode === "recovery") {
        try {
          await sdk.sendPasswordResetEmail(firebase, email);
        } catch (error) {
          if ((error as { code?: string }).code !== "auth/user-not-found")
            throw error;
        }
        return "recovery-sent";
      }
      const password = String(fields.password || ""),
        registering = mode === "register",
        name = String(fields.name || "").trim(),
        referral =
          fields.kind === "student"
            ? String(fields.referral || "")
                .trim()
                .toUpperCase()
            : "";
      if (!password) throw Error("Şifrəni yaz.");
      if (registering) {
        if (!name || password.length < 10)
          throw Error("Ad və ən az 10 simvolluq şifrə yaz.");
        if (referral) await api(base, "check-referral", { code: referral });
      }
      try {
        let user;
        if (registering) {
          try {
            ({ user } = await sdk.createUserWithEmailAndPassword(
              firebase,
              email,
              password,
            ));
          } catch (error) {
            if (
              (error as { code?: string }).code !== "auth/email-already-in-use"
            )
              throw error;
            ({ user } = await sdk.signInWithEmailAndPassword(
              firebase,
              email,
              password,
            ));
          }
          await api(
            base,
            "firebase-profile",
            { name, kind: fields.kind, referral },
            await user.getIdToken(),
          );
        } else {
          ({ user } = await sdk.signInWithEmailAndPassword(
            firebase,
            email,
            password,
          ));
        }
        if (!user.emailVerified) {
          if (registering) await sdk.sendEmailVerification(user);
          await sdk.signOut(firebase);
          return registering ? "verification-sent" : "verification-required";
        }
        await user.getIdToken(true);
        return "signed-in";
      } catch (error) {
        if (firebase.currentUser) await sdk.signOut(firebase);
        throw error;
      }
    },
  };
}

export function nativeAuthError(error: unknown) {
  const details = error as { code?: string; message?: string };
  switch (details.code) {
    case "auth/invalid-credential":
    case "auth/user-not-found":
    case "auth/wrong-password":
      return "E-poçt və ya şifrə yanlışdır.";
    case "auth/invalid-email":
      return "E-poçt ünvanını yoxla.";
    case "auth/too-many-requests":
    case "auth/quota-exceeded":
      return "Çox sorğu göndərilib. Bir qədər sonra yenidən cəhd et.";
    case "auth/network-request-failed":
      return "Bağlantı alınmadı. İnterneti yoxlayıb yenidən cəhd et.";
  }
  return details.code?.startsWith("auth/")
    ? "Hesab əməliyyatı tamamlanmadı. Yenidən cəhd et."
    : details.message || "Sorğu alınmadı.";
}
