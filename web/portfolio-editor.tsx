import { t as tr } from "./i18n";
import { useState, type FormEvent } from "react";
import {
  Pencil,
  Plus,
  Trash2,
  Trophy,
  Award,
  GraduationCap,
  Link2,
  NotebookPen,
} from "lucide-react";
import {
  entryLabels,
  mediaPath,
  type EntryKind,
  type PortfolioEntry,
} from "../shared/domain";
import { useApp } from "./context";
import { Field, Modal } from "./ui";

export type DraftEntry = PortfolioEntry & {
  file?: { mime: string; content: string };
  clearFile?: boolean;
};
export function draftMedia(e: DraftEntry) {
  return e.file
    ? "data:" + e.file.mime + ";base64," + e.file.content
    : mediaPath(e.id);
}
export function newEntry(kind: EntryKind): DraftEntry {
  return {
    id: crypto.randomUUID(),
    kind,
    title: "",
    body: "",
    url: "",
    gid: null,
    mime: "",
    created: Date.now(),
  };
}
export async function readFile(file: File) {
  if (file.size > 500000) throw Error("Fayl ən çox 500 KB ola bilər.");
  const content = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = () => reject(Error("Fayl oxunmadı."));
    reader.readAsDataURL(file);
  });
  return { mime: file.type, content };
}
type PostKind = Exclude<EntryKind, "photo">;
const icons = {
  achievement: Trophy,
  certificate: Award,
  outcome: GraduationCap,
  note: NotebookPen,
  social: Link2,
};
const kinds = Object.keys(icons) as PostKind[];
function EntryForm({
  entry,
  initial,
  save,
  close,
}: {
  entry?: DraftEntry;
  initial: PostKind;
  save: (e: DraftEntry) => void;
  close: () => void;
}) {
  const a = useApp(),
    [kind, setKind] = useState<EntryKind>(initial),
    [error, setError] = useState(""),
    [sending, setSending] = useState(false);
  const own = a.state.groups.filter((g) => g.teacher === a.state.me?.id);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    const f = new FormData(event.currentTarget),
      upload = f.get("file");
    setSending(true);
    setError("");
    try {
      const title = String(f.get("title") || "").trim(),
        url = String(f.get("url") || "").trim();
      if (!title) throw Error("Mətni və uzunluğunu yoxlayın.");
      if (url) {
        const u = URL.parse(url);
        if (!u || u.protocol !== "https:" || u.username || u.password)
          throw Error("Etibarlı HTTPS keçidi daxil edin.");
      }
      const hasFile = upload instanceof File && upload.size > 0;
      if (
        hasFile &&
        !["application/pdf", "image/png", "image/jpeg"].includes(upload.type)
      )
        throw Error("Faylın formatını və ölçüsünü yoxlayın.");
      const clearFile = !hasFile && (f.has("clearFile") || entry?.clearFile);
      const file = hasFile
        ? await readFile(upload)
        : clearFile
          ? undefined
          : entry?.file;
      save({
        ...(entry || newEntry(kind)),
        kind,
        title,
        url,
        body: String(f.get("body") || "").trim(),
        gid: Number(f.get("gid")) || null,
        file,
        clearFile,
        mime: file?.mime || (clearFile ? "" : entry?.mime || ""),
      });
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
      close={() => {
        if (!sending) close();
      }}
    >
      <form onSubmit={submit}>
        <Field label="Paylaşımın növü">
          <select
            value={kind}
            disabled={!!entry}
            onChange={(e) => setKind(e.target.value as EntryKind)}
          >
            {kinds.map((k) => (
              <option value={k} key={k}>
                {tr(entryLabels[k])}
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
        {kind !== "social" && (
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
        {kind !== "social" && (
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
        {kind === "certificate" && (
          <>
            <Field label="Açıq sertifikat faylı (PDF, PNG, JPEG)">
              <input
                type="file"
                name="file"
                accept="image/png,image/jpeg,application/pdf"
              />
            </Field>
            <p>{tr("Bu fayl hamıya görünəcək. Ən böyük ölçü 500 KB-dır.")}</p>
            {entry?.mime && (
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
          {entry ? tr("Dəyişiklikləri saxla") : tr("Əlavə et")}
        </button>
      </form>
    </Modal>
  );
}
export function PortfolioEditor({
  entries,
  save,
  remove,
}: {
  entries: DraftEntry[];
  save: (e: DraftEntry) => void;
  remove: (id: string) => void;
}) {
  const [edit, setEdit] = useState<{
      initial: PostKind;
      entry?: DraftEntry;
    } | null>(null),
    [deleting, setDeleting] = useState<DraftEntry | null>(null);
  return (
    <div className="studio-posts">
      <div className="post-tools">
        {kinds.map((k) => {
          const Icon = icons[k];
          return (
            <button key={k} onClick={() => setEdit({ initial: k })}>
              <Icon />
              {tr(entryLabels[k])}
              <Plus />
            </button>
          );
        })}
      </div>
      {entries.map((e) => {
        if (e.kind === "photo") return null;
        const Icon = icons[e.kind];
        return (
          <article key={e.id}>
            <Icon />
            <div>
              <small>{tr(entryLabels[e.kind])}</small>
              <strong>{e.title}</strong>
            </div>
            <button
              className="iconbtn"
              aria-label={tr("Redaktə et") + " · " + e.title}
              onClick={() => setEdit({ entry: e, initial: e.kind as PostKind })}
            >
              <Pencil />
            </button>
            <button
              className="iconbtn"
              aria-label={tr("Profildən sil") + " · " + e.title}
              onClick={() => setDeleting(e)}
            >
              <Trash2 />
            </button>
          </article>
        );
      })}
      {edit && <EntryForm {...edit} save={save} close={() => setEdit(null)} />}
      {deleting && (
        <Modal title="Paylaşım silinsin?" close={() => setDeleting(null)}>
          <p>{deleting.title}</p>
          <div className="actions">
            <button className="button" onClick={() => setDeleting(null)}>
              {tr("Geri qayıt")}
            </button>
            <button
              className="button dark"
              onClick={() => {
                remove(deleting.id);
                setDeleting(null);
              }}
            >
              {tr("Paylaşımı sil")}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
