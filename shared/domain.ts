export type Role = "family" | "teacher" | "operator";
export type Person = {
  sample?: boolean;
  workplace?: string;
  reviewStatus?: "approved" | "pending" | "changes";
  reviewNote?: string;
  sectors?: string[];
  theme?: string;
  vip?: boolean;
  id: string;
  name: string;
  intro: string;
  method: string;
  experience: number;
  credential: string;
};
export const entryLabels = {
  achievement: "Nailiyyət",
  certificate: "Sertifikat",
  outcome: "Şagird uğuru",
  note: "Məlumat",
  social: "Sosial profil",
  photo: "Profil şəkli",
};
export type EntryKind = keyof typeof entryLabels;
export type PortfolioEntry = {
  id: string;
  kind: EntryKind;
  title: string;
  body: string;
  url: string;
  gid: number | null;
  created: number;
  mime: string;
};
export type TeacherPage = Person & { subject?: string; entries: PortfolioEntry[] };
export const teacherPath = (id: string) => "/muellim/" + encodeURIComponent(id);
export const mediaPath = (id: string) =>
  "/api/portfolio-media/" + encodeURIComponent(id);
export type Session = { id: number; at: number };
export type Group = {
  location?: {lat:number;lng:number};
  vip?: boolean;
  id: number;
  teacher: string;
  person: Person;
  title: string;
  subject: string;
  grade: number;
  language: string;
  area: string;
  level: string;
  goal: string;
  format: string;
  kind: string;
  price: number;
  lessons: number;
  duration: number;
  days: string;
  time: string;
  capacity: number;
  free: number;
  trial: number;
  checked: number;
  stale: boolean;
  status: string;
  sessions: Session[];
};
export type Booking = {
  id: number;
  student: number;
  studentName: string;
  gid: number;
  sid: number;
  teacher: string;
  teacherName: string;
  title: string;
  area: string;
  status: string;
  expires: number;
  agreedAt: number;
  proposedAt?: number;
  price: number;
  duration: number;
  lessons: number;
  trial: number;
  attendance: string;
  enrollment: string;
  payment: string;
  meeting?: string;
  contact?: string;
  reason: string;
  second?: { at: number; sid: number; attendance: string };
};
export type Fee = {
  id: number;
  booking: number;
  teacherName: string;
  studentName: string;
  title: string;
  price: number;
  amount: number;
  collected: number;
  refund: number;
  due: number;
};
export type JournalGroup = {id:string;title:string;starts:string;ends:string;clock:string;weekdays:string;fee:number;note:string};
export type JournalPupil = {id:string;gid:string;name:string;joined:string;note:string};
export type JournalPayment = {pupil:string;month:string;due:number;paid:number;memo:string};
export type State = {
  journal?: {groups:JournalGroup[];pupils:JournalPupil[];payments:JournalPayment[]};
  teachers: TeacherPage[];
  groups: Group[];
  profile?: Person;
  me: {
    demo: boolean;
    kind: string;
    email?: string;
    id: string;
    role: Role;
    name: string;
    code: string;
    referrer: string | null;
  } | null;
  students: {
    id: number;
    name: string;
    grade?: number;
    subject?: string;
    area?: string;
    goal?: string;
  }[];
  bookings: Booking[];
  fees: Fee[];
  issues: {
    id: number;
    gid: number;
    booking: number;
    note: string;
    status: string;
    resolution: string;
  }[];
  reviews: {
    id: string;
    name: string;
    credential: string;
    document: string;
    files: { kind: string; filename: string }[];
  }[];
  events: { actorRole:string; actorName:string; detail:string; id: number; event: string; reference: string; at: number }[];
  referrals: { id: number; status: string }[];
};
export const days = [
  "Bazar",
  "Bazar ertəsi",
  "Çərşənbə axşamı",
  "Çərşənbə",
  "Cümə axşamı",
  "Cümə",
  "Şənbə",
];
export const months = [
  "yanvar",
  "fevral",
  "mart",
  "aprel",
  "may",
  "iyun",
  "iyul",
  "avqust",
  "sentyabr",
  "oktyabr",
  "noyabr",
  "dekabr",
];
export const local = (at: number) => new Date(at + 14400000);
export function date(at: number) {
  const d = local(at);
  return d.getUTCDate() + " " + months[d.getUTCMonth()];
}
export const time = (at: number) => local(at).toISOString().slice(11, 16);
export const when = (at: number) => date(at) + ", " + time(at);
export const money = (v: number) => String(v / 100).replace(".", ",") + " ₼";
export const schedule = (g: Group) =>
  g.days
    .split(",")
    .map((d) => days[+d])
    .join(", ");
export const trial = (n: number) =>
  n ? n + " pulsuz sınaq dərsi" : "Sınaq dərsi yoxdur";
export const availability = (g: Group) =>
  g.stale
    ? "Yenilənməlidir"
    : !g.free
      ? "Yer yoxdur"
      : g.free === 1
        ? "Son 1 yer"
        : g.free + " boş yer";
export const credentials: Record<string, string> = {
  none: "Sənəd təqdim edilməyib",
  submitted: "Sənəd təqdim edilib",
  reviewed: "Operator sənədə baxıb",
  independent: "Sənəd müstəqil təsdiqlənib",
};
export const statuses: Record<string, string> = {
  pending: "Müəllimin cavabı gözlənilir",
  alternative: "Başqa vaxt təklif edilib",
  confirmed: "Yer təsdiqlənib",
  cancelled: "Ləğv edilib",
  expired: "Cavab müddəti bitib",
  declined: "Qəbul edilməyib",
  transferred: "Başqa qrupa keçirilib",
  unknown: "İştirak qeyd edilməyib",
  attended: "İştirak edib",
  missed: "İştirak etməyib",
  continuing: "Ailə davam edir",
  stopped: "Davam etmir",
  active: "Açıq",
  closed: "Bağlı",
  paused: "Fasilədə",
  review: "Yoxlamadadır",
  partial: "Qismən qaytarılıb",
  reversed: "Geri qaytarılıb",
  carried: "Ödəniş köçürülüb",
};
export const demoAccounts = [
  ["family", "Ailə"],
  ["family2", "İkinci ailə"],
  ["t1", "Müəllim · Nigar Məmmədova"],
  ["t2", "Müəllim · Rauf Əliyev"],
  ["t3", "Müəllim · Aysel Qasımova"],
  ["operator", "Operator"],
];
export const initialFilters: Record<string, string> = {};
export function nextSession(g: Group, f: Record<string, string>) {
  return g.sessions.find(
    (s) =>
      (!f.date || local(s.at).toISOString().slice(0, 10) === f.date) &&
      (!f.day || local(s.at).getUTCDay() === Number(f.day)) &&
      (!f.after || time(s.at) >= f.after),
  );
}
export function search(groups: Group[], f: Record<string, string>) {
  return groups
    .filter(
      (g) =>
        g.status === "active" &&
        [
          "grade",
          "subject",
          "area",
          "language",
          "format",
          "kind",
          "level",
          "goal",
        ].every((k) => !f[k] || String(g[k as keyof Group]) === f[k]) &&
        (!f.budget || g.price <= Number(f.budget) * 100) &&
        (!f.trial || g.trial > 0) &&
        (!f.open || (g.free > 0 && !g.stale)) &&
        nextSession(g, f),
    )
    .sort(
      (a, b) =>
        Number(!!b.vip) - Number(!!a.vip) ||
        (f.sort === "recent"
          ? b.checked - a.checked
          : nextSession(a, f)!.at - nextSession(b, f)!.at || a.id - b.id),
    );
}
let getWebToken: (() => Promise<string | undefined>) | undefined;
export function setWebTokenProvider(
  provider: () => Promise<string | undefined>,
) {
  getWebToken = provider;
}
export async function activityFile(account: string) {
  const token=await getWebToken?.();
  const res=await fetch("/api/activity-export?account="+encodeURIComponent(account),{headers:token?{Authorization:"Bearer "+token}:{}});
  if(!res.ok) throw Error("Faylı yükləmək mümkün olmadı.");
  return res.blob();
}
export async function privateDocument(teacher: string, kind: string) {
  const token = await getWebToken?.();
  const response = await fetch(`/api/document/${encodeURIComponent(teacher)}/${encodeURIComponent(kind)}`, {
    headers: token ? { Authorization: "Bearer " + token } : {},
  });
  if (!response.ok) throw Error("Sənədi yükləmək mümkün olmadı.");
  return response.blob();
}
export async function api<T>(
  base: string,
  path: string,
  body?: Record<string, unknown>,
  token?: string | null,
): Promise<T> {
  // Explicit null requests the public view without the saved web session.
  if (!base && token !== null && !token && getWebToken) token = await getWebToken();
  let res: Response;
  try {
    res = await fetch(base + "/api/" + path, {
      method: body ? "POST" : "GET",
      ...(token === null ? { credentials: "omit" as const } : {}),
        keepalive: path === "activity",
      headers: {
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      ...(path === "activity" ? { keepalive: true } : {}),
    });
  } catch {
    throw Error("Bağlantı alınmadı. İnterneti yoxlayıb yenidən cəhd edin.");
  }
  const data = await res.json();
  if (!res.ok)
    throw Object.assign(Error(data.error || "Sorğu alınmadı."), {
      status: res.status,
    });
  return data;
}
