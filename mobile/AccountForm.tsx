import React, { useState } from "react";
import { Text, TextInput, Pressable, View, StyleSheet } from "react-native";
import terms from "../shared/terms.json";
export function AccountForm({
  submit,
  busy,
  recovery = false,
}: {
  submit: (path: string, body: Record<string, unknown>) => Promise<void>;
  busy: boolean;
  recovery?: boolean;
}) {
  const [mode, setMode] = useState("login"),
    [accepted, setAccepted] = useState(false),
    [readingTerms, setReadingTerms] = useState(false),
    [kind, setKind] = useState("student"),
    [name, setName] = useState(""),
    [referral, setReferral] = useState(""),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState("");
  const choice = (
    label: string,
    onPress: () => void,
    active = false,
    disabled = busy,
  ) => (
    <Pressable
      key={label}
      accessibilityRole="button"
      accessibilityState={{ selected: active, disabled }}
      disabled={disabled}
      style={[s.button, active && s.primary, disabled && { opacity: 0.5 }]}
      onPress={onPress}
    >
      <Text style={active ? s.white : s.text}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={s.card}>
      <View style={s.row}>
        {choice("Daxil ol", () => setMode("login"), mode === "login")}
        {choice("Qeydiyyat", () => setMode("register"), mode === "register")}
        {recovery &&
          choice(
            "Şifrəni unutdum",
            () => setMode("recovery"),
            mode === "recovery",
          )}
      </View>
      {mode === "register" && (
        <>
          <Text style={s.label}>Hesab növü</Text>
          <View style={s.row}>
            {[
              ["student", "Şagird"],
              ["teacher", "Müəllim"],
            ].map(([k, n]) => choice(n, () => setKind(k), kind === k))}
          </View>
          {kind === "student" && (
            <TextInput
              style={s.input}
              accessibilityLabel="Dəvət kodu"
              placeholder="Dəvət kodu (istəyə görə)"
              value={referral}
              onChangeText={setReferral}
            />
          )}
          <Text style={s.label}>Ad</Text>
          <TextInput
            accessibilityLabel="Ad"
            style={s.input}
            value={name}
            onChangeText={setName}
            maxLength={80}
          />
        </>
      )}
      <Text style={s.label}>E-poçt</Text>
      <TextInput
        accessibilityLabel="E-poçt"
        style={s.input}
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoComplete="email"
        autoCapitalize="none"
        autoCorrect={false}
      />
      {mode !== "recovery" && (
        <>
          <Text style={s.label}>Şifrə</Text>
          <TextInput
            accessibilityLabel="Şifrə"
            style={s.input}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete={
              mode === "login" ? "current-password" : "new-password"
            }
            maxLength={200}
          />
        </>
      )}
      {mode === "register" && (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: readingTerms }}
            onPress={() => setReadingTerms(!readingTerms)}
            style={s.termsButton}
          >
            <Text style={s.link}>
              {readingTerms ? "Şərtləri gizlət" : "İstifadə şərtlərini oxu"}
            </Text>
          </Pressable>
          {readingTerms && (
            <>
              <Text style={s.text}>{terms.version}</Text>
              {terms.az.map(([heading, body]) => (
                <View key={heading}>
                  <Text style={s.label}>{heading}</Text>
                  <Text style={s.text}>{body}</Text>
                </View>
              ))}
            </>
          )}
          <Pressable
            accessibilityRole="checkbox"
            accessibilityLabel="İstifadə şərtlərini qəbul edirəm"
            accessibilityState={{ checked: accepted }}
            onPress={() => setAccepted(!accepted)}
            disabled={busy}
            style={s.termsButton}
          >
            <Text style={s.label}>
              {accepted ? "☑" : "☐"} İstifadə şərtlərini qəbul edirəm
            </Text>
          </Pressable>
        </>
      )}
      {choice(
        mode === "login"
          ? "Hesaba daxil ol"
          : mode === "register"
            ? "Hesabı yarat"
            : "Bərpa keçidi göndər",
        () =>
          submit(mode, {
            kind,
            email,
            password,
            name,
            referral,
            termsVersion:
              mode === "register" && accepted ? terms.version : undefined,
          }),
        true,
        busy || (mode === "register" && !accepted),
      )}
    </View>
  );
}
const s = StyleSheet.create({
  card: {
    gap: 8,
    backgroundColor: "white",
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: "#cbd3df",
  },
  termsButton: { minHeight: 44, justifyContent: "center" },
  link: {
    color: "#1b4786",
    fontWeight: "600",
    textDecorationLine: "underline",
  },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  button: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: "#bfc9d9",
    borderRadius: 7,
  },
  primary: { backgroundColor: "#203fc4", borderColor: "#203fc4" },
  label: { fontWeight: "600", color: "#182433", fontSize: 16 },
  input: {
    minHeight: 46,
    borderWidth: 1,
    borderRadius: 7,
    borderColor: "#a2aebd",
    paddingHorizontal: 10,
    fontSize: 16,
  },
  white: { color: "white", fontWeight: "600" },
  text: { color: "#182433" },
});
