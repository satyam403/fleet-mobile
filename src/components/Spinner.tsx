import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { C, FONT_SIZE, SPACING } from "../theme";

interface Props { label?: string; }

/** Centered loading spinner with optional label. */
export function Spinner({ label }: Props) {
  return (
    <View style={styles.wrap}>
      <ActivityIndicator color={C.fg} size="small" />
      {label && <Text style={styles.label}>{label}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1, alignItems: "center", justifyContent: "center",
    padding: SPACING.xxl, gap: SPACING.md,
  },
  label: { color: C.mutedFg, fontSize: FONT_SIZE.sm, fontWeight: "500" },
});
