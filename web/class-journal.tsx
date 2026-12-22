import { useState } from "react";
import {
  BookOpen,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  LockKeyhole,
  Pencil,
  Plus,
  Trash2,
  UserPlus,
  Wallet,
  Users,
} from "lucide-react";
import { useApp } from "./context";
import { Field, Modal } from "./ui";
import { t, siteLanguage } from "./i18n";
import {
  days,
  months,
  local,
  type JournalGroup as Group,
  type JournalPupil as Pupil,
  type JournalPayment as Payment,
} from "../shared/domain";

const week = [1, 2, 3, 4, 5, 6, 0];
const iso = (d: Date) => d.toISOString().slice(0, 10);
const dayNumber = (date: string) => new Date(date).getUTCDay();
const shift = (date: string, n: number) =>
  iso(new Date(Date.parse(date) + n * 86400000));
const today = () => iso(local(Date.now()));
const monthName = (m: string) =>
  siteLanguage === "az"
    ? months[Number(m.slice(-2)) - 1] + " " + m.slice(0, 4)
    : new Date(m + "-01").toLocaleDateString(siteLanguage, {
        year: "numeric",
        month: "long",
        timeZone: "UTC",
      });
const money = (n: number) =>
  (n / 100).toLocaleString(siteLanguage === "az" ? "tr" : siteLanguage, {
    minimumFractionDigits: n % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  }) + " ₼";
const cents = (v: FormDataEntryValue | null) => Math.round(Number(v) * 100);
const occurs = (g: Group, date: string) =>
  date >= g.starts &&
  (!g.ends || date <= g.ends) &&
  g.weekdays.split(",").includes(String(dayNumber(date)));
function Amount({
  label,
  name,
  value,
}: {
  label: string;
  name: string;
  value: number;
}) {
  return (
    <Field label={label}>
      <input
        required
        type="number"
        name={name}
        step="0.01"
        min="0"
        max="1000000"
        defaultValue={value / 100}
      />
    </Field>
  );
}

function GroupForm({
  group,
  date,
  close,
  done,
}: {
  group?: Group;
  date: string;
  close: () => void;
  done: (date: string, title: string) => void;
}) {
  const a = useApp();
  const [step, setStep] = useState(0),
    [title, setTitle] = useState(group?.title || ""),
    [start, setStart] = useState(group?.starts || date),
    [end, setEnd] = useState(group?.ends || ""),
    [time, setTime] = useState(group?.clock || "16:00"),
    [selected, setSelected] = useState(
      group?.weekdays.split(",").map(Number) || [dayNumber(date)],
    ),
    [names, setNames] = useState(""),
    [fee, setFee] = useState(String((group?.fee || 0) / 100)),
    [note, setNote] = useState(group?.note || "");
  const own = a.state.groups.filter((g) => g.teacher === a.state.me?.id);
  const pupils = names
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);
  const first = Array.from({ length: 7 }, (_, i) =>
    shift(start || date, i),
  ).find((d) => selected.includes(dayNumber(d)) && (!end || d <= end));
  const last = group ? 1 : 2;
  return (
    <Modal
      title={group ? "Qrupu redaktə et" : "Şəxsi qrup yarat"}
      close={close}
      dismissOnBackdrop={false}
    >
      <div className="jr-steps">
        {["Qrup", "Təqvim", "Şagirdlər"].slice(0, last + 1).map((label, i) => (
          <span key={label} aria-current={i === step ? "step" : undefined}>
            {i + 1} · {t(label)}
          </span>
        ))}
      </div>
      <form
        className="jr-form"
        key={step}
        onSubmit={async (e) => {
          e.preventDefault();
          if (step < last) {
            setStep(step + 1);
            return;
          }
          if (!first) return;
          const caption = title.trim() || t("Dərs") + " · " + first;
          if (
            await a.act("journal", {
              kind: "group",
              gid: group?.id,
              title: caption,
              starts: start,
              ends: end,
              weekdays: selected.join(","),
              clock: time,
              fee: Math.round(+fee * 100),
              note,
              names: pupils,
            })
          )
            done(first, caption);
        }}
      >
        {step === 0 ? (
          <>
            {!group && own.length > 0 && (
              <Field label="Elanımdan köçür (istəyə görə)">
                <select
                  defaultValue=""
                  onChange={(e) => {
                    const g = own.find((g) => g.id === +e.target.value);
                    if (!g) return;
                    setTitle(g.subject);
                    setFee(String(g.price / 100));
                    setSelected(g.days.split(",").map(Number));
                    setTime(g.time);
                    setNames(
                      [
                        ...new Map(
                          a.state.bookings
                            .filter(
                              (b) => b.gid === g.id && b.status === "confirmed",
                            )
                            .map((b) => [b.student, b.studentName]),
                        ).values(),
                      ].join("\n"),
                    );
                  }}
                >
                  <option value="">{t("Elan seç")}</option>
                  {own.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.subject} · {g.grade} · {g.time}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            <Field label="Fənn (istəyə görə)">
              <input
                maxLength={100}
                placeholder={t("Məsələn, Riyaziyyat")}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </Field>
            <Field label="Aylıq ödəniş (₼)">
              <input
                required
                type="number"
                min="0"
                max="1000000"
                step="0.01"
                value={fee}
                onChange={(e) => setFee(e.target.value)}
              />
            </Field>
            <Field label="Qrup qeydi">
              <textarea
                rows={2}
                maxLength={1000}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </Field>
          </>
        ) : step === 1 ? (
          <>
            <Field label="Başlama tarixi">
              <input
                type="date"
                required
                min="1900-01-01"
                max="9998-12-31"
                value={start}
                onChange={(e) => {
                  setStart(e.target.value);
                  if (e.target.value && selected.length === 1)
                    setSelected([dayNumber(e.target.value)]);
                }}
              />
            </Field>
            <Field label="Dərs saatı">
              <input
                type="time"
                required
                value={time}
                onChange={(e) => setTime(e.target.value)}
              />
            </Field>
            <fieldset>
              <legend>{t("Hər həftə")}</legend>
              <div className="jr-week">
                {week.map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-label={t(days[n])}
                    title={t(days[n])}
                    aria-pressed={selected.includes(n)}
                    onClick={() =>
                      setSelected(
                        selected.includes(n)
                          ? selected.filter((d) => d !== n)
                          : [...selected, n],
                      )
                    }
                  >
                    {t(days[n])}
                  </button>
                ))}
              </div>
            </fieldset>
            <Field label="Bitmə tarixi (istəyə görə)">
              <input
                type="date"
                min={start}
                max="9998-12-31"
                value={end}
                onChange={(e) => setEnd(e.target.value)}
              />
            </Field>
            {!first && (
              <p role="alert">{t("Bu tarixlər arasında dərs günü seç.")}</p>
            )}
          </>
        ) : (
          <>
            <p>
              {t("Hər sətirdə bir şagird yaz. Sonra da əlavə edə bilərsən.")}
            </p>
            <Field label="Şagirdlər">
              <textarea
                rows={6}
                value={names}
                onChange={(e) => setNames(e.target.value)}
              />
            </Field>
            {pupils.length > 100 || pupils.some((x) => x.length > 100) ? (
              <p role="alert">{t("Ən çox 100 ad, hər ad 100 simvol.")}</p>
            ) : null}
          </>
        )}
        <div className="actions">
          {step > 0 && (
            <button
              type="button"
              className="button"
              onClick={() => setStep(step - 1)}
            >
              {t("Geri")}
            </button>
          )}
          <button
            className="button blue"
            disabled={
              a.busy ||
              (step === 1 && !first) ||
              (step === 2 &&
                (pupils.length > 100 || pupils.some((x) => x.length > 100)))
            }
          >
            {t(step < last ? "Davam et" : "Yadda saxla")}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function PupilForm({
  g,
  month,
  p,
  record,
  close,
}: {
  g: Group;
  month: string;
  p?: Pupil;
  record?: Payment;
  close: () => void;
}) {
  const a = useApp(),
    [remove, setRemove] = useState(false);
  return (
    <Modal
      title={p ? "Şagird və ödəniş" : "Şagird əlavə et"}
      close={close}
      dismissOnBackdrop={false}
    >
      <p>
        {g.title} · {monthName(month)}
      </p>
      {remove ? (
        <DeleteConfirm
          close={() => setRemove(false)}
          confirm={async () => {
            if (
              await a.act("journal", {
                kind: "deletePupil",
                gid: g.id,
                pupil: p?.id,
              })
            )
              close();
          }}
        />
      ) : (
        <form
          className="jr-form"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            if (
              await a.act("journal", {
                kind: p ? "payment" : "add",
                gid: g.id,
                pupil: p?.id,
                month,
                joined: month,
                name: f.get("name"),
                note: f.get("note"),
                due: cents(f.get("due")),
                paid: cents(f.get("paid")),
                memo: f.get("memo"),
              })
            )
              close();
          }}
        >
          <Field label="Ad və soyad">
            <input
              required
              name="name"
              maxLength={100}
              defaultValue={p?.name}
            />
          </Field>
          <Field label="Şagird haqqında qeyd">
            <textarea
              rows={2}
              name="note"
              maxLength={1000}
              defaultValue={p?.note}
            />
          </Field>
          {p && (
            <>
              <div className="jr-money">
                <Amount
                  label="Aylıq ödəniş (₼)"
                  name="due"
                  value={record?.due ?? g.fee}
                />
                <Amount
                  label="Ödənilib (₼)"
                  name="paid"
                  value={record?.paid ?? 0}
                />
              </div>
              <Field label="Ayın qeydi">
                <textarea
                  rows={2}
                  name="memo"
                  maxLength={1000}
                  defaultValue={record?.memo}
                />
              </Field>
            </>
          )}
          <div className="actions">
            <button className="button blue" disabled={a.busy}>
              {t("Yadda saxla")}
            </button>
            {p && (
              <button
                type="button"
                className="button"
                onClick={() => setRemove(true)}
              >
                <Trash2 />
                {t("Şagirdi sil")}
              </button>
            )}
          </div>
        </form>
      )}
    </Modal>
  );
}
function DeleteConfirm({
  confirm,
  close,
}: {
  confirm: () => void;
  close: () => void;
}) {
  const a = useApp();
  return (
    <>
      <p>{t("Bütün aylara aid qeydlər və ödənişlər də silinəcək.")}</p>
      <div className="actions">
        <button className="button" onClick={close}>
          {t("Geri")}
        </button>
        <button className="button dark" disabled={a.busy} onClick={confirm}>
          {t("Sil")}
        </button>
      </div>
    </>
  );
}

export function ClassJournal() {
  const a = useApp(),
    { groups = [], pupils = [], payments = [] } = a.state.journal || {};
  const [date, setDate] = useState(today),
    [active, setActive] = useState(""),
    [modal, setModal] = useState(""),
    [student, setStudent] = useState<Pupil>();
  const month = date.slice(0, 7),
    first = month + "-01",
    begin = shift(first, -((dayNumber(first) + 6) % 7));
  const next = shift(first, 31).slice(0, 7) + "-01",
    previous = shift(first, -1).slice(0, 7) + "-01";
  const agenda = groups
    .filter((g) => occurs(g, date))
    .sort((x, y) => x.clock.localeCompare(y.clock));
  const g =
    groups.find((x) => x.id === active) ||
    [...groups].reverse().find((x) => active === "new:" + x.title) ||
    agenda[0] ||
    groups[0];
  const ledger = new Map(
    payments.filter((p) => p.month === month).map((p) => [p.pupil, p]),
  );
  const rows = pupils
    .filter((p) => p.gid === g?.id && p.joined <= month)
    .map((p) => {
      const r = ledger.get(p.id),
        paid = r?.paid ?? 0,
        due = r?.due ?? g.fee;
      return { p, paid, due, left: Math.max(0, due - paid), memo: r?.memo };
    });
  function choose(d: string) {
    setDate(d);
    setActive("");
  }
  function close() {
    setModal("");
    setStudent(undefined);
  }
  const inTerm =
    g &&
    month >= g.starts.slice(0, 7) &&
    (!g.ends || month <= g.ends.slice(0, 7));
  return (
    <section className="jr">
      <div className="jr-top">
        <div>
          <h2>
            <BookOpen />
            {t("Qeyd dəftərim")}
          </h2>
          <p>
            <LockKeyhole />
            {t("Yalnız sən görürsən. Ödənişlər qeyd üçündür.")}
          </p>
        </div>
        <button className="button blue" onClick={() => setModal("create")}>
          <Plus />
          {t("Şəxsi qrup yarat")}
        </button>
      </div>
      <div className="jr-grid">
        <section className="jr-calendar">
          <div className="jr-line">
            <button
              aria-label={t("Əvvəlki ay")}
              className="iconbtn"
              onClick={() => {
                if (g) setActive(g.id);
                setDate(previous);
              }}
            >
              <ChevronLeft />
            </button>
            <strong>{monthName(month)}</strong>
            <button
              className="iconbtn"
              aria-label={t("Növbəti ay")}
              onClick={() => {
                if (g) setActive(g.id);
                setDate(next);
              }}
            >
              <ChevronRight />
            </button>
          </div>
          <div className="jr-dates">
            {week.map((n) => (
              <span key={n}>
                {siteLanguage === "az"
                  ? ["B", "B.e.", "Ç.a.", "Ç", "C.a.", "C", "Ş"][n]
                  : new Date(Date.UTC(2024, 0, n || 7)).toLocaleDateString(
                      siteLanguage,
                      { weekday: "short", timeZone: "UTC" },
                    )}
              </span>
            ))}
            {Array.from(
              {
                length:
                  Math.ceil(
                    (Date.parse(next) - Date.parse(begin)) / 604800000,
                  ) * 7,
              },
              (_, i) => shift(begin, i),
            ).map((d) => {
              const lessons = groups.filter((x) => occurs(x, d));
              return (
                <button
                  key={d}
                  aria-label={[d, ...lessons.map((x) => x.title)].join(" ")}
                  aria-pressed={date === d}
                  data-out={!d.startsWith(month)}
                  onClick={() => choose(d)}
                >
                  {Number(d.slice(-2))}
                  <i>
                    {lessons.slice(0, 3).map((x) => (
                      <b key={x.id} />
                    ))}
                  </i>
                </button>
              );
            })}
          </div>
          <div className="jr-line">
            <strong>
              <CalendarDays /> {date.split("-").reverse().join(".")}
            </strong>
            <button className="textbtn" onClick={() => choose(today())}>
              {t("Bu gün")}
            </button>
          </div>
          {agenda.map((x) => (
            <button
              key={x.id}
              className="jr-lesson"
              aria-pressed={g === x}
              onClick={() => setActive(x.id)}
            >
              <b>{x.clock}</b>
              {x.title}
            </button>
          ))}
          {!agenda.length && <p>{t("Bu günə dərs yazılmayıb.")}</p>}
        </section>
        <section className="jr-book">
          {!g ? (
            <div className="jr-empty">
              <Users />
              <h3>{t("İlk qrupunu əlavə et")}</h3>
              <p>
                {t(
                  "Dərs günlərini seç, şagirdlərini yaz və hər ayın ödənişlərini bir yerdə izlə.",
                )}
              </p>
              <button className="button" onClick={() => setModal("create")}>
                <Plus />
                {t("Qrup əlavə et")}
              </button>
            </div>
          ) : (
            <>
              <div className="jr-line">
                <select
                  aria-label={t("Şəxsi qruplar")}
                  value={g.id}
                  onChange={(e) => setActive(e.target.value)}
                >
                  {groups.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.title} · {x.clock}
                    </option>
                  ))}
                </select>
                <button
                  className="iconbtn"
                  aria-label={t("Qrupu redaktə et")}
                  onClick={() => setModal("edit")}
                >
                  <Pencil />
                </button>
                <button
                  className="iconbtn"
                  aria-label={t("Qrupu sil")}
                  onClick={() => setModal("delete")}
                >
                  <Trash2 />
                </button>
              </div>
              <p>
                {week
                  .filter((n) => g.weekdays.split(",").includes(String(n)))
                  .map((n) => t(days[n]))
                  .join(" · ")}{" "}
                · {g.clock}
              </p>
              {g.note && <p className="jr-note">{g.note}</p>}
              <h3>
                <Wallet />
                {monthName(month)}
              </h3>
              {!inTerm ? (
                <button className="button" onClick={() => setDate(g.starts)}>
                  {t("İlk dərsə keç")}
                </button>
              ) : (
                <>
                  <div className="jr-totals">
                    <span>
                      {t("Şagirdlər")}
                      <b>{rows.length}</b>
                    </span>
                    <span>
                      {t("Ödənilib")}
                      <b>{money(rows.reduce((n, r) => n + r.paid, 0))}</b>
                    </span>
                    <span>
                      {t("Qalıq")}
                      <b>{money(rows.reduce((n, r) => n + r.left, 0))}</b>
                    </span>
                  </div>
                  <div className="jr-line">
                    <strong>{t("Şagirdlər")}</strong>
                    <button
                      className="button"
                      onClick={() => setModal("pupil")}
                    >
                      <UserPlus />
                      {t("Şagird əlavə et")}
                    </button>
                  </div>
                  {!rows.length && <p>{t("Bu ay üçün şagird yoxdur.")}</p>}
                  {rows.map(({ p, due, paid, left, memo }) => (
                    <button
                      key={p.id}
                      className="jr-row"
                      onClick={() => {
                        setStudent(p);
                        setModal("pupil");
                      }}
                    >
                      <span>
                        <b>{p.name}</b>
                        {p.note && <small>{p.note}</small>}
                        {memo && <small>{memo}</small>}
                      </span>
                      <span>
                        {money(paid)} / {money(due)}
                        <small>
                          {left
                            ? t("Qalıq") + " " + money(left)
                            : paid > due
                              ? t("Artıq ödəniş") + " " + money(paid - due)
                              : t("Tam ödənilib")}
                        </small>
                      </span>
                      <Pencil />
                    </button>
                  ))}
                </>
              )}
            </>
          )}
        </section>
      </div>
      {(modal === "create" || modal === "edit") && (
        <GroupForm
          group={modal === "edit" ? g : undefined}
          date={date}
          close={close}
          done={(d, title) => {
            setDate(d);
            setActive(modal === "edit" ? g.id : "new:" + title);
            close();
          }}
        />
      )}
      {modal === "pupil" && g && (
        <PupilForm
          g={g}
          month={month}
          p={student}
          record={student ? ledger.get(student.id) : undefined}
          close={close}
        />
      )}
      {modal === "delete" && g && (
        <Modal title="Qrupu sil" close={close}>
          <p>{g.title}</p>
          <DeleteConfirm
            close={close}
            confirm={async () => {
              if (await a.act("journal", { kind: "deleteGroup", gid: g.id }))
                close();
            }}
          />
        </Modal>
      )}
    </section>
  );
}
