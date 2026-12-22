import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  Eye,
  PencilLine,
  Upload,
  UserRound,
  BookOpen,
  Trophy,
  Trash2,
} from "lucide-react";
import { teacherPath, type TeacherPage } from "../shared/domain";
import { sectors } from "../shared/curriculum";
import { useApp } from "./context";
import { t as tr } from "./i18n";
import { Field, Link, Modal } from "./ui";
import { Teacher, TeacherAvatar } from "./teacher";
import {
  PortfolioEditor,
  draftMedia,
  newEntry,
  readFile,
  type DraftEntry,
} from "./portfolio-editor";

const stages = [
  { label: "Məlumatlar", title: "Özünü təqdim et", icon: UserRound },
  { label: "Şəkil", title: "Profil şəklini seç", icon: Camera },
  { label: "Tədris", title: "Dərslərin necə keçir?", icon: BookOpen },
  { label: "Portfel", title: "Nailiyyətlərini paylaş", icon: Trophy },
  { label: "Son baxış", title: "Şagirdlər səni belə görəcək", icon: Eye },
];
export function ProfileCard({
  p,
  edit,
  editing,
}: {
  p: TeacherPage;
  edit: () => void;
  editing: boolean;
}) {
  const { state } = useApp();
  const profile = state.profile;
  const pending = profile?.reviewStatus !== "approved";
  return (
    <section className="studio-home">
      <div className="studio-banner">
        <TeacherAvatar key={Number(editing)} p={p} />
        <div>
          <small>{tr("Açıq profilim")}</small>
          <h2>{p.name}</h2>
          <p>
            {[
              p.workplace,
              p.experience > 0 && p.experience + tr(" il təcrübə"),
              p.sectors?.map(tr).join(" · "),
            ]
              .filter(Boolean)
              .join("  ·  ") || tr("Profilini 5 addımda hazırla")}
          </p>
        </div>
        <div className="studio-actions">
          <button className="button blue" onClick={edit}>
            <PencilLine />
            {tr("Profili redaktə et")}
          </button>
          {p.intro && (
            <Link className="button" to={teacherPath(p.id)}>
              <Eye />
              {tr("Profilə bax")}
            </Link>
          )}
        </div>
      </div>
      {pending && (
        <div className="studio-status" role="status">
          <strong>
            {tr(
              profile?.reviewStatus === "changes"
                ? "Düzəliş istənilib"
                : p.intro
                  ? "Admin təsdiqi gözlənilir"
                  : "Profilini tamamla",
            )}
          </strong>
          <p>
            {profile?.reviewNote ||
              tr(
                "Profilini yadda saxla və qrupunu hazırla. Təsdiqdən sonra onlar axtarışda görünəcək.",
              )}
          </p>
        </div>
      )}
      <div className="studio-outline">
        {stages.slice(0, 4).map(({ label, icon: Icon }, i) => {
          const ready = [
            p.intro,
            p.entries.some((e) => e.kind === "photo"),
            p.method,
            p.entries.some((e) => e.kind !== "photo"),
          ][i];
          return (
            <span key={label}>
              <Icon />
              {tr(label)}
              {ready && <Check aria-label={tr("Hazır")} />}
            </span>
          );
        })}
      </div>
    </section>
  );
}

// Camera photos often exceed the upload limit. Resize locally before attaching.
async function portrait(file: File) {
  if (!["image/jpeg", "image/png"].includes(file.type))
    throw Error("Faylın formatını və ölçüsünü yoxlayın.");
  const img = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const size = Math.min(img.width, img.height);
    canvas.width = canvas.height = Math.min(size, 850);
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(
      img,
      (img.width - size) / 2,
      (img.height - size) / 2,
      size,
      size,
      0,
      0,
      canvas.width,
      canvas.height,
    );
    const jpeg = await new Promise<Blob | null>((done) =>
      canvas.toBlob(done, "image/jpeg", 0.85),
    );
    if (!jpeg) throw Error();
    return readFile(new File([jpeg], "portrait.jpg", { type: "image/jpeg" }));
  } finally {
    img.close();
  }
}

export function ProfileWizard({
  initial,
  close,
}: {
  initial: TeacherPage;
  close: () => void;
}) {
  const a = useApp();
  const [base] = useState(initial);
  const [draft, setDraft] = useState({
    ...base,
    workplace: base.workplace || "",
    sectors: base.sectors || [],
    entries: base.entries as DraftEntry[],
  });
  const [years, setYears] = useState(String(base.experience));
  const [step, setStep] = useState(0),
    [direction, setDirection] = useState(1);
  const [error, setError] = useState(""),
    [processing, setProcessing] = useState(false);
  const [discard, setDiscard] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  const upload = useRef<HTMLInputElement>(null);
  const photo = draft.entries.find((e) => e.kind === "photo");
  const last = step === stages.length - 1,
    locked = a.busy || processing;
  const canJump = !!(
    base.intro &&
    base.method &&
    draft.name.trim() &&
    draft.intro.trim() &&
    draft.method.trim() &&
    years !== "" &&
    Number.isInteger(Number(years)) &&
    Number(years) >= 0 &&
    Number(years) <= 65
  );
  const dirty =
    draft.entries !== base.entries ||
    years !== String(base.experience) ||
    draft.name !== base.name ||
    draft.workplace !== (base.workplace || "") ||
    draft.intro !== base.intro ||
    draft.method !== base.method ||
    draft.sectors.join() !== (base.sectors || []).join();
  useEffect(() => {
    const heading = title.current;
    heading?.focus({ preventScroll: true });
    heading?.closest(".studio-scroll")?.scrollTo(0, 0);
  }, [step]);
  useEffect(() => {
    if (!dirty) return;
    function guard(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [dirty]);
  function move(to: number) {
    if (locked) return;
    setError("");
    setDirection(to < step ? -1 : 1);
    setStep(to);
  }
  function saveEntry(entry: DraftEntry) {
    setDraft((d) => ({
      ...d,
      entries: d.entries.some((e) => e.id === entry.id)
        ? d.entries.map((e) => (e.id === entry.id ? entry : e))
        : [entry, ...d.entries],
    }));
  }
  function remove(id: string) {
    setDraft((d) => ({ ...d, entries: d.entries.filter((e) => e.id !== id) }));
  }
  async function next() {
    if (locked) return;
    if (
      (step === 0 && (!draft.name.trim() || !draft.intro.trim())) ||
      (step === 2 && !draft.method.trim())
    ) {
      setError("Bu sahəni doldur.");
      return;
    }
    if (!last) {
      move(step + 1);
      return;
    }
    const edits = [
      ...base.entries
        .filter((e) => !draft.entries.some((d) => d.id === e.id))
        .map((e) => ({ id: e.id, remove: true })),
      ...draft.entries
        .filter((e) => !base.entries.includes(e))
        .reverse()
        .map((e) => ({
          ...e,
          id: base.entries.some((b) => b.id === e.id) ? e.id : undefined,
        })),
    ];
    const payload = {
      name: draft.name.trim(),
      workplace: draft.workplace.trim(),
      intro: draft.intro.trim(),
      method: draft.method.trim(),
      experience: Number(years),
      sectors: draft.sectors,
      edits,
    };
    if (
      edits.length > 100 ||
      new Blob([JSON.stringify(payload)]).size > 3999900
    ) {
      setError(
        "Fayllar birlikdə çox böyükdür. Bəzi sertifikatları sonra əlavə et.",
      );
      return;
    }
    if (await a.act("profile", payload)) close();
  }
  const optional =
    (step === 1 && !photo) ||
    (step === 3 && !draft.entries.some((e) => e.kind !== "photo"));
  const preview = { ...draft, experience: Number(years) };
  const leave = () => {
    if (!locked) {
      if (dirty) setDiscard(true);
      else close();
    }
  };
  return (
    <Modal
      className="studio-dialog"
      title="Müəllim profili"
      close={leave}
      dismissOnBackdrop={false}
      decoration={
        <span className="step-count">
          {tr("Addım")} {step + 1} / {stages.length}
        </span>
      }
    >
      <nav className="studio-progress" aria-label={tr("Profil bölmələri")}>
        {stages.map(({ label, icon: Icon }, i) => (
          <button
            key={label}
            aria-label={tr(label)}
            aria-current={step === i ? "step" : undefined}
            disabled={i === step || (i > step && !canJump) || locked}
            data-past={i < step}
            title={tr(label)}
            onClick={() => move(i)}
          >
            {i < step ? <Check /> : <Icon />}
            <span>{tr(label)}</span>
          </button>
        ))}
      </nav>
      <div className="studio-scroll">
        <div
          className={"studio-slide " + (last ? "studio-preview" : "")}
          key={step}
          data-direction={direction}
        >
          <div className="studio-content">
            <h3 ref={title} tabIndex={-1}>
              {tr(stages[step].title)}
            </h3>
            {step === 0 && (
              <form
                id="studio-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  next();
                }}
              >
                <Field label="Ad və soyad">
                  <input
                    required
                    autoComplete="name"
                    maxLength={120}
                    value={draft.name}
                    onChange={(e) =>
                      setDraft({ ...draft, name: e.target.value })
                    }
                  />
                </Field>
                <Field label="İş yeri (istəyə görə)">
                  <input
                    maxLength={120}
                    placeholder={tr("Məktəb, lisey və ya tədris mərkəzi")}
                    value={draft.workplace}
                    onChange={(e) =>
                      setDraft({ ...draft, workplace: e.target.value })
                    }
                  />
                </Field>
                <Field label="Özünüzü təqdim edin">
                  <textarea
                    required
                    rows={3}
                    maxLength={600}
                    placeholder={tr(
                      "Hansı fənni, hansı siniflərə tədris edirsən?",
                    )}
                    value={draft.intro}
                    onChange={(e) =>
                      setDraft({ ...draft, intro: e.target.value })
                    }
                  />
                </Field>
                <small className="studio-count">
                  {draft.intro.length} / 600
                </small>
              </form>
            )}
            {step === 1 && (
              <>
                <p>
                  {tr(
                    "Üzünün aydın göründüyü şəkil seç. Şəkil açıq profilində görünəcək.",
                  )}
                </p>
                <div className="portrait-box">
                  <TeacherAvatar p={preview} preview={draftMedia} />
                  <input
                    ref={upload}
                    type="file"
                    hidden
                    aria-label={tr("Profil şəkli")}
                    accept="image/png,image/jpeg"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (!file) return;
                      setProcessing(true);
                      setError("");
                      try {
                        const data = await portrait(file);
                        saveEntry({
                          ...(photo || newEntry("photo")),
                          title: photo?.title || tr("Profil şəkli"),
                          mime: data.mime,
                          file: data,
                        });
                      } catch {
                        setError(
                          "Şəkil oxunmadı. Başqa PNG və ya JPEG faylı seç.",
                        );
                      } finally {
                        setProcessing(false);
                      }
                    }}
                  />
                  <button
                    className="button"
                    disabled={locked}
                    onClick={() => upload.current?.click()}
                  >
                    <Upload />
                    {tr(
                      processing
                        ? "Yüklənir…"
                        : photo
                          ? "Şəkli dəyiş"
                          : "Şəkil seç",
                    )}
                  </button>
                  <small>PNG · JPEG</small>
                  {photo && (
                    <button
                      className="textbtn"
                      disabled={locked}
                      onClick={() => remove(photo.id)}
                    >
                      <Trash2 />
                      {tr("Şəkli sil")}
                    </button>
                  )}
                </div>
              </>
            )}
            {step === 2 && (
              <form
                id="studio-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  next();
                }}
              >
                <Field label="Təcrübə (il)">
                  <input
                    required
                    type="number"
                    min={0}
                    max={65}
                    value={years}
                    onChange={(e) => setYears(e.target.value)}
                  />
                </Field>
                <fieldset className="studio-sectors">
                  <legend>{tr("Tədris bölmələri")}</legend>
                  {sectors.map((s) => (
                    <label key={s}>
                      <input
                        type="checkbox"
                        checked={draft.sectors.includes(s)}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            sectors: e.target.checked
                              ? [...draft.sectors, s]
                              : draft.sectors.filter((v) => v !== s),
                          })
                        }
                      />
                      {tr(s)}
                    </label>
                  ))}
                </fieldset>
                <Field label="Tədris üsulu">
                  <textarea
                    required
                    rows={3}
                    maxLength={600}
                    placeholder={tr(
                      "Məsələn, mövzu izahı, praktika və həftəlik sınaq",
                    )}
                    value={draft.method}
                    onChange={(e) =>
                      setDraft({ ...draft, method: e.target.value })
                    }
                  />
                </Field>
                <small className="studio-count">
                  {draft.method.length} / 600
                </small>
              </form>
            )}
            {step === 3 && (
              <>
                <p>
                  {tr(
                    "Açıq profilində göstərmək istədiyin paylaşım növünü seç.",
                  )}
                </p>
                <PortfolioEditor
                  entries={draft.entries}
                  save={saveEntry}
                  remove={remove}
                />
              </>
            )}
            {last && (
              <>
                {!a.state.me?.demo && (
                  <p>
                    {tr(
                      a.state.profile?.reviewStatus === "approved"
                        ? "Əsas məlumatları dəyişəndə profil yenidən yoxlamaya göndərilə bilər."
                        : "Profilin təsdiqdən sonra axtarışda görünəcək.",
                    )}
                  </p>
                )}
                <Teacher p={preview} preview={draftMedia} />
              </>
            )}
          </div>
          {!last && (
            <aside className="studio-live">
              <div className="live-card">
                <div className="live-sky">
                  <BookOpen />
                  <span>HAZTAP</span>
                </div>
                <TeacherAvatar p={preview} preview={draftMedia} />
                <strong>{draft.name || tr("Müəllim")}</strong>
                {draft.workplace && <small>{draft.workplace}</small>}
                {Number(years) > 0 && (
                  <small>
                    {years}
                    {tr(" il təcrübə")}
                  </small>
                )}
                <p>
                  {(step === 2 ? draft.method : draft.intro) ||
                    tr("Təqdimat hələ əlavə edilməyib.")}
                </p>
              </div>
              <small>
                <Eye />
                {tr("Açıq profilim")}
              </small>
            </aside>
          )}
        </div>
      </div>
      {error && (
        <div className="studio-error" role="alert">
          {tr(error)}
        </div>
      )}
      {/* Keep a navigation click from also submitting the newly mounted form. */}
      <div className="studio-footer" key={"footer-" + step}>
        <button
          className="button"
          disabled={locked}
          onClick={step ? () => move(step - 1) : leave}
        >
          {step > 0 && <ArrowLeft />}
          {tr(step ? "Geri" : "Ləğv et")}
        </button>
        <button
          className="button blue"
          disabled={locked}
          {...(step === 0 || step === 2
            ? { form: "studio-form", type: "submit" as const }
            : { type: "button" as const, onClick: next })}
        >
          {tr(
            last
              ? "Profili yadda saxla"
              : optional
                ? "Hələlik keç"
                : "Davam et",
          )}
          {last ? <Check /> : <ArrowRight />}
        </button>
      </div>
      {discard && (
        <Modal title="Dəyişikliklər silinsin?" close={() => setDiscard(false)}>
          <div className="actions">
            <button className="button" onClick={() => setDiscard(false)}>
              {tr("Geri qayıt")}
            </button>
            <button className="button dark" onClick={close}>
              {tr("Yadda saxlamadan çıx")}
            </button>
          </div>
        </Modal>
      )}
    </Modal>
  );
}
