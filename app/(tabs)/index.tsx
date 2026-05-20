/**
 * Dashboard — KPI cards + recent work orders.
 * Mirrors the layout of the web Dashboard at a smaller scale (mobile-first).
 */
import { useCallback, useEffect, useState } from "react";
import {
  FlatList, RefreshControl, StyleSheet, Text, View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import Toast from "react-native-toast-message";
import { ChevronRight } from "lucide-react-native";

import { StatCard } from "../../src/components/StatCard";
import { Spinner } from "../../src/components/Spinner";
import { api, ApiError } from "../../src/services/api";
import { C, FONT_SIZE, RADIUS, SPACING } from "../../src/theme";

interface WorkOrder {
  _id?: string; id?: string;
  work_order_number: string;
  asset_number?: string;
  vendor?: string;
  status?: string;
  start_time?: string;
  grand_total?: number;
}

interface DashboardStats {
  trailers?: number;
  trucks?: number;
  inventoryUsed?: number;
  inventoryLow?: number;
  inspectionsPending?: number;
}

export default function DashboardScreen() {
  const { t } = useTranslation();
  const [stats, setStats] = useState<DashboardStats>({});
  const [orders, setOrders] = useState<WorkOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      // Pull a few endpoints in parallel — partial failures are tolerated
      // (the backend returns 200 with `{data: ...}` ApiResponse wrapping).
      const [trailers, trucks, inventory, workOrders] = await Promise.all([
        api<any[]>("/users/getTrailersdashboard").catch(() => []),
        api<any[]>("/users/getTrucksdashboard").catch(() => []),
        api<any>("/users/getInventorydashboard").catch(() => null),
        api<WorkOrder[]>("/users/getMyWorkOrders").catch(() => []),
      ]);

      setStats({
        trailers: Array.isArray(trailers) ? trailers.length : 0,
        trucks:   Array.isArray(trucks)   ? trucks.length   : 0,
        inventoryUsed: inventory?.totalUsed ?? inventory?.used ?? 0,
        inventoryLow:  inventory?.lowStockCount ?? 0,
        inspectionsPending: inventory?.inspectionsPending ?? 0,
      });
      setOrders(Array.isArray(workOrders) ? workOrders.slice(0, 5) : []);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return; // AuthContext handles
      Toast.show({ type: "error", text1: t("common.error"), text2: (err as Error).message });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [t]);

  useEffect(() => { load(); }, [load]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    load();
  }, [load]);

  if (loading) return <Spinner label={t("common.loading")} />;

  return (
    <SafeAreaView style={styles.safe} edges={["bottom"]}>
      <FlatList
        data={orders}
        keyExtractor={(wo) => wo._id || wo.id || wo.work_order_number}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={C.fg} />}
        ListHeaderComponent={
          <>
            <View style={styles.statsGrid}>
              <StatCard label={t("dashboard.totalTrailers")}      value={stats.trailers ?? 0}  color={C.blue}   background={C.blueBg}   border={C.blueBorder} />
              <StatCard label="Trucks"                            value={stats.trucks ?? 0}    color={C.purple} background={C.purpleBg} border={C.purpleBorder} />
            </View>
            <View style={styles.statsGrid}>
              <StatCard label={t("dashboard.inspectionsPending")} value={stats.inspectionsPending ?? 0} color={C.amber} background={C.amberBg} border={C.amberBorder} />
              <StatCard label={t("dashboard.inventoryLow")}       value={stats.inventoryLow ?? 0}       color={C.red}   background={C.redBg}   border={C.redBorder} />
            </View>
            <Text style={styles.sectionTitle}>{t("dashboard.recentWorkOrders")}</Text>
          </>
        }
        ListEmptyComponent={<Text style={styles.empty}>{t("workOrders.none")}</Text>}
        renderItem={({ item }) => <WorkOrderRow wo={item} />}
        ItemSeparatorComponent={() => <View style={{ height: SPACING.sm }} />}
      />
    </SafeAreaView>
  );
}

function WorkOrderRow({ wo }: { wo: WorkOrder }) {
  return (
    <View style={styles.row}>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle}>{wo.work_order_number}</Text>
        <Text style={styles.rowSub}>
          {(wo.asset_number || "—")} · {(wo.vendor || "—")} · {(wo.status || "—")}
        </Text>
      </View>
      <ChevronRight size={18} color={C.mutedFg} />
    </View>
  );
}

const styles = StyleSheet.create({
  safe:    { flex: 1, backgroundColor: C.background },
  content: { padding: SPACING.lg, gap: SPACING.md },
  statsGrid: { flexDirection: "row", gap: SPACING.md },
  sectionTitle: {
    fontSize: FONT_SIZE.lg, fontWeight: "700",
    color: C.fg, marginTop: SPACING.lg, marginBottom: SPACING.xs,
    letterSpacing: -0.3,
  },
  row: {
    backgroundColor: C.card,
    padding: SPACING.lg,
    borderRadius: RADIUS.md,
    borderWidth: 1, borderColor: C.cardBorder,
    flexDirection: "row", alignItems: "center", gap: SPACING.md,
  },
  rowTitle: { fontSize: FONT_SIZE.base, fontWeight: "700", color: C.fg },
  rowSub:   { fontSize: FONT_SIZE.xs, color: C.mutedFg, marginTop: 2 },
  empty:    { textAlign: "center", color: C.mutedFg, padding: SPACING.xxl, fontSize: FONT_SIZE.sm },
});
