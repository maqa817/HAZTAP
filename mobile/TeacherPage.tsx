import React, { useState } from "react";
import {
  Alert,
  Image,
  Linking,
  Share,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  entryLabels,
  credentials,
  availability,
  mediaPath,
  teacherPath,
  when,
  money,
  trial,
  type PortfolioEntry,
  type EntryKind,
  type Group,
  type TeacherPage,
} from "../shared/domain";
import { Box, Btn, Choice, Label, Title } from "./ui";
import { s } from "./styles";
export function TeacherScreen({
  p,
  groups,
  base,
  choose,
}: {
  p: TeacherPage;
  groups: Group[];
  base: string;
  choose: (g: Group) => void;
}) {
  const [tab, setTab] = useState("groups"),
    posts = p.entries.filter((e) => !["photo", "social"].includes(e.kind)),
    photo = p.entries.find((e) => e.kind === "photo");
  const visit = (url: string) =>
    Linking.openURL(url).catch(() =>
      Alert.alert("Keçidi açmaq mümkün olmadı."),
    );
  return (
    <>
      <View style={s.banner}>
        {photo && (
          <Image
            source={{ uri: base + mediaPath(photo.id) }}
            style={{ width: 76, height: 76, borderRadius: 38 }}
          />
        )}
        <Text style={s.white}>
          {/^t[123]$/.test(p.id) ? "Nümunə müəllim profili" : "Müəllim profili"}
        </Text>
        <Text accessibilityRole="header" style={s.hero}>
          {p.name}
        </Text>
      </View>
      <Box>
        {!!p.workplace && <Text style={s.body}>{p.workplace}</Text>}
        {!!p.intro && <Text style={s.body}>{p.intro}</Text>}
        {!!p.method && (
          <>
            <Label>Tədris üsulu</Label>
            <Text style={s.body}>{p.method}</Text>
          </>
        )}
        <Text style={s.body}>
          {p.experience} il təcrübə · {credentials[p.credential]}
        </Text>
        {p.entries
          .filter((e) => e.kind === "social")
          .map((e) => (
            <Btn key={e.id} onPress={() => visit(e.url)}>
              {e.title}
            </Btn>
          ))}
        <Btn
          onPress={() =>
            Share.share({ message: base + teacherPath(p.id) }).catch(() =>
              Alert.alert("Keçidi paylaşmaq mümkün olmadı."),
            )
          }
        >
          Profili paylaş
        </Btn>
      </Box>
      <Choice
        label="Profil bölmələri"
        value={tab}
        onChange={setTab}
        values={[
          ["groups", "Qruplar"],
          ["posts", "Portfel"],
        ]}
      />
      {tab === "groups" ? (
        groups.length ? (
          groups.map((g) => (
            <Box key={g.id}>
              <Label>
                {g.title} · {g.area}
              </Label>
              <Text style={s.body}>
                {g.grade}-{g.grade === 9 ? "cu" : "ci"} sinif · {g.level} ·{" "}
                {availability(g)}
              </Text>
              <Text style={s.strong}>
                {money(g.price)} / ay · {g.lessons} dərs
              </Text>
              <Text style={s.body}>
                {g.sessions[0]
                  ? when(g.sessions[0].at)
                  : "Dərs planlaşdırılmayıb"}{" "}
                · {trial(g.trial)}
              </Text>
              <Btn primary onPress={() => choose(g)}>
                Qrupu və dərs vaxtını seç
              </Btn>
            </Box>
          ))
        ) : (
          <Text style={s.body}>Hazırda açıq qrup yoxdur.</Text>
        )
      ) : posts.length ? (
        posts.map((e) => (
          <Box key={e.id}>
            <Text style={s.kicker}>{entryLabels[e.kind]}</Text>
            <Label>{e.title}</Label>
            {!!e.body && <Text style={s.body}>{e.body}</Text>}
            {!!e.mime && (
              <Btn onPress={() => visit(base + mediaPath(e.id))}>
                Sertifikata bax
              </Btn>
            )}
            {!!e.url && <Btn onPress={() => visit(e.url)}>Mənbəyə bax</Btn>}
            {groups.some((g) => g.id === e.gid) && (
              <Btn onPress={() => choose(groups.find((g) => g.id === e.gid)!)}>
                Aid olduğu qrupa bax
              </Btn>
            )}
          </Box>
        ))
      ) : (
        <Text style={s.body}>Hələ paylaşım yoxdur.</Text>
      )}
    </>
  );
}
type Action = (op: string, p: Record<string, unknown>) => Promise<boolean>;
function Form({
  entry,
  groups,
  act,
  close,
}: {
  entry?: PortfolioEntry;
  groups: Group[];
  act: Action;
  close: () => void;
}) {
  const [kind, setKind] = useState<EntryKind>(entry?.kind || "achievement"),
    [title, setTitle] = useState(entry?.title || ""),
    [body, setBody] = useState(entry?.body || ""),
    [url, setUrl] = useState(entry?.url || ""),
    [gid, setGid] = useState(String(entry?.gid || "")),
    [file, setFile] = useState<{
      mime: string;
      content: string;
      name: string;
    } | null>(null),
    [busy, setBusy] = useState(false);
  const pick = async () => {
    try {
      const { getDocumentAsync } = await import("expo-document-picker");
      const { File } = await import("expo-file-system");
      const result = await getDocumentAsync({
        type:
          kind === "photo"
            ? ["image/jpeg", "image/png"]
            : ["image/jpeg", "image/png", "application/pdf"],
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;
      const asset = result.assets[0],
        f = new File(asset.uri);
      if (f.size > 500000) throw Error("Fayl ən çox 500 KB ola bilər.");
      setFile({
        name: asset.name,
        mime: asset.mimeType || f.type,
        content: await f.base64(),
      });
    } catch (e) {
      Alert.alert("Fayl seçilmədi", (e as Error).message);
    }
  };
  return (
    <Box>
      <Label>{entry ? "Paylaşımı redaktə et" : "Profilə əlavə et"}</Label>
      {!entry && (
        <Choice
          label="Paylaşımın növü"
          value={kind}
          onChange={(k) => {
            setKind(k as EntryKind);
            setFile(null);
          }}
          values={Object.entries(entryLabels)}
        />
      )}
      <Label>Başlıq</Label>
      <TextInput
        style={s.input}
        accessibilityLabel="Başlıq"
        value={title}
        onChangeText={setTitle}
        maxLength={100}
      />
      {kind !== "social" && kind !== "photo" && (
        <>
          <Label>Açıqlama</Label>
          <TextInput
            style={s.input}
            accessibilityLabel="Açıqlama"
            multiline
            value={body}
            onChangeText={setBody}
            maxLength={800}
          />
          <Choice
            label="Aid olduğu qrup"
            values={[
              ["", "Ümumi profil"],
              ...groups.map((g) => [
                String(g.id),
                g.title + " · " + g.area + " · " + g.time,
              ]),
            ]}
            value={gid}
            onChange={setGid}
          />
        </>
      )}
      {kind === "outcome" && (
        <Text style={s.body}>
          Uğuru şagirdin adını və əlaqə məlumatını paylaşmadan təsvir edin.
        </Text>
      )}
      {kind !== "photo" && (
        <>
          <Label>HTTPS keçidi</Label>
          <TextInput
            style={s.input}
            accessibilityLabel="HTTPS keçidi"
            value={url}
            onChangeText={setUrl}
            autoCapitalize="none"
            keyboardType="url"
          />
        </>
      )}
      {["photo", "certificate"].includes(kind) && (
        <>
          <Text style={s.body}>
            Seçilmiş fayl açıq profildə görünəcək (ən çox 500 KB).
          </Text>
          <Btn onPress={pick}>{file?.name || "Fayl seç"}</Btn>
        </>
      )}
      <Btn
        primary
        disabled={busy}
        onPress={async () => {
          setBusy(true);
          try {
            if (
              await act("savePortfolio", {
                id: entry?.id,
                kind,
                title,
                body,
                url,
                gid: Number(gid) || null,
                file,
              })
            )
              close();
          } finally {
            setBusy(false);
          }
        }}
      >
        Profildə saxla
      </Btn>
      <Btn onPress={close}>Bağla</Btn>
    </Box>
  );
}
export function NativePortfolioEditor({
  p,
  groups,
  act,
  preview,
}: {
  p: TeacherPage;
  groups: Group[];
  act: Action;
  preview: () => void;
}) {
  const [edit, setEdit] = useState<PortfolioEntry | "new" | null>(null);
  return (
    <Box>
      <Title>Açıq profilim</Title>
      <Btn onPress={preview}>Profilə bax</Btn>
      <Btn onPress={() => setEdit("new")}>Profilə əlavə et</Btn>
      {edit && (
        <Form
          key={edit === "new" ? "new" : edit.id}
          entry={edit === "new" ? undefined : edit}
          groups={groups}
          act={act}
          close={() => setEdit(null)}
        />
      )}
      {p.entries.map((e) => (
        <Box key={e.id}>
          <Text style={s.kicker}>{entryLabels[e.kind]}</Text>
          <Label>{e.title}</Label>
          <View style={s.row}>
            <Btn onPress={() => setEdit(e)}>Redaktə et</Btn>
            <Btn
              onPress={() =>
                Alert.alert("Paylaşım silinsin?", e.title, [
                  { text: "Geri qayıt", style: "cancel" },
                  {
                    text: "Profildən sil",
                    style: "destructive",
                    onPress: () => act("removePortfolio", { id: e.id }),
                  },
                ])
              }
            >
              Profildən sil
            </Btn>
          </View>
        </Box>
      ))}
    </Box>
  );
}
