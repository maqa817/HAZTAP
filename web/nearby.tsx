import { useEffect, useState, useRef } from "react";
import { MapPin, LocateFixed, ArrowRight, ChevronDown } from "lucide-react";
import type { Group } from "../shared/domain";
import { teacherPath } from "../shared/domain";
import { metroStations, stationPoints } from "../shared/metro";
import { Link } from "./ui";
import { t as tr } from "./i18n";
import "leaflet/dist/leaflet.css";

type Point = [number, number];
function area(raw: string) {
  const clean = raw
    .toLocaleLowerCase("az")
    .replace(/nəriman nərimanov/g, "nərimanov");
  return metroStations.find((n) => clean.includes(n.toLocaleLowerCase("az")));
}
function distance(a: Point, b: Point) {
  const r = Math.PI / 180;
  const h =
    Math.sin(((a[0] - b[0]) * r) / 2) ** 2 +
    Math.cos(a[0] * r) *
      Math.cos(b[0] * r) *
      Math.sin(((a[1] - b[1]) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, h)));
}
export function Nearby({
  groups,
  expanded = false,
}: {
  groups: Group[];
  expanded?: boolean;
}) {
  const [open, toggle] = useState(expanded),
    [origin, locate] = useState<Point | null>(null),
    [station, setStation] = useState(""),
    [selected, select] = useState(""),
    [message, say] = useState(""),
    [loading, wait] = useState(false),
    [offline, unavailable] = useState(false);
  const holder = useRef<HTMLDivElement>(null);
  const locations = new Map<string, Group[]>();
  for (const g of groups) {
    if (g.format !== "Əyani" || g.status !== "active") continue;
    const n = area(g.area);
    if (!n) continue;
    const list = locations.get(n) || [];
    if (!list.some((x) => x.teacher === g.teacher)) list.push(g);
    locations.set(n, list);
  }
  const pins = [...locations].map(([name, items]) => ({
    name,
    n: items.length,
  }));
  const key = JSON.stringify(pins);
  const here = station ? stationPoints[station] : origin;
  const current = selected && locations.has(selected) ? selected : "";
  const sorted = [...locations.entries()]
    .flatMap(([name, items]) =>
      items.map((g) => ({
        name,
        g,
        km: here ? distance(here, stationPoints[name]) : 0,
      })),
    )
    .sort((a, b) => a.km - b.km);
  const seen = new Set<string>();
  const people = sorted.filter(({ name, g }) => {
    if (current) return name === current;
    if (seen.has(g.teacher)) return false;
    seen.add(g.teacher);
    return true;
  });
  const [more, expand] = useState(false);
  useEffect(() => {
    if (!open || !holder.current || key === "[]") return;
    let alive = true,
      dispose = () => {};
    const el = holder.current;
    unavailable(false);
    import("leaflet")
      .then((L) => {
        if (!alive) return;
        const map = L.map(el, {
          scrollWheelZoom: false,
          zoomControl: true,
          attributionControl: false,
          maxZoom: 17,
          minZoom: 9,
        });
        L.control.attribution({ prefix: false }).addTo(map);
        const tile = L.tileLayer(
          "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
          {
            maxZoom: 18,
            attribution:
              '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>',
          },
        ).addTo(map);
        let loaded = false;
        tile.on("tileload", () => {
          loaded = true;
          if (alive) unavailable(false);
        });
        tile.on("tileerror", () => {
          if (alive && !loaded) unavailable(true);
        });
        const points = pins.map((p) => stationPoints[p.name]);
        if (here && points.some((p) => distance(here, p) < 30)) {
          points.push(here);
          const halo = map.createPane("position");
          halo.style.zIndex = "625";
          halo.style.pointerEvents = "none";
          L.circleMarker(here, {
            pane: "position",
            interactive: false,
            color: "#fff",
            fillColor: "#1267dc",
            radius: 7,
            weight: 3,
            fillOpacity: 1,
          })
            .addTo(map)
            .bindTooltip(tr("Başlanğıc nöqtəsi"), {
              permanent: true,
              direction: "top",
              offset: [0, -12],
            });
        }
        for (const pin of pins) {
          const label = pin.name + " · " + pin.n;
          const marker = L.marker(stationPoints[pin.name], {
            title: label,
            ...(here && distance(here, stationPoints[pin.name]) < 0.7
              ? { riseOnHover: true }
              : {}),
            alt: label,
            icon: L.divIcon({
              className: "map-count" + (pin.name === current ? " picked" : ""),
              html: String(pin.n),
              iconSize: [36, 36],
              iconAnchor:
                here && distance(here, stationPoints[pin.name]) < 0.7
                  ? [18, -12]
                  : [18, 18],
            }),
          }).addTo(map);
          marker.on("click", () => {
            select(pin.name === current ? "" : pin.name);
            expand(false);
          });
          marker.bindTooltip(pin.name, { direction: "top" });
        }
        map.fitBounds(L.latLngBounds(points), {
          padding: [34, 54],
          maxZoom: 14,
        });
        if (current) map.setView(stationPoints[current], 14);
        const observer = new ResizeObserver(() => map.invalidateSize());
        observer.observe(el);
        dispose = () => {
          observer.disconnect();
          map.remove();
        };
      })
      .catch(() => unavailable(true));
    return () => {
      alive = false;
      dispose();
    };
  }, [open, key, here, current]);
  function request() {
    if (!navigator.geolocation) {
      say("Mövqe alınmadı. Metro stansiyası seç.");
      return;
    }
    wait(true);
    say("");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setStation("");
        locate([p.coords.latitude, p.coords.longitude]);
        select("");
        wait(false);
        expand(false);
      },
      () => {
        wait(false);
        say("Mövqe alınmadı. Metro stansiyası seç.");
      },
      { timeout: 9000, maximumAge: 120000 },
    );
  }
  if (!pins.length) return null;
  return (
    <section className={"nearby" + (open ? " expanded" : "")}>
      <button
        className="nearby-heading"
        aria-expanded={open}
        onClick={() => toggle(!open)}
      >
        <MapPin />
        <span>{tr("Yaxınımdakı müəllimlər")}</span>
        <small>{tr(open ? "Xəritəni bağla" : "Xəritəni aç")}</small>
        <ChevronDown />
      </button>
      {open && (
        <>
          <div className="map-controls">
            <button
              className="button blue"
              disabled={loading}
              onClick={request}
            >
              <LocateFixed />
              {tr(loading ? "Axtarılır…" : "Mövqeyimi tap")}
            </button>
            <select
              aria-label={tr("Metro seç")}
              value={station}
              disabled={loading}
              onChange={(e) => {
                setStation(e.target.value);
                locate(null);
                say("");
                select("");
                expand(false);
              }}
            >
              <option value="">{tr("Metro seç")}</option>
              {metroStations.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
            {(here || current) && (
              <button
                className="textbtn"
                onClick={() => {
                  setStation("");
                  locate(null);
                  select("");
                  say("");
                }}
              >
                {tr("Təmizlə")}
              </button>
            )}
          </div>
          <p role="status">
            {tr(
              message ||
                "Məsafə dərsə yaxın metroya qədər təxminidir. Dəqiq ünvan göstərilmir.",
            )}
          </p>
          <div className="map-layout">
            <div className="map-wrap">
              <div
                ref={holder}
                className="station-map"
                aria-label={tr("Müəllim xəritəsi")}
                role="region"
              />
              {offline && (
                <p className="map-offline">
                  {tr("Xəritə yüklənmədi. Siyahıdan seçim et.")}
                </p>
              )}
            </div>
            <div className="map-list">
              {current && (
                <button className="textbtn" onClick={() => select("")}>
                  {current} ×
                </button>
              )}
              {people
                .slice(0, more ? people.length : 4)
                .map(({ g, km, name }) => (
                  <Link
                    key={g.teacher}
                    to={teacherPath(g.teacher) + "?from=teachers"}
                  >
                    <div>
                      <strong>{g.person.name}</strong>
                      <small>
                        {tr(g.subject)} · {name}
                      </small>
                    </div>
                    {here && <b>≈ {km.toFixed(1)} km</b>}
                    <ArrowRight />
                  </Link>
                ))}
              {people.length > 4 && (
                <button className="textbtn" onClick={() => expand(!more)}>
                  {tr(more ? "Daha az göstər" : "Hamısını göstər")}
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
