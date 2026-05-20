/**
 * Reports — admin-only. Mobile cut-down of the web Reports page.
 * Tabs (Inventory | WorkOrder | Inspection | Invoice) become a horizontal
 * segmented control. Heavy charts are skipped on mobile — KPI cards + list.
 */
import { useEffect, useState } from "react";
import {
  Pressable, ScrollView, StyleSheet, Text, View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";

import { Spinner } from "../../src/components/Spinner";
import { StatCard } from "../../src/components/StatCard";
import { useAuth } from "../../src/contexts/AuthContext";
import { api } from "../../src/services/api";
import { C, FONT_SIZE, RADIUS, SPACING } from "../../src/theme";

type Tab = "workorder" | "inspection" | "invoice" | "inventory";

const TABS: { id: Tab; label: string }[] = [
  { id: "workorder",  label: "Work Orders" },
  { id: "inspection", label: "Inspections" },
  { id: "invoice",    label: "Invoices" },
  { id: "inventory",  label: "Inventory" },
];

const ENDPOINT: Record<Tab, string> = {
  workorder:  "/users/getAllWorkOrdersReport",
  inspection: "/users/getAllInspectionsReport",
  invoice:    "/users/getAllInvoices",
  inventory:  "/users/getInventoryUsageLogsReport",
};

const fmtC = (n: number) =>
  `$${(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function ReportsScreen() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const isAdmin = (user?.role || "").toLowerCase().includes("admin");
  const [tab, setTab] = useState<Tab>("workorder");
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isAdmin) return;
    setLoading(true);
    api<any[]>(ENDPOINT[tab])
      .then(d => setData(Array.isArray(d) ? d : []))
      .catch(() => setData([]))
      .finally(() => setLoading(false));
  }, [tab, isAdmin]);

  if (!isAdmin) {
    return (
      <SafeAreaView style={styles.safe} edges={["bottom"]}>
        <View style={styles.gate}>
          <Text style={styles.gateTitle}>{t("reports.adminOnly")}</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["bottom"]}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabBar}>
        {TABS.map(tg => (
          <Pressable key={tg.id} onPress={() => setTab(tg.id)} style={[styles.tabBtn, tab === tg.id && styles.tabBtnActive]}>
            <Text style={[styles.tabBtnText, tab === tg.id && styles.tabBtnTextActive]}>{tg.label}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {loading ? <Spinner /> : (
        <ScrollView contentContainerStyle={styles.content}>
          <Summary tab={tab} data={data} />

          {data.length === 0 ? (
            <Text style={styles.empty}>No data</Text>
          ) : (
            data.slice(0, 50).map((row, i) => <ReportRow key={i} tab={tab} row={row} />)
          )}
          {data.length > 50 && (
            <Text style={styles.more}>Showing top 50 of {data.length}. Use the web app for full reports.</Text>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

function Summary({ tab, data }: { tab: Tab; data: any[] }) {
  if (tab === "workorder") {
    const total = data.length;
    const completed = data.filter(d => /completed|invoiced/i.test(d.status || "")).length;
    const pending   = data.filter(d => /pending|open/i.test(d.status || "")).length;
    const inProg    = data.filter(d => /in.?progress/i.test(d.status || "")).length;
    const cost = data.reduce((s, d) => s + (d.grand_total || 0), 0);
    return (
      <View style={styles.statGrid}>
        <StatCard label="Total"      value={total}     color={C.blue}   background={C.blueBg}   border={C.blueBorder} />
        <StatCard label="Completed"  value={completed} color={C.green}  background={C.greenBg}  border={C.greenBorder} />
        <StatCard label="In Progress" value={inProg}   color={C.purple} background={C.purpleBg} border={C.purpleBorder} />
        <StatCard label="Pending"    value={pending}   color={C.amber}  background={C.amberBg}  border={C.amberBorder} />
        <StatCard label="Revenue"    value={fmtC(cost)} color={C.green} background={C.greenBg}  border={C.greenBorder} />
      </View>
    );
  }
  if (tab === "inspection") {
    const total  = data.length;
    const passed = data.filter(d => /pass/i.test(d.overall_status || "")).length;
    const failed = data.filter(d => /fail/i.test(d.overall_status || "")).length;
    return (
      <View style={styles.statGrid}>
        <StatCard label="Total"  value={total}  color={C.blue}  background={C.blueBg}  border={C.blueBorder} />
        <StatCard label="Passed" value={passed} color={C.green} background={C.greenBg} border={C.greenBorder} />
        <StatCard label="Failed" value={failed} color={C.red}   background={C.redBg}   border={C.redBorder} />
      </View>
    );
  }
  if (tab === "invoice") {
    const total   = data.length;
    const revenue = data.reduce((s, d) => s + (d.grand_total  || 0), 0);
    const labor   = data.reduce((s, d) => s + (d.labor_cost   || 0), 0);
    const parts   = data.reduce((s, d) => s + (d.parts_cost   || 0), 0);
    return (
      <View style={styles.statGrid}>
        <StatCard label="Invoices" value={total}        color={C.blue}   background={C.blueBg}   border={C.blueBorder} />
        <StatCard label="Revenue"  value={fmtC(revenue)} color={C.green}  background={C.greenBg}  border={C.greenBorder} />
        <StatCard label="Labor"    value={fmtC(labor)}   color={C.purple} background={C.purpleBg} border={C.purpleBorder} />
        <StatCard label="Parts"    value={fmtC(parts)}   color={C.amber}  background={C.amberBg}  border={C.amberBorder} />
      </View>
    );
  }
  // inventory usage logs
  const totalCost  = data.reduce((s, d) => s + (d.totalCost  || 0), 0);
  const totalParts = data.reduce((s, d) => s + (d.totalParts || 0), 0);
  return (
    <View style={styles.statGrid}>
      <StatCard label="Logs"  value={data.length}        color={C.blue}  background={C.blueBg}  border={C.blueBorder} />
      <StatCard label="Cost"  value={fmtC(totalCost)}    color={C.green} background={C.greenBg} border={C.greenBorder} />
      <StatCard label="Units" value={totalParts}         color={C.amber} background={C.amberBg} border={C.amberBorder} />
    </View>
  );
}

function ReportRow({ tab, row }: { tab: Tab; row: any }) {
  let title = "";
  let sub   = "";
  let trailing = "";
  if (tab === "workorder")  { title = row.work_order_number || "—"; sub = `${row.asset_number || "—"} · ${row.vendor || "—"}`; trailing = fmtC(row.grand_total || 0); }
  if (tab === "inspection") { title = row.inspection_number || "—"; sub = `${row.asset_number || "—"} · ${row.technician_name || "—"}`; trailing = row.overall_status || "—"; }
  if (tab === "invoice")    { title = row.invoice_number || "—"; sub = `${row.owner_name || "—"} · ${row.payment_type || "—"}`; trailing = fmtC(row.grand_total || 0); }
  if (tab === "inventory")  { title = row.woNumber || "—"; sub = `${row.assetNumber || "—"} · ${row.completedBy || "—"}`; trailing = fmtC(row.totalCost || 0); }
  return (
    <View style={styles.row}>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle}>{title}</Text>
        <Text style={styles.rowSub}>{sub}</Text>
      </View>
      <Text style={styles.rowTrailing}>{trailing}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe:    { flex: 1, backgroundColor: C.background },
  gate:    { flex: 1, justifyContent: "center", alignItems: "center", padding: SPACING.xxl },
  gateTitle: { fontSize: FONT_SIZE.lg, color: C.mutedFg, fontWeight: "600" },
  tabBar: { paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm, gap: SPACING.sm },
  tabBtn: {
    paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm,
    borderRadius: 99, borderWidth: 1, borderColor: C.divider,
    backgroundColor: C.card,
  },
  tabBtnActive:    { borderColor: C.primary, backgroundColor: C.primary },
  tabBtnText:      { fontSize: FONT_SIZE.sm, fontWeight: "600", color: C.fg },
  tabBtnTextActive:{ color: C.primaryFg },
  content: { padding: SPACING.md, gap: SPACING.md, paddingBottom: 80 },
  statGrid: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.md },
  empty:   { textAlign: "center", color: C.mutedFg, padding: SPACING.xxl, fontSize: FONT_SIZE.sm },
  more:    { textAlign: "center", color: C.mutedFg, fontSize: FONT_SIZE.xs, marginTop: SPACING.lg },
  row: {
    backgroundColor: C.card, padding: SPACING.md,
    borderRadius: RADIUS.md, borderWidth: 1, borderColor: C.cardBorder,
    flexDirection: "row", alignItems: "center", gap: SPACING.md,
  },
  rowTitle:    { fontSize: FONT_SIZE.sm, fontWeight: "700", color: C.fg },
  rowSub:      { fontSize: FONT_SIZE.xs, color: C.mutedFg, marginTop: 2 },
  rowTrailing: { fontSize: FONT_SIZE.sm, fontWeight: "700", color: C.green },
});
