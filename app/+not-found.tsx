import { Link, Stack } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { C, FONT_SIZE, RADIUS, SPACING } from "../src/theme";

export default function NotFoundScreen() {
  return (
    <>
      <Stack.Screen options={{ title: "Not found" }} />
      <View style={styles.container}>
        <Text style={styles.title}>404</Text>
        <Text style={styles.subtitle}>This screen doesn't exist.</Text>
        <Link href="/" style={styles.link}>
          <Text style={styles.linkText}>Go to home</Text>
        </Link>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1, alignItems: "center", justifyContent: "center",
    padding: SPACING.xxl, backgroundColor: C.background,
    gap: SPACING.sm,
  },
  title: { fontSize: 56, fontWeight: "800", color: C.fg, letterSpacing: -2 },
  subtitle: { fontSize: FONT_SIZE.base, color: C.mutedFg },
  link: {
    marginTop: SPACING.lg,
    paddingVertical: SPACING.md, paddingHorizontal: SPACING.xl,
    backgroundColor: C.primary, borderRadius: RADIUS.md,
  },
  linkText: { fontSize: FONT_SIZE.base, color: C.primaryFg, fontWeight: "600" },
});
