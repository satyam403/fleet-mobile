import { useCallback, useEffect, useState } from "react";
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Link } from "expo-router";
import { useTranslation } from "react-i18next";
import { Plus, FileCheck2, FileX2 } from "lucide-react-native";

import { Spinner } from "../../src/components/Spinner";
import { api } from "../../src/services/api";
import { C, FONT_SIZE, RADIUS, SPACING } from "../../src/theme";

interface Inspection {
  id?: string;
  _id?: string;
  inspection_number?: string;
  inspection_id?: string;
  asset_number?: string;
  overall_status?: string;
  technician_name?: string;
  created_at?: string;
  createdAt?: string;
}

export default function InspectionsScreen() {
  const { t } = useTranslation();
  const [items, setItems] = useState<Inspection[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await api<Inspection[]>("/users/getAllInspections").catch(() => []);
      setItems(Array.isArray(data) ? data : []);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (loading) return <Spinner label={t("common.loading")} />;

  return (
    <SafeAreaView style={styles.safe} edges={["bottom"]}>
      <FlatList
        data={items}
        keyExtractor={(i, idx) => i._id || i.id || i.inspection_number || String(idx)}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={C.fg} />}
        ListEmptyComponent={<Text style={styles.empty}>{t("inspections.none")}</Text>}
        renderItem={({ item }) => <InspectionRow ins={item} />}
        ItemSeparatorComponent={() => <View style={{ height: SPACING.sm }} />}
      />

      {/* Two FABs side-by-side — Quick (compact, daily pre-trip) + DOT (full annual).
          The "as any" on the new quick-inspection-submit href is because Expo
          Router's typed-routes typegen runs when Metro starts; on first build
          after adding a new route it may not be in the generated union yet.
          Safe to remove once typegen has caught up. */}
      <View style={styles.fabRow}>
        <Link href={"/quick-inspection-submit" as any} asChild>
          <Pressable style={[styles.fab, { backgroundColor: C.blue }]}>
            <Plus color={C.primaryFg} size={20} />
            <Text style={styles.fabText}>Quick</Text>
          </Pressable>
        </Link>
        <Link href="/inspection-submit" asChild>
          <Pressable style={styles.fab}>
            <Plus color={C.primaryFg} size={20} />
            <Text style={styles.fabText}>DOT</Text>
          </Pressable>
        </Link>
      </View>
    </SafeAreaView>
  );
}

function InspectionRow({ ins }: { ins: Inspection }) {
  const passed = (ins.overall_status || "").toLowerCase().includes("pass");
  const Icon = passed ? FileCheck2 : FileX2;
  const color = passed ? C.green : C.red;
  return (
    <View style={styles.row}>
      <View style={[styles.iconBubble, { backgroundColor: passed ? C.greenBg : C.redBg }]}>
        <Icon size={20} color={color} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle}>{ins.inspection_number || ins.inspection_id || "—"}</Text>
        <Text style={styles.rowSub}>
          {(ins.asset_number || "—")} · {(ins.technician_name || "—")}
        </Text>
      </View>
      <Text style={[styles.statusBadge, { color, borderColor: color, backgroundColor: passed ? C.greenBg : C.redBg }]}>
        {ins.overall_status || "—"}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe:    { flex: 1, backgroundColor: C.background },
  content: { padding: SPACING.lg, paddingBottom: 100 },
  empty:   { textAlign: "center", color: C.mutedFg, padding: SPACING.xxl, fontSize: FONT_SIZE.sm },
  row: {
    backgroundColor: C.card, padding: SPACING.md,
    borderRadius: RADIUS.md, borderWidth: 1, borderColor: C.cardBorder,
    flexDirection: "row", alignItems: "center", gap: SPACING.md,
  },
  iconBubble: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  rowTitle: { fontSize: FONT_SIZE.base, fontWeight: "700", color: C.fg },
  rowSub:   { fontSize: FONT_SIZE.xs, color: C.mutedFg, marginTop: 2 },
  statusBadge: {
    fontSize: 10, fontWeight: "700", letterSpacing: 0.4,
    paddingHorizontal: SPACING.sm, paddingVertical: 4,
    borderRadius: 99, borderWidth: 1, overflow: "hidden",
    textTransform: "uppercase",
  },
  fabRow: {
    position: "absolute", right: SPACING.lg, bottom: SPACING.lg,
    flexDirection: "row", gap: SPACING.sm,
  },
  fab: {
    flexDirection: "row", alignItems: "center", gap: 6,
    paddingVertical: 12, paddingHorizontal: 16,
    backgroundColor: C.primary,
    borderRadius: 999,
    shadowColor: "#000", shadowOpacity: 0.15, shadowOffset: { width: 0, height: 4 }, shadowRadius: 8,
    elevation: 5,
  },
  fabText: { color: C.primaryFg, fontSize: FONT_SIZE.sm, fontWeight: "600" },
});
