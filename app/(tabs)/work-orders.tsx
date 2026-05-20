import { useCallback, useEffect, useState } from "react";
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { Link, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { Plus, CheckCircle2 } from "lucide-react-native";

import { Spinner } from "../../src/components/Spinner";
import { api } from "../../src/services/api";
import { C, FONT_SIZE, RADIUS, SPACING } from "../../src/theme";

interface WorkOrder {
  _id?: string; id?: string;
  work_order_number: string;
  asset_number?: string;
  vendor?: string;
  status?: string;
  priority?: string;
  issue_description?: string;
  grand_total?: number;
  createdAt?: string;
}

function statusColor(status?: string) {
  const s = (status || "").toLowerCase();
  if (["completed", "invoiced"].includes(s))         return { fg: C.green, bg: C.greenBg,  bd: C.greenBorder };
  if (["in_progress", "in progress"].includes(s))    return { fg: C.blue,  bg: C.blueBg,   bd: C.blueBorder };
  if (["pending", "open"].includes(s))               return { fg: C.amber, bg: C.amberBg,  bd: C.amberBorder };
  return { fg: C.mutedFg, bg: C.muted, bd: C.cardBorder };
}

export default function WorkOrdersScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const [items, setItems] = useState<WorkOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await api<WorkOrder[]>("/users/getMyWorkOrders").catch(() => []);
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
        keyExtractor={(wo, idx) => wo._id || wo.id || wo.work_order_number || String(idx)}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={C.fg} />}
        ListEmptyComponent={<Text style={styles.empty}>{t("workOrders.none")}</Text>}
        renderItem={({ item }) => <WORow wo={item} onPress={() => {
          // Tap a non-completed WO → go to complete screen. Completed WOs are
          // read-only for now; future: WO detail screen.
          if (!/completed|invoiced/i.test(item.status || "")) {
            router.push({ pathname: "/work-order-complete" as any, params: { id: item._id || item.id } });
          }
        }} />}
        ItemSeparatorComponent={() => <View style={{ height: SPACING.sm }} />}
      />

      {/* FAB → create new WO */}
      <Link href={"/work-order-create" as any} asChild>
        <Pressable style={styles.fab}>
          <Plus color={C.primaryFg} size={22} />
          <Text style={styles.fabText}>New</Text>
        </Pressable>
      </Link>
    </SafeAreaView>
  );
}

function WORow({ wo, onPress }: { wo: WorkOrder; onPress: () => void }) {
  const sc = statusColor(wo.status);
  const canComplete = !/completed|invoiced/i.test(wo.status || "");
  return (
    <Pressable onPress={onPress} style={styles.row}>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle}>{wo.work_order_number}</Text>
        <Text style={styles.rowSub}>
          {(wo.asset_number || "—")} · {(wo.vendor || "—")}
        </Text>
        {!!wo.issue_description && (
          <Text style={styles.rowDesc} numberOfLines={2}>{wo.issue_description}</Text>
        )}
      </View>
      <View style={{ alignItems: "flex-end", gap: 6 }}>
        <Text style={[styles.statusBadge, { color: sc.fg, borderColor: sc.bd, backgroundColor: sc.bg }]}>
          {wo.status || "—"}
        </Text>
        {canComplete && <CheckCircle2 size={14} color={C.mutedFg} />}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe:    { flex: 1, backgroundColor: C.background },
  content: { padding: SPACING.lg },
  empty:   { textAlign: "center", color: C.mutedFg, padding: SPACING.xxl, fontSize: FONT_SIZE.sm },
  row: {
    backgroundColor: C.card, padding: SPACING.md,
    borderRadius: RADIUS.md, borderWidth: 1, borderColor: C.cardBorder,
    flexDirection: "row", alignItems: "flex-start", gap: SPACING.md,
  },
  rowTitle: { fontSize: FONT_SIZE.base, fontWeight: "700", color: C.fg, letterSpacing: -0.2 },
  rowSub:   { fontSize: FONT_SIZE.xs, color: C.mutedFg, marginTop: 2 },
  rowDesc:  { fontSize: FONT_SIZE.sm, color: C.fg, marginTop: SPACING.xs, lineHeight: 18 },
  statusBadge: {
    fontSize: 10, fontWeight: "700", letterSpacing: 0.4,
    paddingHorizontal: SPACING.sm, paddingVertical: 4,
    borderRadius: 99, borderWidth: 1, overflow: "hidden",
    textTransform: "uppercase",
  },
  fab: {
    position: "absolute", right: SPACING.lg, bottom: SPACING.lg,
    flexDirection: "row", alignItems: "center", gap: 6,
    paddingVertical: 12, paddingHorizontal: 18,
    backgroundColor: C.primary, borderRadius: 999,
    shadowColor: "#000", shadowOpacity: 0.15, shadowOffset: { width: 0, height: 4 }, shadowRadius: 8,
    elevation: 5,
  },
  fabText: { color: C.primaryFg, fontSize: FONT_SIZE.sm, fontWeight: "600" },
});
