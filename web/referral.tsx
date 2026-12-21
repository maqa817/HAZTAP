import { useState } from "react";
import { Copy, Link2, Share2 } from "lucide-react";
import { useApp } from "./context";
import { t as tr } from "./i18n";
import { Field, Link } from "./ui";

export function Referral({
  stats,
}: {
  stats?: { invited: number; referralPoints: number };
}) {
  const app = useApp();
  const me = app.state.me;
  const [manual, setManual] = useState("");
  if (
    !me ||
    me.role === "operator" ||
    me.kind === "guardian" ||
    app.state.teachers.some((t) => t.id === me.id && t.sample)
  )
    return null;

  const teacher = me.role === "teacher";
  const link = new URL("/", location.origin);
  link.searchParams.set("ref", me.code);

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setManual("");
      app.notice("Kopyalandı.");
    } catch {
      setManual(text);
    }
  }
  async function share() {
    try {
      await navigator.share({
        title: "HAZTAP",
        text: tr("HAZTAP-a dəvətlisən!"),
        url: link.href,
      });
    } catch (err) {
      if (!(err instanceof Error && err.name === "AbortError"))
        setManual(link.href);
    }
  }

  return (
    <section className={stats ? "invite-strip" : "invite-strip panel"}>
      <div>
        <h2>{tr(teacher ? "Müəllim və şagird dəvət et" : "Dəvət kodun")}</h2>
        <p>
          {tr(
            teacher
              ? "Linkinlə və ya kodunla qeydiyyatdan keçən hər yeni müəllim və şagird üçün xal qazan."
              : "Linkinlə və ya kodunla qeydiyyatdan keçən hər yeni şagird üçün xal qazan.",
          )}
        </p>
        {stats ? (
          <p>
            {tr("Hər dəvətə")}{" "}
            <strong>
              {stats.referralPoints} {tr("xal")}
            </strong>
            {" · "}
            {tr("Uğurlu dəvətlər")} <strong>{stats.invited}</strong>
          </p>
        ) : (
          <p>
            <Link to="/bonuslar">{tr("Bonus balansına bax")}</Link>
          </p>
        )}
      </div>
      <div className="invite-actions">
        <button
          type="button"
          className="button"
          aria-label={tr("Dəvət kodunu kopyala")}
          onClick={() => copy(me.code)}
        >
          <code>{me.code}</code>
          <Copy aria-hidden="true" />
        </button>
        <button
          type="button"
          className="button blue"
          onClick={() => copy(link.href)}
        >
          <Link2 aria-hidden="true" />
          {tr("Dəvət linkini kopyala")}
        </button>
        {typeof navigator.share === "function" && (
          <button type="button" className="button" onClick={share}>
            <Share2 aria-hidden="true" />
            {tr("Paylaş")}
          </button>
        )}
      </div>
      {manual && (
        <Field label="Kopyala">
          <input readOnly value={manual} onFocus={(e) => e.target.select()} />
        </Field>
      )}
    </section>
  );
}
