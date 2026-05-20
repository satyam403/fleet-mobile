import { useEffect, useState } from "react";
import {
  Alert, Pressable, ScrollView, StyleSheet, Text, View,
} from "react-native";
import { Link } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import * as Application from "expo-application";
import {
  LogOut, Globe, Bell, User as UserIcon, Clock,
  ChevronRight, MapPin, Package, FileText, Map, ClipboardList,
} from "lucide-react-native";
import * as Location from "expo-location";
import Toast from "react-native-toast-message";

import { Button } from "../../src/components/Button";
import { useAuth } from "../../src/contexts/AuthContext";
import { api } from "../../src/services/api";
import { setLanguage } from "../../src/i18n/config";
import {
  C, FONT_SIZE, RADIUS, SPACING, TAP_TARGET,
} from "../../src/theme";
import { GEO_TIMEOUT_MS } from "../../src/config";

export default function SettingsScreen() {
  const { t, i18n } = useTranslation();
  const { user, signOut } = useAuth();
  const [clockedIn, setClockedIn] = useState(false);
  const [clocking, setClocking] = useState(false);

  // Restore clocked-in state from a tiny local flag — drivers may have
  // backgrounded the app between events. (For full session persistence we
  // could mirror the web's localStorage approach via AsyncStorage.)
  useEffect(() => { /* TODO: hydrate from AsyncStorage if you want continuity */ }, []);

  async function captureLocationOptional(): Promise<{ latitude: number; longitude: number } | null> {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") return null;
      const loc = await Promise.race([
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
        new Promise<null>((res) => setTimeout(() => res(null), GEO_TIMEOUT_MS)),
      ]);
      if (!loc || !("coords" in loc)) return null;
      return { latitude: loc.coords.latitude, longitude: loc.coords.longitude };
    } catch { return null; }
  }

  async function clock(type: "clock-in" | "clock-out") {
    setClocking(true);
    const coords = await captureLocationOptional();
    try {
      await api("/users/mark-attendance", {
        method: "POST",
        body: {
          type,
          latitude:  coords?.latitude  ?? null,
          longitude: coords?.longitude ?? null,
          timestamp: new Date().toISOString(),
        },
      });
      setClockedIn(type === "clock-in");
      Toast.show({
        type: "success",
        text1: type === "clock-in" ? t("settings.clockIn") : t("settings.clockOut"),
        text2: coords ? "Location attached" : "Location skipped",
      });
    } catch (e: any) {
      Toast.show({ type: "error", text1: "Failed", text2: e.message });
    } finally {
      setClocking(false);
    }
  }

  function confirmSignOut() {
    Alert.alert(t("auth.logout"), undefined, [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("auth.logout"), style: "destructive", onPress: signOut },
    ]);
  }

  return (
    <SafeAreaView style={styles.safe} edges={["bottom"]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        {/* Profile card */}
        <View style={styles.profileCard}>
          <View style={styles.avatar}><UserIcon size={26} color={C.primaryFg} /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{user?.name || "—"}</Text>
            <Text style={styles.email}>{user?.email || ""}</Text>
            <Text style={styles.role}>{user?.role || ""}</Text>
          </View>
        </View>

        {/* Clock in/out */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Attendance</Text>
          <View style={styles.card}>
            <View style={styles.row}>
              <Clock size={20} color={C.fg} />
              <Text style={styles.rowText}>
                {clockedIn ? "Currently clocked in" : "Not clocked in"}
              </Text>
              <Pressable
                onPress={() => clock(clockedIn ? "clock-out" : "clock-in")}
                disabled={clocking}
                style={[styles.clockBtn, clockedIn && styles.clockBtnOut]}
              >
                <Text style={[styles.clockBtnText, clockedIn && { color: C.primaryFg }]}>
                  {clocking ? "…" : clockedIn ? t("settings.clockOut") : t("settings.clockIn")}
                </Text>
              </Pressable>
            </View>
            <View style={styles.rowFooter}>
              <MapPin size={12} color={C.mutedFg} />
              <Text style={styles.rowFooterText}>Location attached when permitted ({t("common.optional")})</Text>
            </View>
          </View>
        </View>

        {/* Language */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t("settings.language")}</Text>
          <View style={styles.card}>
            {[
              { code: "en", label: "English" },
              { code: "es", label: "Español" },
            ].map(lang => (
              <Pressable
                key={lang.code}
                onPress={() => setLanguage(lang.code)}
                style={[styles.langRow, i18n.language.startsWith(lang.code) && styles.langRowActive]}
              >
                <Globe size={18} color={C.fg} />
                <Text style={styles.langText}>{lang.label}</Text>
                {i18n.language.startsWith(lang.code) && <Text style={styles.langCheck}>✓</Text>}
              </Pressable>
            ))}
          </View>
        </View>

        {/* Quick Actions — gateway to all the non-tab screens.
            Admin-only ones (Timesheet) gated via the `user.role` check. */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Quick actions</Text>
          <View style={styles.card}>
            <Link href={"/inventory" as any} asChild>
              <Pressable style={styles.staticRow}>
                <Package size={18} color={C.fg} />
                <Text style={styles.staticRowText}>Inventory</Text>
                <ChevronRight size={16} color={C.mutedFg} style={{ marginLeft: "auto" }} />
              </Pressable>
            </Link>
            <Link href={"/bill-scan" as any} asChild>
              <Pressable style={styles.staticRow}>
                <FileText size={18} color={C.fg} />
                <Text style={styles.staticRowText}>Scan bill / Purchase order</Text>
                <ChevronRight size={16} color={C.mutedFg} style={{ marginLeft: "auto" }} />
              </Pressable>
            </Link>
            <Link href={"/geofencing" as any} asChild>
              <Pressable style={styles.staticRow}>
                <Map size={18} color={C.fg} />
                <Text style={styles.staticRowText}>Geofence events</Text>
                <ChevronRight size={16} color={C.mutedFg} style={{ marginLeft: "auto" }} />
              </Pressable>
            </Link>
            {(user?.role || "").toLowerCase().includes("admin") && (
              <Link href={"/timesheet" as any} asChild>
                <Pressable style={styles.staticRow}>
                  <ClipboardList size={18} color={C.fg} />
                  <Text style={styles.staticRowText}>Timesheet (admin)</Text>
                  <ChevronRight size={16} color={C.mutedFg} style={{ marginLeft: "auto" }} />
                </Pressable>
              </Link>
            )}
          </View>
        </View>

        {/* About */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t("settings.about")}</Text>
          <View style={styles.card}>
            <View style={styles.staticRow}>
              <Bell size={18} color={C.fg} />
              <Text style={styles.staticRowText}>{t("settings.notifications")}</Text>
              <ChevronRight size={16} color={C.mutedFg} />
            </View>
            <View style={styles.staticRow}>
              <Text style={[styles.staticRowText, { color: C.mutedFg }]}>{t("settings.version")}</Text>
              <Text style={[styles.staticRowText, { color: C.fg, marginLeft: "auto" }]}>
                {Application.nativeApplicationVersion || "dev"}
              </Text>
            </View>
          </View>
        </View>

        {/* Sign out */}
        <Button
          title={t("auth.logout")}
          variant="danger"
          leading={<LogOut size={18} color={C.primaryFg} />}
          onPress={confirmSignOut}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe:   { flex: 1, backgroundColor: C.background },
  scroll: { padding: SPACING.lg, gap: SPACING.lg, paddingBottom: 80 },

  profileCard: {
    flexDirection: "row", alignItems: "center", gap: SPACING.md,
    padding: SPACING.lg,
    backgroundColor: C.card, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: C.cardBorder,
  },
  avatar: {
    width: 54, height: 54, borderRadius: 27,
    backgroundColor: C.primary, alignItems: "center", justifyContent: "center",
  },
  name:  { fontSize: FONT_SIZE.lg, fontWeight: "700", color: C.fg, letterSpacing: -0.3 },
  email: { fontSize: FONT_SIZE.sm, color: C.mutedFg, marginTop: 2 },
  role:  { fontSize: FONT_SIZE.xs, color: C.blue, marginTop: 4, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.5 },

  section: { gap: SPACING.sm },
  sectionTitle: {
    fontSize: FONT_SIZE.xs, fontWeight: "700",
    color: C.mutedFg, textTransform: "uppercase", letterSpacing: 0.7,
    paddingLeft: SPACING.xs,
  },
  card: {
    backgroundColor: C.card, borderRadius: RADIUS.lg,
    borderWidth: 1, borderColor: C.cardBorder, overflow: "hidden",
  },

  row: { flexDirection: "row", alignItems: "center", padding: SPACING.lg, gap: SPACING.md },
  rowText: { flex: 1, color: C.fg, fontSize: FONT_SIZE.base, fontWeight: "500" },
  rowFooter: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: SPACING.lg, paddingBottom: SPACING.md },
  rowFooterText: { color: C.mutedFg, fontSize: FONT_SIZE.xs },
  clockBtn: {
    paddingVertical: 8, paddingHorizontal: 14,
    borderRadius: 99, backgroundColor: C.muted, borderWidth: 1, borderColor: C.divider,
    minHeight: TAP_TARGET as number, alignItems: "center", justifyContent: "center",
  },
  clockBtnOut:  { backgroundColor: C.primary, borderColor: C.primary },
  clockBtnText: { fontSize: FONT_SIZE.sm, fontWeight: "700", color: C.fg },

  langRow: {
    flexDirection: "row", alignItems: "center", gap: SPACING.md,
    padding: SPACING.md, minHeight: TAP_TARGET as number,
    borderBottomWidth: 1, borderBottomColor: C.divider,
  },
  langRowActive: { backgroundColor: C.muted },
  langText: { flex: 1, fontSize: FONT_SIZE.base, color: C.fg, fontWeight: "500" },
  langCheck: { color: C.green, fontSize: FONT_SIZE.lg, fontWeight: "800" },

  staticRow: {
    flexDirection: "row", alignItems: "center", gap: SPACING.md,
    padding: SPACING.md, minHeight: TAP_TARGET as number,
    borderBottomWidth: 1, borderBottomColor: C.divider,
  },
  staticRowText: { fontSize: FONT_SIZE.base, color: C.fg, fontWeight: "500" },
});
