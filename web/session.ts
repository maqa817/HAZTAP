import { useEffect } from "react";
import { api } from "../shared/domain";
const tab = Array.from(crypto.getRandomValues(new Uint8Array(16)), (v) =>
  v.toString(16).padStart(2, "0"),
).join("");
export function useSession(id: string | undefined, path: string) {
  const page = "/" + (path.split("/")[1] || "");
  const send = (event: string) =>
    id
      ? api("", "activity", { tab, page, event }).catch(() => undefined)
      : Promise.resolve();
  useEffect(() => {
    if (!id) return;
    void send("view");
    const heartbeat = () => {
      if (!document.hidden) void send("pulse");
    };
    const leave = () => void send("leave");
    const timer = setInterval(heartbeat, 120000);
    window.addEventListener("pagehide", leave);
    window.addEventListener("pageshow", heartbeat);
    document.addEventListener("visibilitychange", heartbeat);
    return () => {
      clearInterval(timer);
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("pageshow", heartbeat);
      document.removeEventListener("visibilitychange", heartbeat);
    };
  }, [id, page]);
  return { logout: () => send("logout") };
}
