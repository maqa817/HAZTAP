import { createPortal } from "react-dom";
import { useEffect, useState, useRef } from "react";
import { MapPin, LocateFixed, ArrowRight, ChevronDown } from "lucide-react";
import type { Group } from "../shared/domain";
import { teacherPath } from "../shared/domain";
import { metroStations, stationPoints } from "../shared/metro";
import { Link, Modal } from "./ui";
import { t as tr } from "./i18n";
import "leaflet/dist/leaflet.css";

type Point = [number, number];
const point = (key: string): Point =>
  stationPoints[key] || (key.split(",").map(Number) as Point);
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
  profile = false,
}: {
  groups: Group[];
  expanded?: boolean;
  profile?: boolean;
}) {
  const [open, toggle] = useState(expanded),
    [origin, locate] = useState<Point | null>(null),
    [station, setStation] = useState(""),
    [selected, select] = useState(""),
    [message, say] = useState(""),
    [loading, wait] = useState(false),
    [offline, unavailable] = useState(false);
  const holder = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (expanded && !profile)
      holder.current?.closest("section")?.scrollIntoView({ block: "start" });
  }, [expanded, profile]);
  const locations = new Map<string, Group[]>();
  for (const g of groups) {
    if (g.format !== "Əyani" || g.status !== "active") continue;
    const n = g.location
      ? [g.location.lat, g.location.lng].join(",")
      : area(g.area);
    if (!n) continue;
    const list = locations.get(n) || [];
    if (!list.some((x) => x.teacher === g.teacher)) list.push(g);
    locations.set(n, list);
  }
  const pins = [...locations].map(([name, items]) => ({
    name,
    n: items.length,
    label: items[0].location ? items[0].area : name,
    exact: !!items[0].location,
  }));
  const key = JSON.stringify([pins,groups.map(g=>g.id)]);
  const here = station ? stationPoints[station] : origin;
  const current = selected && locations.has(selected) ? selected : "";
  const sorted = [...locations.entries()]
    .flatMap(([name, items]) =>
      items.map((g) => ({
        name,
        g,
        km: here ? distance(here, point(name)) : 0,
      })),
    )
    .sort((a, b) => a.km - b.km);
  const seen = new Set<string>();
  const people = sorted.filter(({ name, g }) => {
    if (current) return name === current;
    if (profile) return true;
    if (seen.has(g.teacher)) return false;
    seen.add(g.teacher);
    return true;
  });
  const [pinList,showPin]=useState(""); const [route, setRoute] = useState<Group | null>(null);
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
          maxZoom: 19,
          minZoom: 2,
        });
        L.control.attribution({ prefix: false }).addTo(map);
        const tile = L.tileLayer(
          "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
          {
            maxZoom: 19,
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
        const points = pins.map((p) => point(p.name));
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
          const label = pin.label + " · " + locations.get(pin.name)!.map(g=>g.person.name).join(", ");
          const marker = L.marker(point(pin.name), {
            title: label,
            ...(here && distance(here, point(pin.name)) < 0.7
              ? { riseOnHover: true }
              : {}),
            alt: label,
            icon: L.divIcon({
              className:
                "map-count" +
                (pin.exact ? " exact" : "") +
                (pin.name === current ? " picked" : ""),
              html: String(pin.n),
              iconSize: [36, 36],
              iconAnchor: [18, 18],
            }),
          }).addTo(map);
          marker.on("click", () => {
            select(pin.name);
            showPin(pin.name);
            expand(false);
          });
          const tip = document.createElement("span");
          tip.textContent =
            label;
          marker.bindTooltip(tip, { direction: "top" });
        }
        map.fitBounds(L.latLngBounds(points), {
          padding: [34, 54],
          maxZoom: pins.length === 1 && pins[0].exact ? 17 : 14,
        });
        if (current)
          map.setView(point(current), current.includes(",") ? 17 : 14);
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
      { timeout: 9000, enableHighAccuracy: true, maximumAge: 15000 },
    );
  }
  if (!pins.length) return null;
  return (
    <section className={"nearby" + (open ? " expanded" : "")}>
      {pinList && locations.has(pinList) && createPortal(<Modal title={locations.get(pinList)![0].area} close={()=>showPin("")} className="route-dialog"><div className="directions">
{locations.get(pinList)!.map(g=><Link key={g.teacher} to={teacherPath(g.teacher)+"?from=teachers"}><span><strong>{g.person.name}</strong><small>{g.subject} · {groups.filter(x=>x.teacher===g.teacher && x.area===g.area).map(x=>x.time).join(" / ")}</small></span><ArrowRight/></Link>)}
<button type="button" className="textbtn" onClick={()=>{setRoute(locations.get(pinList)![0]);showPin("")}}><MapPin/> Metroya yol tarifi</button></div></Modal>,document.body)}
{route && <Directions g={route} close={() => setRoute(null)} />}
      <button
        className="nearby-heading"
        aria-expanded={open}
        onClick={() => toggle(!open)}
      >
        <MapPin />
        <span>{tr(profile ? "Dərs yerləri" : "Yaxınımdakı müəllimlər")}</span>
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
                "Qızılı nöqtə dərs yerini, mavi nöqtə yaxın metronu göstərir. Məsafə düz xətt üzrədir.",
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
                <button
                  type="button"
                  className="textbtn"
                  onClick={() => setRoute(locations.get(current)![0])}
                >
                  {tr("Yol tarifi")} ↗
                </button>
              )}
              {current && (
                <button className="textbtn" onClick={() => select("")}>
                  {locations.get(current)?.[0].area} ×
                </button>
              )}
              {people
                .slice(0, more ? people.length : 4)
                .map(({ g, km, name }) => (
                  <Link
                    key={g.teacher + name}
                    to={
                      profile
                        ? "/qrup/" + g.id
                        : teacherPath(g.teacher) + "?from=teachers"
                    }
                  >
                    <div>
                      <strong>{profile ? g.area : g.person.name}</strong>
                      <small>
                        {tr(g.subject)} ·{" "}
                        {g.location
                          ? tr("Dərs yeri") + " · " + g.area
                          : tr("Metro") + " · " + name}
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

type Pin = { lat: number; lng: number };
function destination(g: Group) {
  const station = area(g.area);
  return g.location
    ? [g.location.lat, g.location.lng]
    : station ? stationPoints[station] : undefined;
}
function Directions({ g, close }: { g: Group; close: () => void }) {
  const [copied, copy] = useState(false);
  const dest = destination(g)!.join(",");
  const links = [
    [
      "Google Maps",
      "https://www.google.com/maps/dir/?api=1&destination=" + dest,
    ],
    ["Apple Maps", "https://maps.apple.com/?daddr=" + dest],
    ["Waze", "https://www.waze.com/ul?ll=" + dest + "&navigate=yes"],
    ...(/Android/i.test(navigator.userAgent)
      ? [[tr("Digər xəritə tətbiqləri"), "geo:" + dest + "?q=" + dest]]
      : []),
  ];
  return createPortal(
    <Modal title="Yol tarifi" close={close} className="route-dialog">
      <div className="directions">
        <strong>
          <MapPin /> {g.location ? g.area : area(g.area)}
        </strong>
        <p>
          {tr(
            g.location
              ? "Müəllimin seçdiyi dərs yeri"
              : "Marşrut yaxın metroya aparır. Dəqiq dərs yeri qeyd edilməyib.",
          )}
        </p>
        {links.map(([name, url]) => (
          <a
            key={name}
            href={url}
            target={url.startsWith("geo:") ? "_self" : "_blank"}
            rel="noreferrer"
          >
            {name}
            <ArrowRight />
          </a>
        ))}
        <button
          type="button"
          className="textbtn"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(dest);
              copy(true);
            } catch {
              window.prompt(tr("Koordinatları kopyala"), dest);
            }
          }}
        >
          {tr(copied ? "Kopyalandı" : "Koordinatları kopyala")}
        </button>
        <small>{dest}</small>
      </div>
    </Modal>,
    document.body,
  );
}
export function LessonPlace({ g }: { g: Group }) {
  const [show, setShow] = useState(false);
  if (g.format !== "Əyani") return <>{tr("Onlayn")}</>;
  if (!destination(g)) return <>{g.area}</>;
  return (
    <>
      <button
        type="button"
        className="route-link"
        onClick={() => setShow(true)}
      >
        {g.area} · {tr(g.location ? "Yol tarifi" : "Metro (təxmini)")} ↗
      </button>
      {show && <Directions g={g} close={() => setShow(false)} />}
    </>
  );
}
export function PlacePicker({
  area: district,
  pin,
  onChange,
}: {
  area: string;
  pin: Pin | null;
  onChange: (v: Pin | null) => void;
}) {
  const [open, setOpen] = useState(!!pin),
    [error, setError] = useState(false);
  const holder = useRef<HTMLDivElement>(null);
  const lastPin = useRef(pin);
  lastPin.current = pin;
  useEffect(() => {
    if (!open || !holder.current) return;
    const el = holder.current,
      center = lastPin.current;
    let alive = true,
      dispose = () => {};
    import("leaflet")
      .then((L) => {
        if (!alive) return;
        const station = area(district);
        const map = L.map(el, { scrollWheelZoom: false }).setView(
          center || (station ? stationPoints[station] : [40.39, 49.85]),
          center ? 17 : station ? 15 : 12,
        );
        dispose = () => {
          map.remove();
        };
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          attribution:
            '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        })
          .addTo(map)
          .on("tileerror", () => setError(true))
          .on("tileload", () => setError(false));
        let marker: import("leaflet").Marker | undefined;
        const place = (p: Pin) => {
          if (marker) marker.setLatLng(p);
          else
            marker = L.marker(p, {
              draggable: true,
              icon: L.divIcon({
                className: "lesson-dot",
                iconSize: [22, 22],
                iconAnchor: [11, 11],
              }),
            })
              .addTo(map)
              .on("dragend", () => save(marker!.getLatLng()));
        };
        function save(p: Pin) {
          const v = { lat: +p.lat.toFixed(6), lng: +p.lng.toFixed(6) };
          place(v);
          onChange(v);
        }
        if (center) place(center);
        map.on("click", (e) => save(e.latlng.wrap()));
      })
      .catch(() => setError(true));
    return () => {
      alive = false;
      dispose();
    };
  }, [open, district, onChange]);
  return (
    <div className="lesson-picker">
      <button
        type="button"
        className="textbtn"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <MapPin />
        {tr(open ? "Xəritəni bağla" : "Dərs yerini xəritədə göstər")}
      </button>
      {open && (
        <>
          <p>
            {tr(
              "Xəritədə seçdiyin nöqtə hamıya görünəcək. Dəyişmək üçün nöqtəni sürüşdür.",
            )}
          </p>
          <div ref={holder} className="lesson-map" />
          {error && <small>{tr("Xəritə yüklənmədi.")}</small>}
        </>
      )}
      {pin && (
        <button
          type="button"
          className="textbtn"
          onClick={() => onChange(null)}
        >
          {pin.lat}, {pin.lng} × {tr("Sil")}
        </button>
      )}
    </div>
  );
}
