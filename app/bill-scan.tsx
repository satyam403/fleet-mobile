/**
 * Bill / Purchase Order scanner — camera/gallery → OCR → editable form → save.
 *
 * Flow:
 *   1. Pick bill photo (camera or gallery)
 *   2. POST to /users/scanBill → backend OCR + GPT parse returns structured JSON
 *   3. User reviews + edits vendor, invoice #, items, totals
 *   4. POST to /users/create-purchase-order → saved as PO
 */
import { useState } from "react";
import {
  Alert, Image, KeyboardAvoidingView,  Platform, Pressable,
  ScrollView, StyleSheet, Text, View,
} from "react-native";
import { Stack, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import * as ImageManipulator from "expo-image-manipulator";
import { Camera, Image as ImageIcon, Trash2, Plus, FileText } from "lucide-react-native";
import Toast from "react-native-toast-message";

import { Button } from "../src/components/Button";
import { Input } from "../src/components/Input";
import { Spinner } from "../src/components/Spinner";
import { api } from "../src/services/api";
import { C, FONT_SIZE, RADIUS, SPACING, TAP_TARGET } from "../src/theme";

interface BillItem { name: string; quantity: number; price: number; }
interface ParsedBill {
  vendorName?: string; invoiceNumber?: string; invoiceDate?: string;
  items?: BillItem[]; subtotal?: number; tax?: number; grandTotal?: number;
  rawOCR?: string;
}


export default function BillScanScreen() {
  const router = useRouter();
  const [photo, setPhoto] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [scanning, setScanning] = useState(false);
  const [parsed, setParsed] = useState<ParsedBill | null>(null);
  const [saving, setSaving] = useState(false);

  // Editable fields
  const [vendor, setVendor] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [invoiceDate, setInvoiceDate] = useState("");
  const [items, setItems] = useState<BillItem[]>([]);
  const [subtotal, setSubtotal] = useState("0");
  const [tax, setTax] = useState("0");
  const [grandTotal, setGrandTotal] = useState("0");
  const [notes, setNotes] = useState("");

  async function pickPhoto(source: "camera" | "library") {
    const perm = source === "camera"
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (perm.status !== "granted") return Toast.show({ type: "error", text1: "Permission denied" });

    const result = source === "camera"
      ? await ImagePicker.launchCameraAsync({ quality: 0.8 })
      : await ImagePicker.launchImageLibraryAsync({ quality: 0.8, allowsMultipleSelection: false });
    if (result.canceled || !result.assets?.[0]) return;

    const compressed = await ImageManipulator.manipulateAsync(
      result.assets[0].uri, [{ resize: { width: 2000 } }],
      { compress: 0.85, format: ImageManipulator.SaveFormat.JPEG }
    ).catch(() => ({ uri: result.assets![0].uri }));
    setPhoto({ ...result.assets[0], uri: compressed.uri });
  }

  async function scan() {
    if (!photo) return;
    setScanning(true);
    try {
      const form = new FormData();
      // @ts-expect-error  RN FormData accepts { uri, name, type }
      form.append("bill", { uri: photo.uri, name: "bill.jpg", type: "image/jpeg" });
      const result = await api<ParsedBill>("/users/scanBill", { method: "POST", body: form });

      setParsed(result || {});
      setVendor(result?.vendorName || "");
      setInvoiceNumber(result?.invoiceNumber || "");
      setInvoiceDate(result?.invoiceDate || "");
      setItems(result?.items?.map(i => ({
        name: i.name || "",
        quantity: Number(i.quantity) || 1,
        price: Number(i.price) || 0,
      })) || []);
      setSubtotal(String(result?.subtotal ?? 0));
      setTax(String(result?.tax ?? 0));
      setGrandTotal(String(result?.grandTotal ?? 0));

      Toast.show({ type: "success", text1: "Bill parsed", text2: `${result?.items?.length || 0} items detected` });
    } catch (e: any) {
      Alert.alert("Scan failed", e.message || "OCR error");
    } finally { setScanning(false); }
  }

  async function save() {
    if (!vendor.trim()) return Toast.show({ type: "error", text1: "Vendor name required" });
    setSaving(true);
    try {
      const form = new FormData();
      if (photo) {
        // @ts-expect-error
        form.append("bill", { uri: photo.uri, name: "bill.jpg", type: "image/jpeg" });
      }
      form.append("vendorName",    vendor.trim());
      form.append("invoiceNumber", invoiceNumber.trim());
      form.append("invoiceDate",   invoiceDate.trim());
      form.append("items",         JSON.stringify(items));
      form.append("subtotal",      subtotal);
      form.append("tax",           tax);
      form.append("grandTotal",    grandTotal);
      if (notes.trim()) form.append("notes", notes.trim());
      if (parsed?.rawOCR) form.append("rawOCR", parsed.rawOCR);

      await api("/users/create-purchase-order", { method: "POST", body: form });
      Toast.show({ type: "success", text1: "Purchase order saved" });
      router.back();
    } catch (e: any) {
      Alert.alert("Save failed", e.message || "Network error");
    } finally { setSaving(false); }
  }

  function updateItem(idx: number, patch: Partial<BillItem>) {
    setItems(prev => prev.map((it, i) => i === idx ? { ...it, ...patch } : it));
  }

  return (
    <>
      <Stack.Screen options={{ title: "Scan Bill / PO", headerBackTitle: "Cancel" }} />
      <SafeAreaView style={styles.safe} edges={["bottom"]}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">

            {/* Photo capture */}
            {!photo ? (
              <View style={styles.captureCard}>
                <FileText size={36} color={C.mutedFg} />
                <Text style={styles.captureTitle}>Take a photo of the bill</Text>
                <Text style={styles.captureSub}>We'll extract vendor, items, and totals automatically.</Text>
                <View style={{ flexDirection: "row", gap: SPACING.md, marginTop: SPACING.lg }}>
                  <Pressable onPress={() => pickPhoto("camera")} style={styles.captureBtn}>
                    <Camera size={18} color={C.primaryFg} />
                    <Text style={styles.captureBtnText}>Camera</Text>
                  </Pressable>
                  <Pressable onPress={() => pickPhoto("library")} style={[styles.captureBtn, { backgroundColor: C.muted }]}>
                    <ImageIcon size={18} color={C.fg} />
                    <Text style={[styles.captureBtnText, { color: C.fg }]}>Library</Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <View>
                <View style={styles.photoBox}>
                  <Image source={{ uri: photo.uri }} style={styles.photo} resizeMode="cover" />
                  <Pressable onPress={() => { setPhoto(null); setParsed(null); }} style={styles.photoRemove}>
                    <Trash2 size={14} color="#fff" />
                  </Pressable>
                </View>
                {!parsed && (
                  <Button title={scanning ? "Scanning…" : "Extract data with OCR"} onPress={scan} loading={scanning} />
                )}
              </View>
            )}

            {scanning && <Spinner label="OCR + AI parsing your bill…" />}

            {/* Editable form (after scan or if user wants to enter manually) */}
            {parsed && (
              <View style={{ gap: SPACING.md }}>
                <Text style={styles.sectionTitle}>Review & edit</Text>

                <Input label="Vendor"          value={vendor}        onChangeText={setVendor} />
                <Input label="Invoice number"  value={invoiceNumber} onChangeText={setInvoiceNumber} />
                <Input label="Invoice date"    value={invoiceDate}   onChangeText={setInvoiceDate} placeholder="YYYY-MM-DD" />

                <View style={styles.itemsHeader}>
                  <Text style={styles.smallLabel}>Items</Text>
                  <Pressable onPress={() => setItems(prev => [...prev, { name: "", quantity: 1, price: 0 }])} style={styles.addItemBtn}>
                    <Plus size={14} color={C.primaryFg} />
                    <Text style={styles.addItemText}>Add</Text>
                  </Pressable>
                </View>
                {items.map((it, idx) => (
                  <View key={idx} style={styles.itemRow}>
                    <View style={{ flex: 3 }}>
                      <Input label="Name" value={it.name} onChangeText={v => updateItem(idx, { name: v })} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Input label="Qty" value={String(it.quantity)} onChangeText={v => updateItem(idx, { quantity: parseFloat(v) || 0 })} keyboardType="decimal-pad" />
                    </View>
                    <View style={{ flex: 1.2 }}>
                      <Input label="Price" value={String(it.price)} onChangeText={v => updateItem(idx, { price: parseFloat(v) || 0 })} keyboardType="decimal-pad" />
                    </View>
                    <Pressable onPress={() => setItems(prev => prev.filter((_, i) => i !== idx))} style={styles.removeItem}>
                      <Trash2 size={14} color={C.red} />
                    </Pressable>
                  </View>
                ))}

                <View style={{ flexDirection: "row", gap: SPACING.md }}>
                  <View style={{ flex: 1 }}>
                    <Input label="Subtotal"    value={subtotal}   onChangeText={setSubtotal}   keyboardType="decimal-pad" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Input label="Tax"         value={tax}        onChangeText={setTax}        keyboardType="decimal-pad" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Input label="Grand total" value={grandTotal} onChangeText={setGrandTotal} keyboardType="decimal-pad" />
                  </View>
                </View>

                <Input label="Notes (optional)" value={notes} onChangeText={setNotes}
                       multiline style={{ minHeight: 50, textAlignVertical: "top" }} />

                <Button title={saving ? "Saving…" : "Save purchase order"} onPress={save} loading={saving} />
              </View>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </>
  );
}

const styles = StyleSheet.create({
  safe:   { flex: 1, backgroundColor: C.background },
  scroll: { padding: SPACING.lg, gap: SPACING.md, paddingBottom: 80 },

  captureCard: {
    backgroundColor: C.card, padding: SPACING.xxl,
    borderRadius: RADIUS.lg, borderWidth: 1, borderColor: C.cardBorder,
    alignItems: "center", gap: SPACING.sm,
  },
  captureTitle: { fontSize: FONT_SIZE.lg, fontWeight: "700", color: C.fg, marginTop: SPACING.sm },
  captureSub:   { fontSize: FONT_SIZE.sm, color: C.mutedFg, textAlign: "center" },
  captureBtn: {
    flexDirection: "row", alignItems: "center", gap: SPACING.sm,
    paddingVertical: 12, paddingHorizontal: 18, backgroundColor: C.primary,
    borderRadius: RADIUS.lg, minHeight: TAP_TARGET as number,
  },
  captureBtnText: { color: C.primaryFg, fontWeight: "700", fontSize: FONT_SIZE.sm },

  photoBox: { position: "relative", borderRadius: RADIUS.lg, overflow: "hidden", marginBottom: SPACING.md },
  photo: { width: "100%", aspectRatio: 4/3 },
  photoRemove: {
    position: "absolute", top: 8, right: 8, width: 28, height: 28, borderRadius: 14,
    backgroundColor: "rgba(0,0,0,0.7)", alignItems: "center", justifyContent: "center",
  },

  sectionTitle: { fontSize: FONT_SIZE.lg, fontWeight: "700", color: C.fg, marginTop: SPACING.md },
  smallLabel: { fontSize: FONT_SIZE.xs, fontWeight: "700", color: C.mutedFg, textTransform: "uppercase", letterSpacing: 0.5 },

  itemsHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: SPACING.md },
  addItemBtn: {
    flexDirection: "row", alignItems: "center", gap: 4,
    paddingVertical: 4, paddingHorizontal: 10,
    backgroundColor: C.primary, borderRadius: 99,
  },
  addItemText: { color: C.primaryFg, fontWeight: "700", fontSize: FONT_SIZE.xs },

  itemRow: { flexDirection: "row", alignItems: "flex-end", gap: SPACING.sm },
  removeItem: { padding: SPACING.sm, marginBottom: 8 },
});
