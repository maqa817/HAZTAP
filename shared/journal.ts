import {
  compareRows,
  nextSession,
  when,
  type Group,
  type State,
} from "./domain";

export function comparison(groups: Group[], filters: Record<string, string>) {
  const columns = groups.map((g) => compareRows(g, nextSession(g, filters)));
  return (columns[0] || []).map(([label], index) => {
    const values = columns.map((column) => column[index][1]);
    return { label, values, different: new Set(values).size > 1 };
  });
}

export function agenda(state: State) {
  const pending = state.bookings
    .filter((b) => b.status === "pending")
    .sort((a, b) => a.expires - b.expires);
  if (state.me?.role === "operator") {
    const issues = state.issues.filter((i) => i.status === "open").length;
    return {
      title: "Yoxlama dəftəri",
      text: issues
        ? `${issues} açıq müraciət var. Yoxlama növbəsində səbəbi və əlaqəli rezervasiyanı görə bilərsiniz.`
        : "Hazırda açıq müraciət yoxdur.",
      tab: "queue",
    };
  }
  if (state.me?.role === "teacher") {
    if (pending.length)
      return {
        title: "İlk cavabı gözləyən şagird",
        text: `${pending[0].studentName} · ${pending[0].title} · Son cavab vaxtı ${when(pending[0].expires)}`,
        tab: "bookings",
      };
    const next = state.groups
      .filter((g) => g.teacher === state.me?.id && g.status === "active")
      .flatMap((g) =>
        g.sessions.filter((s) => s.at >= Date.now()).map((s) => ({ g, s })),
      )
      .sort((a, b) => a.s.at - b.s.at)[0];
    return {
      title: "Dərs planım",
      text: next
        ? `${when(next.s.at)} · ${next.g.title} · ${next.g.area}`
        : "Qrupun günlərini və saatını seçəndə növbəti dərs burada görünəcək.",
      tab: "groups",
    };
  }
  const next = state.bookings
    .filter((b) => b.status === "confirmed")
    .flatMap((b) =>
      [
        { at: b.agreedAt, attendance: b.attendance },
        ...(b.second ? [b.second] : []),
      ]
        .filter((s) => s.attendance === "unknown" && s.at >= Date.now())
        .map((s) => ({ at: s.at, booking: b })),
    )
    .sort((a, b) => a.at - b.at)[0];
  if (next)
    return {
      title: "Qarşıdakı dərsim",
      text: `${when(next.at)} · ${next.booking.teacherName} · ${next.booking.area}`,
      tab: "bookings",
    };
  const proposed = state.bookings.find(
    (b) => b.status === "alternative" && b.proposedAt,
  );
  if (proposed)
    return {
      title: "Yeni vaxt təklifi",
      text: `${proposed.teacherName} dərsi ${when(proposed.proposedAt!)} vaxtında keçirməyi təklif edir.`,
      tab: "bookings",
    };
  return pending.length
    ? {
        title: "Cavab gözləyirəm",
        text: `${pending[0].teacherName} · Son cavab vaxtı ${when(pending[0].expires)}`,
        tab: "bookings",
      }
    : {
        title: "Həftəlik dərs planım",
        text: "Növbəti dərs üçün cədvəldən bir qrup və sənə uyğun vaxt seç.",
        tab: "search",
      };
}

export const exercises: Record<string, { question: string; answer: string }> = {
  Riyaziyyat: {
    question:
      "Qatarda 24 sərnişin var. Növbəti dayanacaqda 6 nəfər düşür, 9 nəfər minir. Sərnişin sayı neçə faiz artır?",
    answer:
      "12,5 %. Sərnişin sayı 24-dən 27-yə qalxır. Artımı başlanğıc sayına bölürük: 3 ÷ 24 × 100 = 12,5.",
  },
  "Azərbaycan dili": {
    question:
      "“Dərsdən sonra kitabxanaya getdim” cümləsində hansı söz “haraya?” sualına cavab verir?",
    answer:
      "“Kitabxanaya”. Sözün sonundakı yönlük hal şəkilçisi hərəkətin istiqamətini bildirir.",
  },
};
