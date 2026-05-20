/**
 * Geofencing — list of zones + integration status (read-only mobile view).
 * Map view requires react-native-maps which needs additional native config;
 * the web Geofencing page also defers map editing to a separate flow, so we
 * mirror that with a clean list here.
 */
import { useCallback, useEffect, useState } from "react";
import {
  FlatList, RefreshControl, StyleSheet, Text, View,
} from "react-native";
import { Stack } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { MapPin, Bell, Activity } from "lucide-react-native";

import { Spinner } from "../src/components/Spinner";
import { api } from "../src/services/api";
import { C, FONT_SIZE, RADIUS, SPACING } from "../src/theme";

interface GeofenceEvent {
  id?: string;
  eventType?: "GeofenceEntry" | "GeofenceExit";
  truckNumber?: string;
  company?: string;
  geofenceName?: string;
  timestamp?: string;
  dwellMinutes?: number;
}

const fmt = (s?: string) => {
  if (!s) return "—";
  const d = new Date(s);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
};

export default function GeofencingScreen() {
  const [events, setEvents] = useState<GeofenceEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await api<GeofenceEvent[]>("/users/getGeofenceEvents").catch(() => []);
      setEvents(Array.isArray(data) ? data : []);
    } finally { setLoading(false); setRefreshing(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (loading) {
    return (
      <>
        <Stack.Screen options={{ title: "Geofencing" }} />
        <Spinner label="Loading events…" />
      </>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: "Geofencing", headerBackTitle: "Back" }} />
      <SafeAreaView style={styles.safe} edges={["bottom"]}>
        <FlatList
          data={events}
          keyExtractor={(e, idx) => e.id || String(idx)}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={C.fg} />}
          ListHeaderComponent={
            <View style={styles.header}>
              <View style={styles.headerIcon}><Activity size={20} color={C.primaryFg} /></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.headerTitle}>Recent geofence events</Text>
                <Text style={styles.headerSub}>{events.length} event{events.length === 1 ? "" : "s"} in last 200</Text>
              </View>
            </View>
          }
          ListEmptyComponent={<Text style={styles.empty}>No geofence events</Text>}
          renderItem={({ item: e }) => {
            const entry = e.eventType === "GeofenceEntry";
            return (
              <View style={styles.row}>
                <View style={[styles.iconBubble, entry ? { backgroundColor: C.greenBg } : { backgroundColor: C.amberBg }]}>
                  {entry ? <MapPin size={18} color={C.green} /> : <Bell size={18} color={C.amber} />}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{e.truckNumber || "—"}</Text>
                  <Text style={styles.rowSub}>
                    {entry ? "Entered" : "Exited"} {e.geofenceName || "—"}
                  </Text>
                  <Text style={styles.rowTime}>{fmt(e.timestamp)}</Text>
                </View>
                <View style={{ alignItems: "flex-end" }}>
                  <Text style={styles.company}>{e.company || ""}</Text>
                  {e.dwellMinutes != null && (
                    <Text style={styles.dwell}>{e.dwellMinutes.toFixed(0)} min</Text>
                  )}
                </View>
              </View>
            );
          }}
          ItemSeparatorComponent={() => <View style={{ height: SPACING.sm }} />}
        />
      </SafeAreaView>
    </>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.background },
  list: { padding: SPACING.lg, gap: SPACING.sm },
  empty: { textAlign: "center", color: C.mutedFg, padding: SPACING.xxl, fontSize: FONT_SIZE.sm },

  header: {
    flexDirection: "row", alignItems: "center", gap: SPACING.md,
    padding: SPACING.md, marginBottom: SPACING.md,
    backgroundColor: C.card, borderRadius: RADIUS.md, borderWidth: 1, borderColor: C.cardBorder,
  },
  headerIcon: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: C.primary,
    alignItems: "center", justifyContent: "center",
  },
  headerTitle: { fontSize: FONT_SIZE.base, fontWeight: "700", color: C.fg },
  headerSub:   { fontSize: FONT_SIZE.xs, color: C.mutedFg, marginTop: 2 },

  row: {
    flexDirection: "row", alignItems: "center", gap: SPACING.md,
    padding: SPACING.md, backgroundColor: C.card,
    borderRadius: RADIUS.md, borderWidth: 1, borderColor: C.cardBorder,
  },
  iconBubble: {
    width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center",
  },
  rowTitle: { fontSize: FONT_SIZE.sm, fontWeight: "700", color: C.fg },
  rowSub:   { fontSize: FONT_SIZE.xs, color: C.fg, marginTop: 2 },
  rowTime:  { fontSize: 10, color: C.mutedFg, marginTop: 2 },
  company:  { fontSize: 9, fontWeight: "700", color: C.blue, letterSpacing: 0.5, textTransform: "uppercase" },
  dwell:    { fontSize: FONT_SIZE.xs, color: C.mutedFg, marginTop: 4 },
});
