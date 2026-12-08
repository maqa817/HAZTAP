import React, { useRef, useSyncExternalStore, type ReactNode } from "react";
import {
  AccessibilityInfo,
  Animated,
  Pressable,
  Text,
  View,
} from "react-native";
import { s } from "./styles";
let reduce = true;
const listeners = new Set<() => void>();
let subscription:
  ReturnType<typeof AccessibilityInfo.addEventListener> | undefined;
function subscribe(fn: () => void) {
  listeners.add(fn);
  const update = (value: boolean) => {
    reduce = value;
    for (const f of listeners) f();
  };
  if (!subscription) {
    subscription = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      update,
    );
    AccessibilityInfo.isReduceMotionEnabled().then(update);
  }
  return () => {
    listeners.delete(fn);
    if (!listeners.size) {
      subscription?.remove();
      subscription = undefined;
    }
  };
}
export function Label({ children }: { children: ReactNode }) {
  return <Text style={s.label}>{children}</Text>;
}
export function Title({ children }: { children: ReactNode }) {
  return (
    <Text accessibilityRole="header" style={s.title}>
      {children}
    </Text>
  );
}
export function Btn({
  children,
  onPress,
  primary,
  selected,
  disabled,
}: {
  children: ReactNode;
  onPress: () => void;
  primary?: boolean;
  selected?: boolean;
  disabled?: boolean;
}) {
  const alpha = useRef(new Animated.Value(1)).current,
    reduced = useSyncExternalStore(subscribe, () => reduce);
  const press = (v: number) => {
    alpha.stopAnimation();
    if (reduced) alpha.setValue(v);
    else
      Animated.timing(alpha, {
        toValue: v,
        duration: 100,
        useNativeDriver: true,
      }).start();
  };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled, selected: !!selected }}
      disabled={disabled}
      onPress={onPress}
      onPressIn={() => press(0.73)}
      onPressOut={() => press(1)}
    >
      <Animated.View
        style={[
          s.btn,
          (primary || selected) && s.primary,
          disabled && s.disabled,
          { opacity: alpha },
        ]}
      >
        <Text style={[s.buttonText, (primary || selected) && s.white]}>
          {children}
        </Text>
      </Animated.View>
    </Pressable>
  );
}
export function Box({
  children,
  testID,
}: {
  children: ReactNode;
  testID?: string;
}) {
  return (
    <View testID={testID} style={s.box}>
      {children}
    </View>
  );
}
export function Choice({
  values,
  value,
  onChange,
  label,
}: {
  values: string[][];
  value: string;
  onChange: (v: string) => void;
  label: string;
}) {
  return (
    <View style={s.field}>
      <Label>{label}</Label>
      <View style={s.row}>
        {values.map(([k, n]) => (
          <Btn key={k} selected={k === value} onPress={() => onChange(k)}>
            {n}
          </Btn>
        ))}
      </View>
    </View>
  );
}
