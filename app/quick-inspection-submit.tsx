/**
 * Quick Inspection — shorter than DOT, used for pre-trip / daily checks.
 *
 * Same FormData shape as DOT (createQuickInspection backend endpoint) and
 * same photo-prefix routing (`pass-<itemId>` / `issue-<itemId>` filenames →
 * Airtable photos_pass / photos_fail fields).
 */
import { useState } from "react";
import {
  Alert, Image, KeyboardAvoidingView, Platform, Pressable,
  ScrollView, StyleSheet, Text, View,
} from "react-native";
import { Stack, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import * as ImageManipulator from "expo-image-manipulator";
import { Camera, Check, X } from "lucide-react-native";
import Toast from "react-native-toast-message";

import { Button } from "../src/components/Button";
import { Input } from "../src/components/Input";
import { api } from "../src/services/api";
import { C, FONT_SIZE, RADIUS, SPACING, TAP_TARGET } from "../src/theme";

type Status = "pass" | "fail" | "";

/** Shorter checklist — daily pre-trip essentials. */
const CHECKLIST = [
  { id: "tire_condition",    label: "Tires" },
  { id: "lights",            label: "Lights" },
  { id: "brake_function",    label: "Brakes" },
  { id: "mirrors",           label: "Mirrors" },
  { id: "fluid_levels",      label: "Fluid levels" },
  { id: "horn",              label: "Horn" },
  { id: "windshield_wipers", label: "Wipers" },
  { id: "seatbelt",          label: "Seatbelt" },
];

interface ItemState { status: Status; notes: string; photo: ImagePicker.ImagePickerAsset | null; }

export default function QuickInspectionSubmit() {
  const router = useRouter();

  const [assetType, setAssetType] = useState<"trailer" | "truck">("trailer");
  const [assetNumber, setAssetNumber] = useState("");
  const [inspector, setInspector] = useState("");
  const [items, setItems] = useState<Record<string, ItemState>>(() =>
    Object.fromEntries(CHECKLIST.map(c => [c.id, { status: "" as Status, notes: "", photo: null }]))
  );
  const [submitting, setSubmitting] = useState(false);

  const failed = Object.values(items).filter(i => i.status === "fail").length;
  const passed = Object.values(items).filter(i => i.status === "pass").length;

  function updateItem(id: string, patch: Partial<ItemState>) {
    setItems(prev => ({ ...prev, [id]: { ...prev[id], ...patch } }));
  }

  async function pickItemPhoto(id: string) {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (perm.status !== "granted") return Toast.show({ type: "error", text1: "Camera permission denied" });
    const result = await ImagePicker.launchCameraAsync({ quality: 0.7, allowsEditing: false });
    if (result.canceled || !result.assets?.[0]) return;
    const compressed = await ImageManipulator.manipulateAsync(
      result.assets[0].uri, [{ resize: { width: 1600 } }],
      { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG }
    ).catch(() => ({ uri: result.assets![0].uri }));
    updateItem(id, { photo: { ...result.assets[0], uri: compressed.uri } });
  }

  async function submit() {
    if (!assetNumber.trim() || !inspector.trim()) {
      return Toast.show({ type: "error", text1: "Asset number and inspector required" });
    }
    const answered = Object.values(items).filter(i => i.status !== "").length;
    if (answered === 0) return Toast.show({ type: "error", text1: "Mark at least one item" });

    setSubmitting(true);
    try {
      const form = new FormData();
      // Quick inspection uses inspection_id not inspection_number, and
      // asset_unit_number not asset_number — match backend handler shape.
      form.append("inspection_id",    `QINS-${Date.now()}`);
      form.append("asset_id",         `mobile-${Date.now()}`);
      form.append("asset_unit_number", assetNumber.trim());
      // Backend has a Select field for asset_type with "Trailer" / "Truck" — capitalize.
      form.append("asset_type",       assetType === "trailer" ? "Trailer" : "Truck");
      form.append("inspection_type",  "Quick");
      form.append("inspector_name",   inspector.trim());
      form.append("overall_status",   failed > 0 ? "failed" : "passed");
      form.append("issues_found",
        CHECKLIST
          .filter(c => items[c.id].status === "fail")
          .map(c => `${c.label}: ${items[c.id].notes || "Failed"}`)
          .join("\n") || "None"
      );
      form.append("issue_count", String(failed));
      form.append("checklist_data", JSON.stringify(
        CHECKLIST.map(c => ({
          id: c.id, label: c.label,
          status: items[c.id].status, notes: items[c.id].notes,
        }))
      ));

      for (const c of CHECKLIST) {
        const item = items[c.id];
        if (!item.photo || (item.status !== "pass" && item.status !== "fail")) continue;
        const prefix = item.status === "pass" ? "pass" : "issue";
        // @ts-expect-error  RN FormData accepts { uri, name, type }
        form.append("images", { uri: item.photo.uri, name: `${prefix}-${c.id}.jpg`, type: "image/jpeg" });
      }

      await api("/users/createQuickInspection", { method: "POST", body: form });
      Toast.show({ type: "success", text1: "Inspection submitted", text2: `${passed} passed · ${failed} failed` });
      router.back();
    } catch (e: any) {
      Alert.alert("Submission failed", e.message || "Network error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <Stack.Screen options={{ title: "Quick Inspection", headerBackTitle: "Back" }} />
      <SafeAreaView style={styles.safe} edges={["bottom"]}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            <View style={styles.segGroup}>
              {(["trailer", "truck"] as const).map(t => (
                <Pressable key={t} onPress={() => setAssetType(t)} style={[styles.segBtn, assetType === t && styles.segBtnActive]}>
                  <Text style={[styles.segBtnText, assetType === t && styles.segBtnTextActive]}>
                    {t.charAt(0).toUpperCase() + t.slice(1)}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Input label="Asset number"   value={assetNumber} onChangeText={setAssetNumber} autoCapitalize="characters" />
            <Input label="Inspector name" value={inspector}   onChangeText={setInspector}   autoCapitalize="words" />

            <Text style={styles.sectionTitle}>Pre-trip checklist</Text>

            {CHECKLIST.map(c => {
              const state = items[c.id];
              return (
                <View key={c.id} style={styles.checkCard}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING.md }}>
                    <Text style={styles.checkLabel}>{c.label}</Text>
                    <View style={styles.checkGroup}>
                      <Pressable
                        onPress={() => updateItem(c.id, { status: state.status === "pass" ? "" : "pass" })}
                        style={[styles.checkBtn, state.status === "pass" && styles.checkBtnPass]}
                      >
                        <Check size={16} color={state.status === "pass" ? C.primaryFg : C.green} />
                      </Pressable>
                      <Pressable
                        onPress={() => updateItem(c.id, { status: state.status === "fail" ? "" : "fail" })}
                        style={[styles.checkBtn, state.status === "fail" && styles.checkBtnFail]}
                      >
                        <X size={16} color={state.status === "fail" ? C.primaryFg : C.red} />
                      </Pressable>
                    </View>
                  </View>
                  {state.status === "fail" && (
                    <Input
                      label="Notes" value={state.notes}
                      onChangeText={(v) => updateItem(c.id, { notes: v })}
                      multiline style={{ minHeight: 56, textAlignVertical: "top" }}
                    />
                  )}
                  <Pressable onPress={() => pickItemPhoto(c.id)} style={styles.photoBtn}>
                    {state.photo
                      ? <Image source={{ uri: state.photo.uri }} style={styles.photoThumb} />
                      : <View style={styles.photoEmpty}>
                          <Camera size={16} color={C.mutedFg} />
                          <Text style={styles.photoEmptyText}>Add photo (optional)</Text>
                        </View>
                    }
                  </Pressable>
                </View>
              );
            })}

            <View style={styles.summary}>
              <Text style={styles.summaryText}>{passed} passed · {failed} failed</Text>
            </View>

            <Button
              title={submitting ? "Submitting…" : "Submit inspection"}
              onPress={submit} loading={submitting}
              variant={failed > 0 ? "danger" : "primary"}
            />
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </>
  );
}

const styles = StyleSheet.create({
  safe:   { flex: 1, backgroundColor: C.background },
  scroll: { padding: SPACING.lg, gap: SPACING.md, paddingBottom: 80 },
  segGroup: { flexDirection: "row", gap: SPACING.sm },
  segBtn: {
    flex: 1, padding: SPACING.md, borderRadius: RADIUS.md,
    borderWidth: 1.5, borderColor: C.divider, backgroundColor: C.card, alignItems: "center",
  },
  segBtnActive: { backgroundColor: C.primary, borderColor: C.primary },
  segBtnText:   { fontSize: FONT_SIZE.sm, fontWeight: "600", color: C.fg },
  segBtnTextActive: { color: C.primaryFg },
  sectionTitle: {
    fontSize: FONT_SIZE.lg, fontWeight: "700", color: C.fg, letterSpacing: -0.3,
    marginTop: SPACING.md, marginBottom: SPACING.sm,
  },
  checkCard: {
    backgroundColor: C.card, padding: SPACING.md, borderRadius: RADIUS.md,
    borderWidth: 1, borderColor: C.cardBorder, gap: SPACING.sm,
  },
  checkLabel: { flex: 1, fontSize: FONT_SIZE.base, color: C.fg, fontWeight: "500" },
  checkGroup: { flexDirection: "row", gap: SPACING.xs },
  checkBtn: {
    width: TAP_TARGET as number, height: TAP_TARGET as number, borderRadius: 99,
    borderWidth: 1.5, borderColor: C.divider, backgroundColor: C.card,
    alignItems: "center", justifyContent: "center",
  },
  checkBtnPass: { backgroundColor: C.green, borderColor: C.green },
  checkBtnFail: { backgroundColor: C.red, borderColor: C.red },
  photoBtn: { width: "100%", minHeight: TAP_TARGET as number },
  photoEmpty: {
    flexDirection: "row", alignItems: "center", gap: SPACING.sm, justifyContent: "center",
    padding: SPACING.md, borderRadius: RADIUS.md,
    borderWidth: 1, borderColor: C.divider, borderStyle: "dashed", backgroundColor: C.muted,
  },
  photoEmptyText: { color: C.mutedFg, fontSize: FONT_SIZE.sm },
  photoThumb: { width: "100%", height: 100, borderRadius: RADIUS.md, resizeMode: "cover" },
  summary: { alignItems: "center", paddingVertical: SPACING.md },
  summaryText: { color: C.mutedFg, fontSize: FONT_SIZE.sm, fontWeight: "500" },
});
