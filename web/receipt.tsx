import { when, t as tr } from "./i18n";
import { X } from "lucide-react";
import { money, type Booking } from "../shared/domain";
export function Receipt({
  booking: b,
  close,
}: {
  booking: Booking;
  close: () => void;
}) {
  return (
    <section
      aria-label={tr("Göndərilmiş sorğunun qəbzi")}
      className="booking-receipt"
    >
      <div className="receipt-mark" aria-hidden="true">
        <svg viewBox="0 0 56 60">
          <path
            className="paper-outline"
            d="M8 4h31l9 9v42l-5-2-5 2-5-2-5 2-5-2-5 2-5-2-5 2z"
          />
          <path
            d="M38 4v11h10M17 21h17M17 27h10"
            stroke="#8999a6"
            fill="none"
            strokeWidth="2"
          />
          <path className="ink-check" d="m18 37 8 7 14-20" />
        </svg>
      </div>
      <div>
        <small>
          {tr("Rezervasiya № ")}
          {b.id} · {b.studentName}
        </small>
        <h2>{tr("Sorğunuz göndərildi")}</h2>
        <p>
          {b.teacherName} · {when(b.agreedAt)} · {money(b.price)}
          {tr(" / ay")}
        </p>
        <small>
          {tr("Müəllimin cavabı üçün son vaxt · ")}
          {when(b.expires)}
        </small>
      </div>
      <button
        aria-label={tr("Qəbzi bağla")}
        className="iconbtn"
        onClick={close}
      >
        <X />
      </button>
    </section>
  );
}
