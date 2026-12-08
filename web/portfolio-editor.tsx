import { t as tr } from "./i18n";
import { useState, type FormEvent } from "react";
import { ExternalLink, Plus } from "lucide-react";
import {
  entryLabels,
  teacherPath,
  type EntryKind,
  type PortfolioEntry,
} from "../shared/domain";
import { useApp } from "./context";
import { Field, Link, Modal } from "./ui";

function EntryForm({
  entry,
  close,
}: {
  entry?: PortfolioEntry;
  close: () => void;
}) {
  const a = useApp(),
    [kind, setKind] = useState<EntryKind>(entry?.kind || "achievement"),
    [error, setError] = useState(""),
    [sending, setSending] = useState(false);
  const own = a.state.groups.filter((g) => g.teacher === a.state.me?.id);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    const f = new FormData(event.currentTarget),
      upload = f.get("file");
    setError("");
    setSending(true);
    try {
      let file;
      if (upload instanceof File && upload.size) {
        if (upload.size > 500000) throw Error("Fayl ən çox 500 KB ola bilər.");
        const content = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result).split(",")[1]);
          reader.onerror = () => reject(Error("Fayl oxunmadı."));
          reader.readAsDataURL(upload);
        });
        file = { mime: upload.type, content };
      }
      if (
        await a.act("savePortfolio", {
          id: entry?.id,
          kind,
          title: f.get("title"),
          body: f.get("body") || "",
          url: f.get("url") || "",
          gid: Number(f.get("gid")) || null,
          file,
          clearFile: f.has("clearFile"),
        })
      )
        close();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  }
  return (
    <Modal
      title={entry ? tr("Paylaşımı redaktə et") : tr("Profilə əlavə et")}
      close={close}
    >
      <form onSubmit={submit}>
        <Field label="Paylaşımın növü">
          <select
            value={kind}
            disabled={!!entry}
            onChange={(e) => setKind(e.target.value as EntryKind)}
          >
            {Object.entries(entryLabels).map(([k, v]) => (
              <option value={k} key={k}>
                {tr(v)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={kind === "social" ? "Sosial şəbəkənin adı" : "Başlıq"}>
          <input
            name="title"
            defaultValue={entry?.title}
            required
            maxLength={100}
          />
        </Field>
        {kind !== "social" && kind !== "photo" && (
          <Field label="Açıqlama">
            <textarea name="body" defaultValue={entry?.body} maxLength={800} />
          </Field>
        )}
        {kind === "outcome" && (
          <p>
            {tr(
              "Şagirdin uğurunu ad, əlaqə məlumatı və fotoşəkil paylaşmadan təsvir edin.",
            )}
          </p>
        )}
        {kind !== "photo" && (
          <Field
            label={
              kind === "social"
                ? "Profilin HTTPS keçidi"
                : "Mənbə keçidi (istəyə görə)"
            }
          >
            <input
              type="url"
              name="url"
              required={kind === "social"}
              defaultValue={entry?.url}
              placeholder="https://"
              maxLength={500}
            />
          </Field>
        )}
        {!["photo", "social"].includes(kind) && (
          <Field label="Aid olduğu qrup">
            <select name="gid" defaultValue={entry?.gid || ""}>
              <option value="">{tr("Ümumi profil")}</option>
              {own.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title} · {g.area} · {g.time}
                </option>
              ))}
            </select>
          </Field>
        )}
        {["certificate", "photo"].includes(kind) && (
          <>
            <Field
              label={
                kind === "photo"
                  ? "Açıq profil şəkli (PNG, JPEG)"
                  : "Açıq sertifikat faylı (PDF, PNG, JPEG)"
              }
            >
              <input
                type="file"
                name="file"
                required={kind === "photo" && !entry?.mime}
                accept={
                  kind === "photo"
                    ? "image/png,image/jpeg"
                    : "image/png,image/jpeg,application/pdf"
                }
              />
            </Field>
            <p>{tr("Bu fayl hamıya görünəcək. Ən böyük ölçü 500 KB-dır.")}</p>
            {kind === "certificate" && entry?.mime && (
              <label className="check">
                <input type="checkbox" name="clearFile" />
                {tr("Əvvəlki faylı sil")}
              </label>
            )}
          </>
        )}
        {error && (
          <p role="alert" className="error">
            {tr(error)}
          </p>
        )}
        <button className="button blue" disabled={sending || a.busy}>
          {entry ? tr("Dəyişiklikləri saxla") : tr("Profildə paylaş")}
        </button>
      </form>
    </Modal>
  );
}
export function PortfolioEditor() {
  const a = useApp(),
    p = a.state.teachers.find((t) => t.id === a.state.me?.id),
    [edit, setEdit] = useState<PortfolioEntry | "new" | null>(null),
    [remove, setRemove] = useState<PortfolioEntry | null>(null);
  if (!p) return null;
  return (
    <section className="panel folio-editor">
      <div className="section-head">
        <h2>{tr("Açıq profilim")}</h2>
        <Link className="button" to={teacherPath(p.id)}>
          <ExternalLink />
          {tr("Profilə bax")}
        </Link>
      </div>
      <p>
        {tr(
          "Nailiyyətlər, qrup sertifikatları, şagird uğurları və sosial hesablarınızı burada paylaşın.",
        )}
      </p>
      <div className="actions">
        <button className="button blue" onClick={() => setEdit("new")}>
          <Plus />
          {tr("Profilə əlavə et")}
        </button>
      </div>
      {p.entries.map((e) => (
        <article key={e.id} className="edit-post">
          <small>{tr(entryLabels[e.kind])}</small>
          <h3>{e.title}</h3>
          <div className="actions">
            <button className="button" onClick={() => setEdit(e)}>
              {tr("Redaktə et")}
            </button>
            <button className="button" onClick={() => setRemove(e)}>
              {tr("Profildən sil")}
            </button>
          </div>
        </article>
      ))}
      {edit && (
        <EntryForm
          entry={edit === "new" ? undefined : edit}
          close={() => setEdit(null)}
        />
      )}
      {remove && (
        <Modal title={tr("Paylaşım silinsin?")} close={() => setRemove(null)}>
          <p>{remove.title}</p>
          <div className="actions">
            <button className="button" onClick={() => setRemove(null)}>
              {tr("Geri qayıt")}
            </button>
            <button
              className="button dark"
              disabled={a.busy}
              onClick={async () => {
                if (await a.act("removePortfolio", { id: remove.id }))
                  setRemove(null);
              }}
            >
              {tr("Paylaşımı sil")}
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
}
