import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AppState,
  BackHandler,
  Image,
  KeyboardAvoidingView,
  Linking,
  Platform,
  RefreshControl,
  ScrollView,
  Share,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { s } from "./styles";
import { Btn, Box, Choice, Label, Title } from "./ui";
import { GroupForm } from "./GroupForm";
import { TeacherScreen, NativePortfolioEditor } from "./TeacherPage";
import { AccountForm } from "./AccountForm";
import {
  createFirebaseSession,
  nativeAuthError,
  type FirebaseConfig,
} from "./firebase-auth";
import * as SecureStore from "expo-secure-store";
import {
  api,
  availability,
  days,
  credentials,
  demoAccounts,
  initialFilters,
  money,
  nextSession,
  schedule,
  search,
  statuses,
  trial,
  when,
  type Booking,
  type Group,
  type State,
} from "../shared/domain";
import { agenda, comparison, exercises } from "../shared/journal";
const base = (
  process.env.EXPO_PUBLIC_API_URL || "https://haztap-production.up.railway.app"
).replace(/\/+$/, "");

type Screen = {
  name: "list" | "group" | "compare" | "desk" | "account" | "teacher";
  teacherId?: string;
  gid?: number;
};
function Scene({ name }: { name: "street" | "lesson" | "planner" }) {
  return (
    <View
      accessible={false}
      style={{ height: 12, flexDirection: "row", gap: 4 }}
    >
      {(name === "street"
        ? ["#25378d", "#e6aa73", "#2d535f"]
        : name === "lesson"
          ? ["#ac4a31", "#eac891", "#243961"]
          : ["#375848", "#cad3a1", "#e4a465"]
      ).map((backgroundColor, i) => (
        <View
          key={backgroundColor}
          style={{ backgroundColor, flex: i + 1, borderRadius: 3 }}
        />
      ))}
    </View>
  );
}
function Exercise({ subject }: { subject: string }) {
  const [shown, setShown] = useState(false);
  const exercise = exercises[subject];
  if (!exercise) return null;
  return (
    <Box>
      <Text style={s.kicker}>HAZTAP · {subject}</Text>
      <Label>Bir dəqiqəlik məşq</Label>
      <Text style={s.body}>{exercise.question}</Text>
      <Btn onPress={() => setShown(!shown)}>
        {shown ? "Həlli gizlət" : "Həllinə bax"}
      </Btn>
      {shown && <Text style={s.body}>{exercise.answer}</Text>}
    </Box>
  );
}
function NativeApp() {
  const [diffOnly, setDiffOnly] = useState(false);
  const [data, setData] = useState<State | null>(null),
    [token, setToken] = useState(""),
    [ready, setReady] = useState(false),
    [demos, setDemos] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [refreshing, setRefreshing] = useState(false);
  const [stack, setStack] = useState<Screen[]>([{ name: "list" }]),
    [f, setF] = useState(initialFilters),
    [compare, setCompare] = useState<number[]>([]),
    [sid, setSid] = useState(0),
    [student, setStudent] = useState(0),
    [booking, setBooking] = useState(false),
    [extended, setExtended] = useState(false),
    [name, setName] = useState(""),
    [message, setMessage] = useState("");
  const page = stack[stack.length - 1],
    width = useWindowDimensions().width,
    sendKey = useRef(""),
    lock = useRef(false),
    generation = useRef(0),
    firebase = useRef<Awaited<ReturnType<typeof createFirebaseSession>> | null>(
      null,
    ),
    scroll = useRef<ScrollView>(null);
  const requestToken = useCallback(
    (local: string) => firebase.current?.token() ?? Promise.resolve(local),
    [],
  );
  const load = useCallback(
    async (t: string) => {
      const n = ++generation.current;
      try {
        const d = await api<State>(
          base,
          "state",
          undefined,
          await requestToken(t),
        );
        if (n === generation.current) {
          setData(d);
          setError("");
        }
      } catch (e) {
        if (n !== generation.current) return;
        if ((e as { status?: number }).status === 401 && firebase.current) {
          setData(null);
          setStack([{ name: "list" }, { name: "account" }]);
          try {
            await firebase.current.signOut();
            const guest = await api<State>(base, "state");
            if (n === generation.current) setData(guest);
          } catch {
            // The next refresh can retry loading the signed-out state.
          }
        }
        if (n === generation.current) setError(nativeAuthError(e));
      }
    },
    [requestToken],
  );
  const initialize = useCallback(async () => {
    try {
      const config = await api<{
        cloud: FirebaseConfig | { provider?: never } | null;
        demo: boolean;
      }>(base, "config");
      if (config.cloud?.provider === "firebase") {
        if (!base.startsWith("https://"))
          throw Error("Firebase girişi üçün HTTPS bağlantısı tələb olunur.");
        firebase.current = await createFirebaseSession(config.cloud, base);
      } else if (config.cloud) {
        throw Error("Bu server mobil giriş üçün Firebase istifadə etməlidir.");
      } else {
        setToken((await SecureStore.getItemAsync("haztap").catch(() => null)) || "");
      }
      setDemos(config.demo);
      setReady(true);
    } catch (error) {
      setError(nativeAuthError(error));
    }
  }, []);
  useEffect(() => {
    void initialize();
  }, [initialize]);
  useEffect(() => {
    if (!ready) return;
    load(token);
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active" && !lock.current) load(token);
    });
    const timer = setInterval(() => {
      if (AppState.currentState === "active" && !lock.current) load(token);
    }, 25000);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, [ready, token, load]);
  useEffect(() => {
    const open = (url: string | null) => {
      const id = url?.match(/(?:qrup\/)(\d+)/)?.[1];
      if (id) setStack([{ name: "list" }, { name: "group", gid: Number(id) }]);
      const teacherId = url?.match(/muellim\/([\w-]+)/)?.[1];
      if (teacherId)
        setStack([{ name: "list" }, { name: "teacher", teacherId }]);
    };
    Linking.getInitialURL().then(open);
    const l = Linking.addEventListener("url", (e) => open(e.url));
    return () => l.remove();
  }, []);
  const back = useCallback(() => {
    if (page.name === "account" && stack.length > 1) {
      setStack((v) => v.slice(0, -1));
      return true;
    }
    if (booking) {
      setBooking(false);
      return true;
    }
    if (stack.length > 1) {
      setStack((v) => v.slice(0, -1));
      setError("");
      return true;
    }
    return false;
  }, [booking, stack.length, page.name]);
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", back);
    return () => sub.remove();
  }, [back]);
  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [page.name, page.gid, page.teacherId, booking]);
  const nav = (next: Screen) => {
    setError("");
    setMessage("");
    if (next.name !== "account") setBooking(false);
    if (next.name === "group") {
      setSid(0);
      setStudent(0);
    }
    setStack((v) => [...v, next]);
  };
  const mutate = async (op: string, p: Record<string, unknown>) => {
    if (lock.current) return false;
    lock.current = true;
    setBusy(true);
    try {
      await api(base, "action", { op, ...p }, await requestToken(token));
      await load(token);
      setMessage("Dəyişiklik yadda saxlanıldı.");
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  const sign = async (
    path: string,
    p: Record<string, unknown>,
    familyLogin: boolean,
  ) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      if (firebase.current) {
        const outcome = await firebase.current.submit(path, p);
        const feedback = {
          "recovery-sent":
            "Hesab mövcuddursa, bərpa məktubu göndərildi. Keçidi istənilən cihazda aç.",
          "verification-sent":
            "E-poçtdakı keçidi istənilən cihazda aç. Təsdiqdən sonra hesabına daxil ol.",
          "verification-required":
            "Əvvəlcə e-poçtunu təsdiqlə. Yeni keçid üçün qeydiyyat formasına qayıt.",
        };
        if (outcome !== "signed-in") {
          setMessage(feedback[outcome]);
          return;
        }
        try {
          const record = await api<State>(
            base,
            "state",
            undefined,
            await firebase.current.token(),
          );
          if (!record.me) throw Error("Hesaba daxil olmaq mümkün olmadı.");
          ++generation.current;
          setData(record);
        } catch (error) {
          await firebase.current.signOut();
          throw error;
        }
      } else {
        const r = await api<{ token: string }>(
          base,
          path,
          { ...p, native: true },
          token,
        );
        await SecureStore.setItemAsync("haztap", r.token);
        await load(r.token);
        setToken(r.token);
      }
      setStack((v) =>
        v[v.length - 2]?.name === "group" && familyLogin
          ? v.slice(0, -1)
          : [{ name: "list" }, { name: "desk" }],
      );
      setMessage("Hesaba daxil oldunuz.");
    } catch (e) {
      setError(nativeAuthError(e));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  const login = (id: string) =>
    sign("demo", { account: id }, id.startsWith("family"));
  const toggle = (id: number) => {
    if (compare.includes(id)) setCompare(compare.filter((x) => x !== id));
    else if (compare.length < 3) setCompare([...compare, id]);
    else setError("Ən çox üç qrup seçə bilərsiniz.");
  };
  const group = data?.groups.find((x) => x.id === page.gid),
    session = group?.sessions.find((x) => x.id === sid) || group?.sessions[0];
  const studentId = student || data?.students[0]?.id || 0,
    me = data?.me;
  const plan = data && page.name === "desk" && me ? agenda(data) : null;
  const compared = data?.groups.filter((g) => compare.includes(g.id)) || [];
  const rows = page.name === "compare" ? comparison(compared, f) : [];
  const chooseFilter = (k: string, v: string) => setF({ ...f, [k]: v });
  const filters = (k: keyof Group, label: string) => {
    const values = [
      ...new Set(
        data!.groups
          .filter((g) => g.status === "active")
          .map((g) => String(g[k])),
      ),
    ];
    return (
      <Choice
        label={label}
        values={[["", "Hamısı"], ...values.map((v) => [v, v])]}
        value={f[k] || ""}
        onChange={(v) => chooseFilter(k, v)}
      />
    );
  };
  const refresh = async () => {
    setRefreshing(true);
    if (ready) await load(token);
    else await initialize();
    setRefreshing(false);
  };
  const startBooking = () => {
    if (me?.role !== "family" || me.demo !== (group?.id || 0) < 100000) {
      nav({ name: "account" });
      return;
    }
    sendKey.current = "native-" + Date.now() + "-" + Math.random();
    setBooking(true);
  };
  return (
    <SafeAreaView style={s.safe}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <View style={s.bar}>
          {(stack.length > 1 || booking) && <Btn onPress={back}>Geri</Btn>}
          <Text style={s.brand}>HAZTAP</Text>
          <Btn onPress={() => nav({ name: "account" })}>
            {me?.name || "Daxil ol"}
          </Btn>
        </View>
        <ScrollView
          ref={scroll}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={refresh} />
          }
          contentContainerStyle={[
            s.content,
            { maxWidth: width > 800 ? 780 : 620 },
          ]}
        >
          {error && (
            <Box>
              <Text accessibilityRole="alert" style={s.error}>
                {error}
              </Text>
              <Btn onPress={refresh}>Yenidən yoxla</Btn>
            </Box>
          )}
          {!!message && (
            <Text accessibilityLiveRegion="polite" style={s.feedback}>
              {message}
            </Text>
          )}
          {!data ? (
            <Text style={s.body}>Dərs cədvəli yüklənir…</Text>
          ) : (
            <>
              {page.name === "account" && (
                <>
                  <Scene name="planner" />
                  <Title>Hesab</Title>
                  {(!me || demos) && (
                    <AccountForm
                      busy={busy}
                      recovery={Boolean(firebase.current)}
                      submit={(path, p) =>
                        sign(
                          path,
                          p,
                          (stack[stack.length - 2]?.gid || 0) >= 100000,
                        )
                      }
                    />
                  )}
                  {demos && (
                    <>
                      <Label>Demo hesablar</Label>
                      {demoAccounts
                        .filter(([id]) => id !== "operator")
                        .map(([id, n]) => (
                          <Btn
                            key={id}
                            disabled={busy}
                            onPress={() => login(id)}
                          >
                            {n}
                          </Btn>
                        ))}
                    </>
                  )}
                  {me && (
                    <Btn
                      onPress={async () => {
                        try {
                          if (firebase.current)
                            await firebase.current.signOut();
                          else {
                            await api(base, "logout", {}, token);
                            await SecureStore.deleteItemAsync("haztap");
                          }
                          ++generation.current;
                          setToken("");
                          setData(null);
                          setStack([{ name: "list" }]);
                          await load("");
                        } catch (e) {
                          setError((e as Error).message);
                        }
                      }}
                    >
                      Hesabdan çıx
                    </Btn>
                  )}
                </>
              )}
              {page.name === "list" && (
                <>
                  <Scene name="street" />
                  <View style={s.banner}>
                    <Text style={s.white}>Bakı · Hazırlıq qrupları</Text>
                    <Text accessibilityRole="header" style={s.hero}>
                      Məhəllənin dərs cədvəli
                    </Text>
                    <Text style={s.white}>
                      Metrodan dərsə qədər. Məhəlləndə müəllim tap, qrupları
                      tanı, ilk dərsinin vaxtını seç.
                    </Text>
                  </View>
                  <Box>
                    {filters("grade", "Sinif")}
                    {filters("area", "Ərazi və ya metro")}
                    <Btn onPress={() => setExtended(!extended)}>
                      {extended ? "Filtrləri yığ" : "Digər filtrlər"}
                    </Btn>
                    {extended && (
                      <>
                        {filters("subject", "Fənn")}
                        {filters("level", "Səviyyə")}
                        {filters("language", "Tədris dili")}
                        {filters("format", "Format")}
                        {filters("kind", "Dərs növü")}
                        <Label>Aylıq büdcə (₼)</Label>
                        <TextInput
                          style={s.input}
                          keyboardType="numeric"
                          accessibilityLabel="Aylıq büdcə"
                          value={f.budget || ""}
                          onChangeText={(v) => chooseFilter("budget", v)}
                        />
                        <Choice
                          label="Dərs günü"
                          values={[
                            ["", "Hamısı"],
                            ...days.map((n, i) => [String(i), n]),
                          ]}
                          value={f.day || ""}
                          onChange={(v) => chooseFilter("day", v)}
                        />
                        <Choice
                          label="Başlama vaxtı (ən tez)"
                          values={[
                            ["", "İstənilən vaxt"],
                            ["14:00", "14:00"],
                            ["16:00", "16:00"],
                            ["18:00", "18:00"],
                          ]}
                          value={f.after || ""}
                          onChange={(v) => chooseFilter("after", v)}
                        />
                        <Choice
                          label="Boş yerlər"
                          values={[
                            ["", "Hamısı"],
                            ["1", "Boş yeri olanlar"],
                          ]}
                          value={f.open || ""}
                          onChange={(v) => chooseFilter("open", v)}
                        />
                        <Choice
                          label="Sınaq"
                          values={[
                            ["", "Hamısı"],
                            ["1", "Pulsuz sınaq"],
                          ]}
                          value={f.trial || ""}
                          onChange={(v) => chooseFilter("trial", v)}
                        />
                      </>
                    )}
                  </Box>
                  <Title>Dərs qrupları</Title>
                  {search(data.groups, f).map((g) => (
                    <Box key={g.id}>
                      <Text style={s.kicker}>
                        {g.area} · {availability(g)}
                      </Text>
                      <Text style={s.heading}>{g.title}</Text>
                      <Text style={s.body}>
                        {g.person.name} · {g.grade}-
                        {g.grade === 9 ? "cu" : "ci"} sinif
                      </Text>
                      <Text style={s.strong}>
                        {when(nextSession(g, f)!.at)} · {money(g.price)} / ay
                      </Text>
                      <Text style={s.body}>
                        {g.lessons} dərs · {g.duration} dəqiqə ·{" "}
                        {trial(g.trial)}
                      </Text>
                      <View style={s.row}>
                        <Btn
                          primary
                          onPress={() => nav({ name: "group", gid: g.id })}
                        >
                          Qrupa bax
                        </Btn>
                        <Btn
                          onPress={() =>
                            nav({ name: "teacher", teacherId: g.teacher })
                          }
                        >
                          Müəllimin profili
                        </Btn>
                        <Btn
                          selected={compare.includes(g.id)}
                          onPress={() => toggle(g.id)}
                        >
                          {compare.includes(g.id) ? "Seçilib" : "Müqayisə et"}
                        </Btn>
                      </View>
                    </Box>
                  ))}
                  {!search(data.groups, f).length && (
                    <Box>
                      <Label>Uyğun qrup tapılmadı</Label>
                      <Btn onPress={() => setF({})}>Filtrləri təmizlə</Btn>
                    </Box>
                  )}
                </>
              )}
              {page.name === "teacher" &&
                (data.teachers.some((p) => p.id === page.teacherId) ? (
                  <TeacherScreen
                    p={data.teachers.find((p) => p.id === page.teacherId)!}
                    base={base}
                    groups={data.groups.filter(
                      (g) =>
                        g.teacher === page.teacherId && g.status === "active",
                    )}
                    choose={(g) => nav({ name: "group", gid: g.id })}
                  />
                ) : (
                  <Title>Müəllim tapılmadı</Title>
                ))}
              {page.name === "compare" && (
                <>
                  <Scene name="planner" />
                  <Title>Qrupların müqayisəsi</Title>
                  {compared.length > 1 && (
                    <Btn onPress={() => setDiffOnly(!diffOnly)}>
                      {diffOnly
                        ? "Bütün göstəriciləri göstər"
                        : "Yalnız fərqləri göstər"}
                    </Btn>
                  )}
                  {diffOnly &&
                    compared.length > 1 &&
                    !rows.some((row) => row.different) && (
                      <Text style={s.body}>
                        Seçilən göstəricilərin hamısı eynidir.
                      </Text>
                    )}
                  {!compared.length ? (
                    <Text style={s.body}>
                      Cədvəldən iki və ya üç qrup seçin.
                    </Text>
                  ) : (
                    rows
                      .filter(
                        (row) =>
                          !diffOnly || compared.length < 2 || row.different,
                      )
                      .map(({ label: k, values }) => (
                        <Box key={k}>
                          <Label>{k}</Label>
                          {data.groups
                            .filter((g) => compare.includes(g.id))
                            .map((g, index) => (
                              <Text style={s.body} key={g.id}>
                                {g.person.name} · {values[index]}
                              </Text>
                            ))}
                        </Box>
                      ))
                  )}
                  {data.groups
                    .filter((g) => compare.includes(g.id))
                    .map((g) => (
                      <Btn
                        key={g.id}
                        onPress={() => nav({ name: "group", gid: g.id })}
                      >
                        {g.person.name} · Qrupa bax
                      </Btn>
                    ))}
                </>
              )}
              {page.name === "group" &&
                (!group ? (
                  <Title>Qrup tapılmadı</Title>
                ) : (
                  <>
                    <Text style={s.kicker}>
                      {group.area} · {availability(group)}
                    </Text>
                    <Scene name="lesson" />
                    <Title>{group.title}</Title>
                    <Btn
                      onPress={() =>
                        nav({ name: "teacher", teacherId: group.teacher })
                      }
                    >
                      {group.person.name} · Müəllimin profili
                    </Btn>
                    <Box>
                      <Text style={s.strong}>
                        {session ? when(session.at) : "Dərs planlaşdırılmayıb"}
                      </Text>
                      <Text style={s.heading}>{money(group.price)} / ay</Text>
                      <Text style={s.body}>
                        {group.lessons} dərs · {group.duration} dəqiqə ·{" "}
                        {trial(group.trial)}
                      </Text>
                      <Text style={s.body}>
                        Sorğu göndəriləndə yer ən çox 24 saat saxlanılır. Aylıq
                        ödəniş birbaşa müəllimə edilir.
                      </Text>
                      {booking ? (
                        <>
                          <Choice
                            label="Şagird"
                            values={data.students.map((x) => [
                              String(x.id),
                              x.name,
                            ])}
                            value={String(studentId)}
                            onChange={(v) => setStudent(+v)}
                          />
                          <Choice
                            label="Dərsin vaxtı"
                            values={group.sessions
                              .slice(0, 6)
                              .map((x) => [String(x.id), when(x.at)])}
                            value={String(session?.id)}
                            onChange={(v) => setSid(+v)}
                          />
                          <Btn
                            primary
                            disabled={busy || !studentId || !session}
                            onPress={async () => {
                              if (
                                await mutate("book", {
                                  gid: group.id,
                                  sid: session?.id,
                                  student: studentId,
                                  key: sendKey.current,
                                  terms: {
                                    price: group.price,
                                    trial: group.trial,
                                    duration: group.duration,
                                    lessons: group.lessons,
                                  },
                                })
                              )
                                nav({ name: "desk" });
                            }}
                          >
                            Sorğunu göndər
                          </Btn>
                        </>
                      ) : (
                        <Btn
                          primary
                          disabled={!session || group.stale || !group.free}
                          onPress={startBooking}
                        >
                          {group.trial ? "Sınaq dərsinə yazıl" : "Qrupa yazıl"}
                        </Btn>
                      )}
                    </Box>
                    <Box>
                      <Label>Tədris üsulu</Label>
                      <Text style={s.body}>{group.person.intro}</Text>
                      <Text style={s.body}>{group.person.method}</Text>
                      <Text style={s.body}>
                        {group.person.experience} il təcrübə ·{" "}
                        {credentials[group.person.credential]}
                      </Text>
                      <Text style={s.body}>
                        {schedule(group)} · {group.time}
                      </Text>
                    </Box>
                    <Btn
                      onPress={() =>
                        Share.share({
                          message: base + "/qrup/" + group.id,
                        }).catch((e) => setError(e.message))
                      }
                    >
                      Qrupun keçidini paylaş
                    </Btn>
                    <Exercise key={group.subject} subject={group.subject} />
                  </>
                ))}
              {page.name === "desk" &&
                (!me ? (
                  <Btn primary onPress={() => nav({ name: "account" })}>
                    Demo hesaba daxil ol
                  </Btn>
                ) : (
                  <>
                    <Title>
                      {me.role === "family"
                        ? me.kind === "student"
                          ? "Şagird kabineti"
                          : "Ailə kabineti"
                        : "Müəllim kabineti"}
                    </Title>
                    <Scene name={me.role === "family" ? "planner" : "lesson"} />
                    {plan && (
                      <Box>
                        <Label>{plan.title}</Label>
                        <Text style={s.body}>{plan.text}</Text>
                        {plan.tab === "search" && (
                          <Btn onPress={() => nav({ name: "list" })}>
                            Cədvəli aç
                          </Btn>
                        )}
                      </Box>
                    )}
                    <Btn onPress={refresh}>Yenilə</Btn>
                    {!data.bookings.length && (
                      <Text style={s.body}>Hələ rezervasiya yoxdur.</Text>
                    )}
                    {data.bookings.map((b) => (
                      <NativeBooking
                        key={b.id}
                        b={b}
                        group={data.groups.find((g) => g.id === b.gid)}
                        family={me.role === "family"}
                        demo={me.demo}
                        act={mutate}
                        busy={busy}
                      />
                    ))}
                    {me.role === "family" ? (
                      <Box>
                        <Label>Şagirdlər</Label>
                        <Text style={s.body}>
                          {data.students.map((x) => x.name).join(", ")}
                        </Text>
                        {!me.demo &&
                          data.students.map((st) => (
                            <NativeProfile key={st.id} st={st} act={mutate} />
                          ))}
                        <TextInput
                          style={s.input}
                          value={name}
                          onChangeText={setName}
                          maxLength={40}
                          accessibilityLabel="Şagirdin adı"
                          placeholder="Ad və ya ləqəb"
                        />
                        <Btn
                          disabled={!name.trim() || busy}
                          onPress={async () => {
                            if (await mutate("student", { name })) setName("");
                          }}
                        >
                          Şagird əlavə et
                        </Btn>
                      </Box>
                    ) : (
                      <>
                        <Title>Xidmət haqları</Title>
                        {data.fees.map((f) => (
                          <Box key={f.id}>
                            <Text style={s.strong}>
                              {money(f.amount)} · {f.studentName}
                            </Text>
                            <Text style={s.body}>
                              Rezervasiya № {f.booking} ·{" "}
                              {f.collected === f.amount
                                ? "Hesablaşılıb"
                                : "Ödəniş gözlənilir"}{" "}
                              · {when(f.due)}
                            </Text>
                          </Box>
                        ))}
                        {data.teachers.some((t) => t.id === me.id) && (
                          <NativePortfolioEditor
                            p={data.teachers.find((t) => t.id === me.id)!}
                            groups={data.groups.filter(
                              (g) => g.teacher === me.id,
                            )}
                            act={mutate}
                            preview={() =>
                              nav({ name: "teacher", teacherId: me.id })
                            }
                          />
                        )}
                        {data.profile && (
                          <NativeTeacherProfile p={data.profile} act={mutate} />
                        )}
                        <Title>Qruplarım</Title>
                        <GroupForm act={mutate} />
                        {data.groups
                          .filter((g) => g.teacher === me.id)
                          .map((g) => (
                            <NativeSeats key={g.id} g={g} act={mutate} />
                          ))}
                      </>
                    )}
                  </>
                ))}
            </>
          )}
        </ScrollView>
        <View style={s.bottom}>
          {(
            [
              ["list", "Cədvəl"],
              [
                "compare",
                "Müqayisə" +
                  (compare.length ? " (" + compare.length + ")" : ""),
              ],
              ["desk", "Kabinet"],
            ] as const
          ).map(([n, label]) => (
            <Btn
              key={n}
              selected={page.name === n}
              onPress={() => {
                setStack(
                  n === "list"
                    ? [{ name: n }]
                    : [{ name: "list" }, { name: n }],
                );
                setBooking(false);
                setMessage("");
              }}
            >
              {label}
            </Btn>
          ))}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
type Action = (op: string, p: Record<string, unknown>) => Promise<boolean>;
function NativeProfile({
  st,
  act,
}: {
  st: State["students"][number];
  act: Action;
}) {
  const [name, setName] = useState(st.name),
    [grade, setGrade] = useState(String(st.grade || 9)),
    [subject, setSubject] = useState(st.subject || "Riyaziyyat"),
    [area, setArea] = useState(st.area || "");
  return (
    <Box>
      <Label>Şagird profili</Label>
      <TextInput
        accessibilityLabel="Ad və ya ləqəb"
        style={s.input}
        value={name}
        onChangeText={setName}
      />
      <Choice
        label="Sinif"
        values={[
          ["9", "9-cu sinif"],
          ["11", "11-ci sinif"],
        ]}
        value={grade}
        onChange={setGrade}
      />
      <TextInput
        accessibilityLabel="Fənn"
        style={s.input}
        value={subject}
        onChangeText={setSubject}
      />
      <TextInput
        accessibilityLabel="Ərazi"
        placeholder="Ərazi"
        style={s.input}
        value={area}
        onChangeText={setArea}
      />
      <Btn
        onPress={() =>
          act("learnerProfile", {
            student: st.id,
            name,
            grade: +grade,
            subject,
            area,
            goal: st.goal || "Buraxılış",
          })
        }
      >
        Şagird profilini saxla
      </Btn>
    </Box>
  );
}
function NativeTeacherProfile({
  p,
  act,
}: {
  p: NonNullable<State["profile"]>;
  act: Action;
}) {
  const [name, setName] = useState(p.name),
    [intro, setIntro] = useState(p.intro),
    [method, setMethod] = useState(p.method),
    [experience, setExperience] = useState(String(p.experience));
  return (
    <Box>
      <Label>Müəllim profili</Label>
      {(
        [
          ["Ad və soyad", name, setName],
          ["Təqdimat", intro, setIntro],
          ["Tədris üsulu", method, setMethod],
          ["Təcrübə (il)", experience, setExperience],
        ] as const
      ).map(([label, value, set]) => (
        <View key={label}>
          <Label>{label}</Label>
          <TextInput
            style={s.input}
            accessibilityLabel={label}
            value={value}
            onChangeText={set}
          />
        </View>
      ))}
      <Btn
        onPress={() =>
          act("profile", {
            name,
            intro,
            method,
            experience: Number(experience),
          })
        }
      >
        Profili yadda saxla
      </Btn>
    </Box>
  );
}
function NativeSeats({ g, act }: { g: Group; act: Action }) {
  const [v, setV] = useState(String(g.free));
  return (
    <Box>
      <Label>
        {g.title} · {g.area} · {g.time}
      </Label>
      <Text style={s.body}>{availability(g)}</Text>
      <TextInput
        style={s.input}
        keyboardType="number-pad"
        accessibilityLabel="Boş yerlərin sayı"
        value={v}
        onChangeText={setV}
      />
      <Btn onPress={() => act("availability", { gid: g.id, free: Number(v) })}>
        Yerləri yenilə
      </Btn>
      <GroupForm g={g} act={act} />
      <View style={s.row}>
        {["active", "paused", "closed"]
          .filter((k) => k !== g.status)
          .map((k) => (
            <Btn
              key={k}
              onPress={() => act("listing", { gid: g.id, status: k })}
            >
              {k === "active"
                ? "Qrupu aç"
                : k === "paused"
                  ? "Fasilə ver"
                  : "Qrupu bağla"}
            </Btn>
          ))}
      </View>
    </Box>
  );
}
function NativeBooking({
  b,
  group,
  family,
  demo,
  act,
  busy,
}: {
  b: Booking;
  group?: Group;
  family: boolean;
  demo: boolean;
  act: Action;
  busy: boolean;
}) {
  const [alternate, setAlternate] = useState(false),
    [sid, setSid] = useState(""),
    [note, setNote] = useState("");
  const button = (
    label: string,
    op: string,
    extra: Record<string, unknown> = {},
  ) => (
    <Btn disabled={busy} onPress={() => act(op, { id: b.id, ...extra })}>
      {label}
    </Btn>
  );
  return (
    <Box testID={"booking-" + b.id}>
      <Text style={s.kicker}>
        № {b.id} · {statuses[b.status]}
      </Text>
      <Text style={s.heading}>
        {b.title} · {b.studentName}
      </Text>
      <Text style={s.body}>
        {b.teacherName} · {when(b.agreedAt)}
      </Text>
      <Text style={s.body}>
        {money(b.price)} / ay · {b.lessons} dərs · {trial(b.trial)}
      </Text>
      {!!b.meeting && <Text style={s.strong}>{b.meeting}</Text>}
      {!!b.contact && (
        <Text style={s.body}>
          {demo ? "Demo əlaqə" : "Əlaqə"} · {b.contact}
        </Text>
      )}
      {b.status === "pending" && (
        <Text style={s.body}>Son cavab vaxtı · {when(b.expires)}</Text>
      )}
      {b.second && (
        <Text style={s.body}>
          İkinci sınaq dərsi · {when(b.second.at)} ·{" "}
          {statuses[b.second.attendance]}
        </Text>
      )}
      {b.proposedAt && (
        <Text style={s.strong}>Təklif olunan vaxt · {when(b.proposedAt)}</Text>
      )}
      {!family &&
        b.status === "pending" &&
        button("Sorğunu qəbul et", "accept")}
      {!family && ["pending", "alternative"].includes(b.status) && (
        <>
          {button("İmtina et", "decline")}
          <Btn onPress={() => setAlternate(!alternate)}>Başqa vaxt seç</Btn>
          {alternate && group && (
            <>
              <Choice
                label="Yeni vaxt"
                value={sid}
                onChange={setSid}
                values={group.sessions
                  .filter((s) => s.at !== b.agreedAt)
                  .slice(0, 5)
                  .map((s) => [String(s.id), when(s.at)])}
              />
              {sid && button("Təklifi göndər", "alternative", { sid: +sid })}
            </>
          )}
        </>
      )}
      {family &&
        b.status === "alternative" &&
        button("Yeni vaxtı qəbul et", "acceptTime")}
      {b.status === "confirmed" && (
        <>
          <Text style={s.body}>
            {statuses[b.attendance]} {statuses[b.enrollment] || ""}{" "}
            {b.payment === "confirmed"
              ? demo
                ? "· Demo ödəniş təsdiqlənib"
                : "· Ödəniş təsdiqlənib"
              : ""}
          </Text>
          {!family &&
            b.attendance === "unknown" &&
            (demo || b.agreedAt <= Date.now()) && (
              <>
                {button(
                  demo ? "İştirak edib (demo)" : "İştirak edib",
                  "attendance",
                  {
                    value: "attended",
                    simulate: demo,
                  },
                )}
                {button(demo ? "Gəlməyib (demo)" : "Gəlməyib", "attendance", {
                  value: "missed",
                  simulate: demo,
                })}
              </>
            )}
          {!family &&
            b.second?.attendance === "unknown" &&
            (demo || b.second.at <= Date.now()) &&
            b.attendance === "attended" &&
            b.payment === "none" &&
            button(
              demo
                ? "İkinci dərsdə iştirak edib (demo)"
                : "İkinci dərsdə iştirak edib",
              "attendance",
              {
                value: "attended",
                simulate: demo,
                second: true,
              },
            )}
          {family &&
            b.enrollment === "undecided" &&
            (b.attendance === "attended" || !b.trial) && (
              <>
                {button("İlk aya davam et", "continue")}
                {button("Davam etmirik", "stop")}
              </>
            )}
          {demo &&
            !family &&
            b.enrollment === "continuing" &&
            b.payment === "none" &&
            button("İlk ayın ödənişini təsdiqlə (demo)", "pay")}
        </>
      )}
      {family &&
        ["pending", "alternative", "confirmed"].includes(b.status) &&
        b.payment === "none" &&
        button("Rezervasiyanı ləğv et", "cancel")}
      <TextInput
        style={s.input}
        value={note}
        onChangeText={setNote}
        accessibilityLabel="Problem haqqında qeyd"
        placeholder="Problem haqqında qeyd"
      />
      {!!note.trim() && button("Problem bildir", "dispute", { note })}
    </Box>
  );
}
export default function App() {
  return (
    <SafeAreaProvider>
      <NativeApp />
    </SafeAreaProvider>
  );
}
