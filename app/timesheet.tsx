/**
 * Timesheet — admin-only mechanic attendance.
 * Two modes: Overview (per-mechanic aggregate) + Detail (raw sessions).
 *
 * Sessions are derived client-side: pair each clock-in with the next clock-out
 * by the same user. Mirrors the web `timesheet.tsx` logic at smaller scale.
 */
import { useEffect, useMemo, useState } from "react";
import {
  Pressable, ScrollView, StyleSheet, Text, View,
} from "react-native";
import { Stack } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { ChevronDown, ChevronUp, Clock, User as UserIcon } from "lucide-react-native";

import { Spinner } from "../src/components/Spinner";
import { StatCard } from "../src/components/StatCard";
import { useAuth } from "../src/contexts/AuthContext";
import { api } from "../src/services/api";
import { C, FONT_SIZE, RADIUS, SPACING } from "../src/theme";

interface AttendanceEvent {
  _id?: string;
  user?: { _id?: string; name?: string; email?: string };
  type?: "clock-in" | "clock-out";
  timestamp?: string;
  latitude?: number;
  longitude?: number;
}

interface Session {
  user: string;
  email: string;
  in:  string;
  out: string | null;
  hours: number;
}

function pairSessions(events: AttendanceEvent[]): Session[] {
  const byUser: Record<string, AttendanceEvent[]> = {};
  for (const ev of events) {
    const key = ev.user?._id || ev.user?.email || "unknown";
    if (!byUser[key]) byUser[key] = [];
    byUser[key].push(ev);
  }
  const sessions: Session[] = [];
  for (const userKey of Object.keys(byUser)) {
    const evs = byUser[userKey].slice().sort((a, b) =>
      new Date(a.timestamp || 0).getTime() - new Date(b.timestamp || 0).getTime()
    );
    let openIn: AttendanceEvent | null = null;
    for (const ev of evs) {
      if (ev.type === "clock-in") {
        if (openIn) {
          // unmatched previous in — record as incomplete
          sessions.push({
            user: openIn.user?.name || "—",
            email: openIn.user?.email || "",
            in: openIn.timestamp || "",
            out: null,
            hours: 0,
          });
        }
        openIn = ev;
      } else if (ev.type === "clock-out") {
        if (openIn) {
          const inT  = new Date(openIn.timestamp || 0).getTime();
          const outT = new Date(ev.timestamp || 0).getTime();
          const hours = Math.max(0, (outT - inT) / 3_600_000);
          sessions.push({
            user: openIn.user?.name || ev.user?.name || "—",
            email: openIn.user?.email || ev.user?.email || "",
            in:  openIn.timestamp || "",
            out: ev.timestamp || null,
            hours,
          });
          openIn = null;
        }
      }
    }
    if (openIn) sessions.push({
      user: openIn.user?.name || "—",
      email: openIn.user?.email || "",
      in: openIn.timestamp || "",
      out: null, hours: 0,
    });
  }
  return sessions.sort((a, b) =>
    new Date(b.in || 0).getTime() - new Date(a.in || 0).getTime()
  );
}

const fmtDate = (s: string | null) => {
  if (!s) return "—";
  const d = new Date(s);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
};

export default function TimesheetScreen() {
  const { user } = useAuth();
  const isAdmin = (user?.role || "").toLowerCase().includes("admin");
  const [mode, setMode] = useState<"overview" | "detail">("overview");
  const [events, setEvents] = useState<AttendanceEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!isAdmin) { setLoading(false); return; }
    api<AttendanceEvent[]>("/users/getAllAttendance")
      .then(d => setEvents(Array.isArray(d) ? d : []))
      .catch(() => setEvents([]))
      .finally(() => setLoading(false));
  }, [isAdmin]);

  const sessions = useMemo(() => pairSessions(events), [events]);
  const perMechanic = useMemo(() => {
    const m: Record<string, { user: string; email: string; totalHours: number; sessionCount: number; incomplete: number }> = {};
    for (const s of sessions) {
      const key = s.email || s.user;
      if (!m[key]) m[key] = { user: s.user, email: s.email, totalHours: 0, sessionCount: 0, incomplete: 0 };
      m[key].totalHours += s.hours;
      m[key].sessionCount++;
      if (!s.out) m[key].incomplete++;
    }
    return Object.values(m).sort((a, b) => b.totalHours - a.totalHours);
  }, [sessions]);

  const totalHours = sessions.reduce((s, x) => s + x.hours, 0);

  function toggleExpand(key: string) {
    setExpanded(prev => {
      const n = new Set(prev);
      if (n.has(key)) n.delete(key); else n.add(key);
      return n;
    });
  }

  if (!isAdmin) {
    return (
      <>
        <Stack.Screen options={{ title: "Timesheet" }} />
        <SafeAreaView style={styles.safe}>
          <View style={styles.gate}>
            <Text style={styles.gateText}>Admin access required</Text>
          </View>
        </SafeAreaView>
      </>
    );
  }

  if (loading) {
    return (
      <>
        <Stack.Screen options={{ title: "Timesheet" }} />
        <Spinner label="Loading attendance…" />
      </>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: "Timesheet", headerBackTitle: "Back" }} />
      <SafeAreaView style={styles.safe} edges={["bottom"]}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.statGrid}>
            <StatCard label="Mechanics"    value={perMechanic.length} color={C.blue}   background={C.blueBg}   border={C.blueBorder} />
            <StatCard label="Sessions"     value={sessions.length}    color={C.purple} background={C.purpleBg} border={C.purpleBorder} />
            <StatCard label="Hours total"  value={totalHours.toFixed(1)} color={C.green}  background={C.greenBg}  border={C.greenBorder} />
          </View>

          <View style={styles.segGroup}>
            {(["overview", "detail"] as const).map(t => (
              <Pressable key={t} onPress={() => setMode(t)} style={[styles.segBtn, mode === t && styles.segBtnActive]}>
                <Text style={[styles.segBtnText, mode === t && styles.segBtnTextActive]}>
                  {t === "overview" ? "Overview" : "All sessions"}
                </Text>
              </Pressable>
            ))}
          </View>

          {mode === "overview"
            ? perMechanic.length === 0
              ? <Text style={styles.empty}>No attendance data</Text>
              : perMechanic.map(m => {
                  const isOpen = expanded.has(m.email || m.user);
                  const userSessions = sessions.filter(s => (s.email || s.user) === (m.email || m.user));
                  return (
                    <View key={m.email || m.user} style={styles.card}>
                      <Pressable onPress={() => toggleExpand(m.email || m.user)} style={styles.cardHead}>
                        <View style={styles.avatar}><UserIcon size={16} color={C.primaryFg} /></View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.cardTitle}>{m.user}</Text>
                          <Text style={styles.cardSub}>{m.sessionCount} sessions · {m.incomplete} incomplete</Text>
                        </View>
                        <Text style={styles.cardHours}>{m.totalHours.toFixed(1)}h</Text>
                        {isOpen ? <ChevronUp size={16} color={C.mutedFg} /> : <ChevronDown size={16} color={C.mutedFg} />}
                      </Pressable>
                      {isOpen && (
                        <View style={styles.sessionList}>
                          {userSessions.map((s, i) => (
                            <View key={i} style={styles.sessionRow}>
                              <Clock size={14} color={C.mutedFg} />
                              <View style={{ flex: 1 }}>
                                <Text style={styles.sessionText}>{fmtDate(s.in)} → {fmtDate(s.out)}</Text>
                              </View>
                              <Text style={[styles.sessionHours, !s.out && { color: C.amber }]}>{s.out ? `${s.hours.toFixed(1)}h` : "open"}</Text>
                            </View>
                          ))}
                        </View>
                      )}
                    </View>
                  );
                })
            : sessions.length === 0
              ? <Text style={styles.empty}>No sessions</Text>
              : sessions.map((s, i) => (
                  <View key={i} style={styles.sessionCard}>
                    <View style={styles.avatar}><UserIcon size={14} color={C.primaryFg} /></View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardTitle}>{s.user}</Text>
                      <Text style={styles.cardSub}>{fmtDate(s.in)} → {fmtDate(s.out)}</Text>
                    </View>
                    <Text style={[styles.cardHours, !s.out && { color: C.amber }]}>
                      {s.out ? `${s.hours.toFixed(1)}h` : "open"}
                    </Text>
                  </View>
                ))
          }
        </ScrollView>
      </SafeAreaView>
    </>
  );
}

const styles = StyleSheet.create({
  safe:   { flex: 1, backgroundColor: C.background },
  scroll: { padding: SPACING.lg, gap: SPACING.md, paddingBottom: 80 },
  gate:   { flex: 1, justifyContent: "center", alignItems: "center" },
  gateText: { fontSize: FONT_SIZE.lg, color: C.mutedFg, fontWeight: "600" },
  empty:  { textAlign: "center", color: C.mutedFg, padding: SPACING.xxl, fontSize: FONT_SIZE.sm },

  statGrid: { flexDirection: "row", gap: SPACING.md },

  segGroup: { flexDirection: "row", gap: SPACING.sm },
  segBtn: {
    flex: 1, padding: SPACING.sm, borderRadius: RADIUS.md,
    borderWidth: 1.5, borderColor: C.divider, backgroundColor: C.card, alignItems: "center",
  },
  segBtnActive: { backgroundColor: C.primary, borderColor: C.primary },
  segBtnText:   { fontSize: FONT_SIZE.sm, fontWeight: "600", color: C.fg },
  segBtnTextActive: { color: C.primaryFg },

  card: {
    backgroundColor: C.card, borderRadius: RADIUS.md,
    borderWidth: 1, borderColor: C.cardBorder, overflow: "hidden",
  },
  cardHead: {
    flexDirection: "row", alignItems: "center", gap: SPACING.md,
    padding: SPACING.md,
  },
  cardTitle: { fontSize: FONT_SIZE.base, fontWeight: "700", color: C.fg },
  cardSub:   { fontSize: FONT_SIZE.xs, color: C.mutedFg, marginTop: 2 },
  cardHours: { fontSize: FONT_SIZE.base, fontWeight: "700", color: C.green, fontVariant: ["tabular-nums"] },
  avatar: {
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: C.primary, alignItems: "center", justifyContent: "center",
  },

  sessionList: { borderTopWidth: 1, borderTopColor: C.divider, padding: SPACING.sm },
  sessionRow: {
    flexDirection: "row", alignItems: "center", gap: SPACING.sm,
    paddingVertical: 8, paddingHorizontal: SPACING.sm,
  },
  sessionText:  { fontSize: FONT_SIZE.xs, color: C.fg },
  sessionHours: { fontSize: FONT_SIZE.xs, fontWeight: "700", color: C.green, fontVariant: ["tabular-nums"] },

  sessionCard: {
    flexDirection: "row", alignItems: "center", gap: SPACING.md,
    padding: SPACING.md, backgroundColor: C.card,
    borderRadius: RADIUS.md, borderWidth: 1, borderColor: C.cardBorder,
  },
});
