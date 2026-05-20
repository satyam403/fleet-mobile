/**
 * Complete Work Order — labor hours + parts + payment + invoice generation.
 *
 * Picks WO by ?id=... query param. Loads the WO + inventory, lets user add
 * parts used (with quantity), enter labor hours + hourly rate, choose payment
 * type, then computes grand total (labor + parts + tax + CC fee).
 *
 * POST → /users/completeWorkOrder/:id  (backend creates Invoice + deducts inventory).
 */
import { useEffect, useMemo, useState } from "react";
import {
  Alert, KeyboardAvoidingView, Modal, Platform, Pressable,
  ScrollView, StyleSheet, Text, TextInput, View,
} from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Plus, Trash2, X, Search, Package } from "lucide-react-native";
import Toast from "react-native-toast-message";

import { Button } from "../src/components/Button";
import { Input } from "../src/components/Input";
import { Spinner } from "../src/components/Spinner";
import { api } from "../src/services/api";
import { C, FONT_SIZE, RADIUS, SPACING, TAP_TARGET } from "../src/theme";

// Defaults — mirror the web `workordercomplete.tsx` constants.
const LABOR_RATE_DEFAULT = 120;
const SALES_TAX_RATE = 0.10;
const CC_FEE_RATE    = 0.035;

const PAYMENT_TYPES = ["Cash", "Credit Card", "Check", "Wire Transfer", "Other"] as const;
type PaymentType = typeof PAYMENT_TYPES[number];

interface WorkOrder {
  _id?: string; id?: string;
  work_order_number?: string;
  asset_number?: string;
  asset_type?: string;
  vendor?: string;
  issue_description?: string;
}

interface InventoryItem {
  airtableId?: string;
  id?: string;
  partName?: string;
  partNumber?: string;
  pricePerPart?: number;
  quantity?: number;
}

interface LineItem {
  itemId: string;
  partName: string;
  partNumber: string;
  pricePerPart: number;
  quantity: number;
}

const fmtC = (n: number) => `$${(n || 0).toFixed(2)}`;

export default function WorkOrderCompleteScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();

  const [wo, setWo] = useState<WorkOrder | null>(null);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [laborHours, setLaborHours] = useState("0");
  const [laborRate,  setLaborRate]  = useState(String(LABOR_RATE_DEFAULT));
  const [payment, setPayment] = useState<PaymentType>("Cash");
  const [parts, setParts] = useState<LineItem[]>([]);
  const [completionNote, setCompletionNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const [woList, inv] = await Promise.all([
          api<any[]>("/users/getAllWorkOrders").catch(() => []),
          api<any>("/users/getInventorywork").catch(() => null),
        ]);
        const found = (Array.isArray(woList) ? woList : []).find((w: any) => w._id === id || w.id === id);
        setWo(found || null);
        const invArr = Array.isArray(inv) ? inv : (inv?.data ?? []);
        setInventory(Array.isArray(invArr) ? invArr : []);
      } finally { setLoading(false); }
    })();
  }, [id]);

  const totals = useMemo(() => {
    const lh = parseFloat(laborHours) || 0;
    const lr = parseFloat(laborRate)  || 0;
    const labor = lh * lr;
    const partsCost = parts.reduce((s, p) => s + p.pricePerPart * p.quantity, 0);
    const subtotal = labor + partsCost;
    const tax  = subtotal * SALES_TAX_RATE;
    const cc   = payment === "Credit Card" ? subtotal * CC_FEE_RATE : 0;
    const total = subtotal + tax + cc;
    return { labor, partsCost, subtotal, tax, cc, total };
  }, [laborHours, laborRate, parts, payment]);

  const filteredInv = useMemo(() => {
    if (!pickerQuery.trim()) return inventory.slice(0, 30);
    const q = pickerQuery.toLowerCase();
    return inventory.filter(it =>
      (it.partName || "").toLowerCase().includes(q) ||
      (it.partNumber || "").toLowerCase().includes(q)
    ).slice(0, 30);
  }, [inventory, pickerQuery]);

  function addPart(item: InventoryItem) {
    const itemId = item.airtableId || item.id || "";
    setParts(prev => {
      const existing = prev.find(p => p.itemId === itemId);
      if (existing) return prev.map(p => p.itemId === itemId ? { ...p, quantity: p.quantity + 1 } : p);
      return [...prev, {
        itemId,
        partName: item.partName || "—",
        partNumber: item.partNumber || "",
        pricePerPart: item.pricePerPart || 0,
        quantity: 1,
      }];
    });
    setPickerOpen(false);
    setPickerQuery("");
  }

  function updateQty(itemId: string, delta: number) {
    setParts(prev => prev.flatMap(p => {
      if (p.itemId !== itemId) return [p];
      const newQty = p.quantity + delta;
      if (newQty <= 0) return [];
      return [{ ...p, quantity: newQty }];
    }));
  }

  async function submit() {
    if (!wo) return;
    if (totals.labor === 0 && parts.length === 0) {
      return Toast.show({ type: "error", text1: "Add labor hours or parts" });
    }
    setSubmitting(true);
    try {
      // Two-step submission mirrors the web flow:
      // 1) POST /users/completeWorkOrder/:id   (updates WO + creates Invoice + Airtable sync)
      // 2) POST /users/log                    (logs inventory usage for the report)
      await api(`/users/completeWorkOrder/${wo._id || wo.id}`, {
        method: "POST",
        body: {
          status: "completed",
          completed_at: new Date().toISOString(),
          labor_hours: parseFloat(laborHours) || 0,
          labor_rate:  parseFloat(laborRate) || 0,
          labor_cost:  totals.labor,
          parts_cost:  totals.partsCost,
          sales_tax:   totals.tax,
          credit_card_fee: totals.cc,
          grand_total: totals.total,
          payment_type: payment,
          inventory_parts: parts.map(p => ({
            itemId: p.itemId, partName: p.partName, partNumber: p.partNumber,
            qty: p.quantity, pricePerPart: p.pricePerPart, lineTotal: p.quantity * p.pricePerPart,
          })),
          completion_note: completionNote,
        },
      });

      // Best-effort usage log (non-fatal if it fails — completeWorkOrder already synced Airtable)
      if (parts.length > 0) {
        api("/users/log", {
          method: "POST",
          body: {
            woId:        wo._id || wo.id,
            woNumber:    wo.work_order_number,
            assetNumber: wo.asset_number,
            vendor:      wo.vendor,
            completionNote,
            usedItems:   parts.map(p => ({
              itemId: p.itemId, partName: p.partName, partNumber: p.partNumber,
              qty: p.quantity, pricePerPart: p.pricePerPart,
            })),
          },
        }).catch(() => { /* non-fatal */ });
      }

      Toast.show({ type: "success", text1: "Work order completed", text2: `Total: ${fmtC(totals.total)}` });
      router.back();
    } catch (e: any) {
      Alert.alert("Failed to complete", e.message || "Network error");
    } finally { setSubmitting(false); }
  }

  if (loading) {
    return (
      <>
        <Stack.Screen options={{ title: "Complete Work Order" }} />
        <Spinner label="Loading work order…" />
      </>
    );
  }

  if (!wo) {
    return (
      <>
        <Stack.Screen options={{ title: "Not found" }} />
        <SafeAreaView style={styles.safe}>
          <Text style={styles.empty}>Work order not found.</Text>
        </SafeAreaView>
      </>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: `Complete ${wo.work_order_number}`, headerBackTitle: "Back" }} />
      <SafeAreaView style={styles.safe} edges={["bottom"]}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">

            {/* WO summary */}
            <View style={styles.woCard}>
              <Text style={styles.woNumber}>{wo.work_order_number}</Text>
              <Text style={styles.woSub}>{wo.asset_number} · {wo.vendor || "—"}</Text>
              {!!wo.issue_description && <Text style={styles.woDesc}>{wo.issue_description}</Text>}
            </View>

            {/* Labor */}
            <Text style={styles.sectionTitle}>Labor</Text>
            <View style={{ flexDirection: "row", gap: SPACING.md }}>
              <View style={{ flex: 1 }}>
                <Input label="Hours" value={laborHours} onChangeText={setLaborHours} keyboardType="decimal-pad" />
              </View>
              <View style={{ flex: 1 }}>
                <Input label="Rate $/hr" value={laborRate} onChangeText={setLaborRate} keyboardType="decimal-pad" />
              </View>
            </View>
            <Text style={styles.computedRow}>= {fmtC(totals.labor)}</Text>

            {/* Parts */}
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Parts used</Text>
              <Pressable onPress={() => setPickerOpen(true)} style={styles.addBtn}>
                <Plus size={16} color={C.primaryFg} />
                <Text style={styles.addBtnText}>Add part</Text>
              </Pressable>
            </View>

            {parts.length === 0 ? (
              <Text style={styles.empty}>No parts added</Text>
            ) : parts.map(p => (
              <View key={p.itemId} style={styles.partRow}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.partName}>{p.partName}</Text>
                  <Text style={styles.partSub}>{p.partNumber} · {fmtC(p.pricePerPart)}</Text>
                </View>
                <View style={styles.qtyGroup}>
                  <Pressable onPress={() => updateQty(p.itemId, -1)} style={styles.qtyBtn}>
                    <Text style={styles.qtyBtnText}>−</Text>
                  </Pressable>
                  <Text style={styles.qtyValue}>{p.quantity}</Text>
                  <Pressable onPress={() => updateQty(p.itemId, +1)} style={styles.qtyBtn}>
                    <Text style={styles.qtyBtnText}>+</Text>
                  </Pressable>
                </View>
                <Text style={styles.partTotal}>{fmtC(p.pricePerPart * p.quantity)}</Text>
                <Pressable onPress={() => setParts(prev => prev.filter(x => x.itemId !== p.itemId))}>
                  <Trash2 size={16} color={C.red} />
                </Pressable>
              </View>
            ))}

            {/* Payment */}
            <Text style={styles.sectionTitle}>Payment</Text>
            <View style={styles.payGrid}>
              {PAYMENT_TYPES.map(pt => (
                <Pressable key={pt} onPress={() => setPayment(pt)}
                  style={[styles.payBtn, payment === pt && styles.payBtnActive]}>
                  <Text style={[styles.payBtnText, payment === pt && { color: C.primaryFg }]}>{pt}</Text>
                </Pressable>
              ))}
            </View>

            <Input label="Completion note (optional)" value={completionNote} onChangeText={setCompletionNote}
                   multiline style={{ minHeight: 60, textAlignVertical: "top" }} />

            {/* Totals */}
            <View style={styles.totalsCard}>
              <Totals label="Labor"     value={fmtC(totals.labor)} />
              <Totals label="Parts"     value={fmtC(totals.partsCost)} />
              <Totals label="Subtotal"  value={fmtC(totals.subtotal)} />
              <Totals label="Tax (10%)" value={fmtC(totals.tax)} />
              {payment === "Credit Card" && <Totals label="CC fee (3.5%)" value={fmtC(totals.cc)} />}
              <View style={styles.totalsDivider} />
              <Totals label="GRAND TOTAL" value={fmtC(totals.total)} big />
            </View>

            <Button title={submitting ? "Completing…" : "Complete & invoice"} onPress={submit} loading={submitting} />
          </ScrollView>
        </KeyboardAvoidingView>

        {/* Inventory picker modal */}
        <Modal visible={pickerOpen} animationType="slide" transparent onRequestClose={() => setPickerOpen(false)}>
          <View style={styles.modalRoot}>
            <View style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Add part</Text>
                <Pressable onPress={() => setPickerOpen(false)} hitSlop={10}>
                  <X size={20} color={C.fg} />
                </Pressable>
              </View>
              <View style={styles.searchBar}>
                <Search size={16} color={C.mutedFg} />
                <TextInput
                  value={pickerQuery} onChangeText={setPickerQuery}
                  placeholder="Search part…" placeholderTextColor={C.placeholder}
                  style={styles.searchInput} autoFocus
                />
              </View>
              <ScrollView style={{ maxHeight: 400 }}>
                {filteredInv.length === 0
                  ? <Text style={styles.empty}>No parts match</Text>
                  : filteredInv.map(it => (
                    <Pressable key={it.airtableId || it.id} onPress={() => addPart(it)} style={styles.invRow}>
                      <View style={styles.invThumb}><Package size={18} color={C.mutedFg} /></View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.partName}>{it.partName || "—"}</Text>
                        <Text style={styles.partSub}>{it.partNumber || "—"} · qty {it.quantity ?? "—"}</Text>
                      </View>
                      <Text style={styles.partTotal}>{fmtC(it.pricePerPart || 0)}</Text>
                    </Pressable>
                  ))
                }
              </ScrollView>
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    </>
  );
}

function Totals({ label, value, big = false }: { label: string; value: string; big?: boolean }) {
  return (
    <View style={styles.totalsRow}>
      <Text style={[styles.totalsLabel, big && { fontSize: FONT_SIZE.base, fontWeight: "800", color: C.fg }]}>{label}</Text>
      <Text style={[styles.totalsValue, big && { fontSize: FONT_SIZE.lg, color: C.green, fontWeight: "800" }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.background },
  scroll: { padding: SPACING.lg, gap: SPACING.md, paddingBottom: 80 },
  empty: { textAlign: "center", color: C.mutedFg, padding: SPACING.xxl, fontSize: FONT_SIZE.sm },

  woCard: {
    backgroundColor: C.card, padding: SPACING.md,
    borderRadius: RADIUS.md, borderWidth: 1, borderColor: C.cardBorder,
  },
  woNumber: { fontSize: FONT_SIZE.lg, fontWeight: "700", color: C.blue, letterSpacing: -0.3 },
  woSub:    { fontSize: FONT_SIZE.xs, color: C.mutedFg, marginTop: 2 },
  woDesc:   { fontSize: FONT_SIZE.sm, color: C.fg, marginTop: SPACING.sm, lineHeight: 18 },

  sectionTitle: {
    fontSize: FONT_SIZE.lg, fontWeight: "700",
    color: C.fg, letterSpacing: -0.3, marginTop: SPACING.lg,
  },
  sectionHeader: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    marginTop: SPACING.lg,
  },
  computedRow: { fontSize: FONT_SIZE.sm, color: C.mutedFg, textAlign: "right", fontWeight: "600" },

  addBtn: {
    flexDirection: "row", alignItems: "center", gap: 4,
    paddingVertical: 6, paddingHorizontal: 12,
    backgroundColor: C.primary, borderRadius: 99, minHeight: 32,
  },
  addBtnText: { color: C.primaryFg, fontSize: FONT_SIZE.xs, fontWeight: "700" },

  partRow: {
    flexDirection: "row", alignItems: "center", gap: SPACING.sm,
    padding: SPACING.md, backgroundColor: C.card,
    borderRadius: RADIUS.md, borderWidth: 1, borderColor: C.cardBorder,
  },
  partName: { fontSize: FONT_SIZE.sm, fontWeight: "700", color: C.fg },
  partSub:  { fontSize: FONT_SIZE.xs, color: C.mutedFg, marginTop: 2 },
  partTotal:{ fontSize: FONT_SIZE.sm, color: C.green, fontWeight: "700" },

  qtyGroup: {
    flexDirection: "row", alignItems: "center", gap: 8,
    backgroundColor: C.muted, borderRadius: 99, paddingHorizontal: 4,
  },
  qtyBtn: {
    width: 28, height: 28, borderRadius: 14, backgroundColor: C.card,
    alignItems: "center", justifyContent: "center",
  },
  qtyBtnText: { fontSize: FONT_SIZE.base, fontWeight: "700", color: C.fg },
  qtyValue:   { fontSize: FONT_SIZE.sm, fontWeight: "700", color: C.fg, minWidth: 18, textAlign: "center" },

  payGrid: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  payBtn: {
    paddingVertical: SPACING.sm, paddingHorizontal: SPACING.md,
    borderRadius: 99, borderWidth: 1, borderColor: C.divider, backgroundColor: C.card,
  },
  payBtnActive: { backgroundColor: C.primary, borderColor: C.primary },
  payBtnText:   { fontSize: FONT_SIZE.sm, fontWeight: "600", color: C.fg },

  totalsCard: {
    backgroundColor: C.card, padding: SPACING.lg,
    borderRadius: RADIUS.lg, borderWidth: 1, borderColor: C.cardBorder,
    gap: SPACING.xs,
  },
  totalsRow:    { flexDirection: "row", justifyContent: "space-between", paddingVertical: 4 },
  totalsLabel:  { fontSize: FONT_SIZE.sm, color: C.mutedFg, fontWeight: "500" },
  totalsValue:  { fontSize: FONT_SIZE.sm, color: C.fg, fontWeight: "700", fontVariant: ["tabular-nums"] },
  totalsDivider:{ height: 1, backgroundColor: C.divider, marginVertical: SPACING.xs },

  /* picker modal */
  modalRoot:   { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
  modalCard:   { backgroundColor: C.background, borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: SPACING.lg, gap: SPACING.md },
  modalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  modalTitle:  { fontSize: FONT_SIZE.lg, fontWeight: "700", color: C.fg },
  searchBar:   {
    flexDirection: "row", alignItems: "center", gap: SPACING.sm,
    paddingHorizontal: SPACING.md, height: TAP_TARGET as number,
    backgroundColor: C.card, borderRadius: RADIUS.md, borderWidth: 1, borderColor: C.cardBorder,
  },
  searchInput: { flex: 1, fontSize: FONT_SIZE.sm, color: C.fg, padding: 0 },
  invRow: {
    flexDirection: "row", alignItems: "center", gap: SPACING.md,
    padding: SPACING.md, borderBottomWidth: 1, borderBottomColor: C.divider,
  },
  invThumb: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: C.muted,
    alignItems: "center", justifyContent: "center",
  },
});
