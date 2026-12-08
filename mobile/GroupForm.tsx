import React, { useState } from "react";
import { TextInput, View } from "react-native";
import { days, type Group } from "../shared/domain";
import { Btn, Box, Label, Choice } from "./ui";
import { s } from "./styles";
type Props = {
  g?: Group;
  act: (op: string, p: Record<string, unknown>) => Promise<boolean>;
};
export function GroupForm({ g, act }: Props) {
  const [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({
    title: g?.title || "Riyaziyyat hazırlığı",
    subject: g?.subject || "Riyaziyyat",
    grade: String(g?.grade || 9),
    goal: g?.goal || "Buraxılış",
    language: g?.language || "Azərbaycan",
    level: g?.level || "Əsas",
    format: g?.format || "Əyani",
    kind: g?.kind || "Qrup",
    area: g?.area || "Əhmədli",
    meeting: "",
    price: String((g?.price || 5000) / 100),
    lessons: String(g?.lessons || 8),
    duration: String(g?.duration || 90),
    capacity: String(g?.capacity || 8),
    free: String(g?.free ?? 4),
    trial: String(g?.trial ?? 1),
    time: g?.time || "16:00",
  });
  const [selected, setSelected] = useState((g?.days || "1,4").split(","));
  const input = (k: string, label: string, numeric = false) => (
    <View key={k}>
      <Label>{label}</Label>
      <TextInput
        style={s.input}
        value={values[k]}
        keyboardType={numeric ? "decimal-pad" : "default"}
        onChangeText={(v) => setValues({ ...values, [k]: v })}
        accessibilityLabel={label}
      />
    </View>
  );
  const select = (k: string, label: string, options: string[]) => (
    <Choice
      label={label}
      value={values[k]}
      values={options.map((v) => [v, v])}
      onChange={(v) => setValues({ ...values, [k]: v })}
    />
  );
  const save = async () => {
    setBusy(true);
    try {
      const payload: Record<string, unknown> = {
        ...values,
        gid: g?.id,
        days: selected.sort().join(","),
        price: Math.round(Number(values.price.replace(",", ".")) * 100),
      };
      for (const k of [
        "grade",
        "lessons",
        "duration",
        "capacity",
        "free",
        "trial",
      ])
        payload[k] = Number(values[k]);
      if (await act("saveGroup", payload)) setOpen(false);
    } finally {
      setBusy(false);
    }
  };
  return open ? (
    <Box>
      <Label>{g ? "Qrupu redaktə et" : "Yeni qrup"}</Label>
      {input("title", "Qrupun adı")}
      {input("subject", "Fənn")}
      {select("grade", "Sinif", ["9", "11"])}
      {select("goal", "İmtahan", ["Buraxılış", "Qəbul"])}
      {input("level", "Səviyyə")}
      {input("language", "Tədris dili")}
      {select("format", "Format", ["Əyani", "Onlayn"])}
      {select("kind", "Dərs növü", ["Qrup", "Fərdi"])}
      {input("area", "İctimai ərazi")}
      {input(
        "meeting",
        g
          ? "Yeni məxfi görüş yeri (dəyişmirsə boş saxlayın)"
          : "Məxfi görüş yeri",
      )}
      {input("price", "Aylıq qiymət (₼)", true)}
      {input("lessons", "Ayda dərs sayı", true)}
      {input("duration", "Müddət (dəq.)", true)}
      {input("capacity", "Tutum", true)}
      {input("free", "Boş yerlər", true)}
      {select("trial", "Pulsuz sınaq dərsləri", ["0", "1", "2"])}
      {input("time", "Başlama vaxtı (SS:DD)")}
      <Label>Dərs günləri</Label>
      <View style={s.row}>
        {days.map((day, i) => (
          <Btn
            key={day}
            selected={selected.includes(String(i))}
            onPress={() =>
              setSelected(
                selected.includes(String(i))
                  ? selected.filter((d) => d !== String(i))
                  : [...selected, String(i)],
              )
            }
          >
            {day}
          </Btn>
        ))}
      </View>
      <Btn primary disabled={busy} onPress={save}>
        Qrupu yadda saxla
      </Btn>
      <Btn onPress={() => setOpen(false)}>Bağla</Btn>
    </Box>
  ) : (
    <Btn onPress={() => setOpen(true)}>
      {g ? "Qrupu redaktə et" : "Yeni qrup yarat"}
    </Btn>
  );
}
