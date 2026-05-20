/**
 * Small KPI tile used on Dashboard and Report screens. Designed to wrap in a
 * grid via `flexBasis: "48%"` or similar from the parent.
 */
import { StyleSheet, Text, View } from "react-native";
import { C, FONT_SIZE, RADIUS, SPACING } from "../theme";

interface Props {
  label: string;
  value: string | number;
  color?: string;
  background?: string;
  border?: string;
  /** Optional small caption below the value. */
  sub?: string;
}

export function StatCard({ label, value, color = C.fg, background = C.card, border = C.cardBorder, sub }: Props) {
  return (
    <View style={[styles.card, { backgroundColor: background, borderColor: border }]}>
      <Text style={styles.label}>{label}</Text>
      <Text style={[styles.value, { color }]}>{value}</Text>
      {sub && <Text style={styles.sub}>{sub}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1, minWidth: 100,
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    borderWidth: 1.5,
  },
  label: {
    fontSize: 10,
    fontWeight: "700",
    color: C.mutedFg,
    textTransform: "uppercase",
    letterSpacing: 0.7,
    marginBottom: SPACING.xs,
  },
  value: {
    fontSize: FONT_SIZE.xxl,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  sub: {
    marginTop: SPACING.xs,
    fontSize: FONT_SIZE.xs,
    color: C.mutedFg,
  },
});
