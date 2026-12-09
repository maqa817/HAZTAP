import { date, availability, t as tr } from "./i18n";
import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, MapPin, TrainFront } from "lucide-react";
import { money, nextSession, time, type Group } from "../shared/domain";
import { Link } from "./ui";
import "./notebook.css";
export function Notebook({
  groups,
  filters,
}: {
  groups: Group[];
  filters: Record<string, string>;
}) {
  const [index, setIndex] = useState(0),
    leaf = useRef<HTMLDivElement>(null),
    pen = useRef<HTMLDivElement>(null),
    sheetAnim = useRef<Animation | null>(null),
    penAnim = useRef<Animation | null>(null);
  const touchX = useRef<number | null>(null);
  const number = index % Math.max(groups.length, 1),
    g = groups[number],
    session = g && nextSession(g, filters);
  const turn = (delta: number, keyboard: boolean) => {
    setIndex((i) => (i + delta + groups.length) % groups.length);
    sheetAnim.current?.cancel();
    penAnim.current?.cancel();
    if (keyboard || matchMedia("(prefers-reduced-motion: reduce)").matches)
      return;
    sheetAnim.current =
      leaf.current?.animate(
        [
          { transform: "rotateY(-6deg)", opacity: 0.97 },
          { transform: "rotateY(-96deg)", opacity: 0.88, offset: 0.52 },
          { transform: "rotateY(-178deg)", opacity: 0 },
        ],
        {
          duration: 490,
          direction: delta > 0 ? "normal" : "reverse",
          easing: "cubic-bezier(.23,1,.32,1)",
        },
      ) || null;
    penAnim.current =
      pen.current?.animate(
        [
          { transform: "translate(0,0) rotate(-24deg)" },
          { transform: "translate(-14px,-9px) rotate(-19deg)", offset: 0.4 },
          { transform: "translate(0,0) rotate(-24deg)" },
        ],
        { duration: 480, easing: "ease-out" },
      ) || null;
  };
  return (
    <section
      className={
        g ? "notebook-hero studio-hero" : "notebook-hero studio-hero no-preview"
      }
    >
      <div className="notebook-copy">
        <div className="hero-loc">
          <TrainFront />
          {tr(" Bakı ")}
          <span />
          {tr(" Hazırlıq qrupları")}
        </div>
        <h1>
          {tr("Məhəllənin ")}
          <br />
          <em>{tr("dərs cədvəli")}</em>
        </h1>
        <p>
          {tr(
            "Metrodan dərsə qədər. Məhəlləndə müəllim tap, qrupları tanı, ilk dərsinin vaxtını seç.",
          )}
        </p>
        <div className="hero-actions">
          <a className="hero-jump" href="#axtaris">
            {tr("Cədvəli aç ")}
            <span aria-hidden="true">↓</span>
          </a>
          {groups.length > 0 && (
            <div className="page-controls">
              <button
                aria-label={tr("Əvvəlki səhifə")}
                disabled={groups.length < 2}
                onClick={(e) => turn(-1, e.detail === 0)}
              >
                <ArrowLeft />
              </button>
              <span>
                {number + 1} / {groups.length}
              </span>
              <button
                aria-label={tr("Növbəti səhifə")}
                disabled={groups.length < 2}
                onClick={(e) => turn(1, e.detail === 0)}
              >
                <ArrowRight />
              </button>
            </div>
          )}
        </div>
      </div>
      <div
        className="book-stage"
        onPointerMove={(e) => {
          if (
            e.pointerType !== "mouse" ||
            matchMedia("(prefers-reduced-motion: reduce)").matches
          )
            return;
          const s = e.currentTarget,
            rect = s.getBoundingClientRect();
          s.style.setProperty(
            "--ry",
            ((e.clientX - rect.left) / rect.width) * 14 - 7 + "deg",
          );
          s.style.setProperty(
            "--rx",
            7 - ((e.clientY - rect.top) / rect.height) * 14 + "deg",
          );
        }}
        onPointerLeave={(e) => {
          e.currentTarget.style.removeProperty("--rx");
          e.currentTarget.style.removeProperty("--ry");
        }}
        onTouchStart={(e) => {
          touchX.current = e.touches[0].clientX;
        }}
        onTouchEnd={(e) => {
          if (touchX.current !== null && groups.length > 1) {
            const dx = e.changedTouches[0].clientX - touchX.current;
            if (Math.abs(dx) > 60) turn(dx < 0 ? 1 : -1, false);
          }
          touchX.current = null;
        }}
      >
        <div aria-hidden="true" className="draft-ruler" />
        <div aria-hidden="true" className="desk-orbit" />
        <div aria-hidden="true" className="binder-clip" />
        <div className="book-object">
          <div className="book-binding" />
          <div className="book-stack" />
          <div className="book-spread">
            <div className="map-page">
              <div className="map-print">
                <div className="draft-figure" key={g?.id} aria-hidden="true">
                  <div className="construction-circle" />
                  <div className="construction-triangle" />
                  <div className="compass-arm" />
                  <i>A</i>
                  <b>B</b>
                  <span>C</span>
                </div>
              </div>
              <div className="paper-caption">
                <MapPin />
                {g?.area || tr("Bakı")}
              </div>
            </div>
            <div className="schedule-page">
              <span className="ribbon" />
              {g && session ? (
                <>
                  <small>
                    {date(session.at)} · {time(session.at)}
                  </small>
                  <strong>{tr(g.subject)}</strong>
                  <span>{g.person.name}</span>
                  <b>
                    {money(g.price)}
                    {tr(" / ay · ")}
                    {availability(g)}
                  </b>
                  <Link
                    className="paper-link"
                    to={"/qrup/" + g.id + "?ders=" + session.at}
                  >
                    {tr("Qrupa bax")}
                  </Link>
                </>
              ) : (
                <strong>{tr("Uyğun qrup yoxdur")}</strong>
              )}
            </div>
            <div ref={leaf} className="turn-leaf" aria-hidden="true" />
            <div className="book-seam" />
          </div>
        </div>
        <div className="fountain-pen" ref={pen} aria-hidden="true">
          <i />
          <b />
          <span />
        </div>
      </div>
    </section>
  );
}
