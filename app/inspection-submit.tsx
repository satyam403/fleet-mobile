/**
 * New Inspection — modal screen presented over the tabs.
 *
 * For v1 this is a slimmed-down checklist: asset number, inspector, type,
 * overall pass/fail, a few key checkpoints, and up to 20 photos. The
 * checklist data + photos are POSTed to /users/createInspection as multipart
 * FormData. Per-item photos carry the same `pass-<itemId>` / `issue-<itemId>`
 * filename convention as the web app so the backend routes them to the
 * Airtable `photos_pass` / `photos_fail` fields automatically.
 */
import { useState } from "react";
import {
  Alert, FlatList, Image, KeyboardAvoidingView, Platform, Pressable,
  ScrollView, StyleSheet, Text, View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import * as ImageManipulator from "expo-image-manipulator";
import { Camera, Check, X, Image as ImageIcon, Trash2 } from "lucide-react-native";
import Toast from "react-native-toast-message";

import { Button } from "../src/components/Button";
import { Input } from "../src/components/Input";
import { api } from "../src/services/api";
import { C, FONT_SIZE, RADIUS, SPACING, TAP_TARGET } from "../src/theme";
import { MAX_PHOTOS_PER_REQUEST } from "../src/config";

type Status = "pass" | "fail" | "";

/** A small fixed checklist for the mobile MVP. Full DOT checklist (60+ items)
 *  lives on web; phone gets the most-failed categories. */
const CHECKLIST = [
  { id: "brake_adjustment",    label: "Brake adjustment" },
  { id: "brake_hoses",         label: "Brake hoses / lines" },
  { id: "tail_lights",         label: "Tail lights" },
  { id: "turn_signals",        label: "Turn signals" },
  { id: "tire_condition",      label: "Tire condition" },
  { id: "tire_tread_depth",    label: "Tire tread depth" },
  { id: "wheels_rims",         label: "Wheels / rims" },
  { id: "mirrors",             label: "Mirrors" },
  { id: "windshield_wipers",   label: "Windshield wipers" },
  { id: "horn",                label: "Horn" },
  { id: "seatbelt",            label: "Seatbelt" },
  { id: "fifth_wheel",         label: "Fifth wheel" },
];

interface ItemState { status: Status; notes: string; photo: ImagePicker.ImagePickerAsset | null; }

export default function InspectionSubmitScreen() {
  const router = useRouter();

  const [assetType, setAssetType] = useState<"trailer" | "truck">("trailer");
  const [assetNumber, setAssetNumber] = useState("");
  const [inspector, setInspector] = useState("");
  const [vin, setVin] = useState("");
  const [dot, setDot] = useState("");
  const [items, setItems] = useState<Record<string, ItemState>>(() =>
    Object.fromEntries(CHECKLIST.map(c => [c.id, { status: "" as Status, notes: "", photo: null }]))
  );
  const [bulkPhotos, setBulkPhotos] = useState<ImagePicker.ImagePickerAsset[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const totalPhotos =
    bulkPhotos.length + Object.values(items).filter(i => i.photo).length;
  const failed = Object.values(items).filter(i => i.status === "fail").length;
  const passed = Object.values(items).filter(i => i.status === "pass").length;

  function updateItem(id: string, patch: Partial<ItemState>) {
    setItems(prev => ({ ...prev, [id]: { ...prev[id], ...patch } }));
  }

  async function compress(uri: string): Promise<string> {
    const result = await ImageManipulator.manipulateAsync(
      uri,
      [{ resize: { width: 1600 } }],
      { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG },
    );
    return result.uri;
  }

  async function pickItemPhoto(id: string) {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (perm.status !== "granted") {
      Toast.show({ type: "error", text1: "Camera permission denied" });
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.7,
      allowsEditing: false,
    });
    if (result.canceled || !result.assets?.[0]) return;
    const compressed = await compress(result.assets[0].uri).catch(() => result.assets![0].uri);
    updateItem(id, { photo: { ...result.assets[0], uri: compressed } });
  }

  async function pickBulkPhotos() {
    if (bulkPhotos.length >= MAX_PHOTOS_PER_REQUEST) {
      Toast.show({ type: "error", text1: `Max ${MAX_PHOTOS_PER_REQUEST} photos per inspection` });
      return;
    }
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (perm.status !== "granted") {
      Toast.show({ type: "error", text1: "Photo library permission denied" });
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsMultipleSelection: true,
      quality: 0.7,
      selectionLimit: MAX_PHOTOS_PER_REQUEST - bulkPhotos.length,
    });
    if (result.canceled) return;
    const compressed = await Promise.all(
      result.assets.map(async a => ({ ...a, uri: await compress(a.uri).catch(() => a.uri) }))
    );
    setBulkPhotos(prev => [...prev, ...compressed].slice(0, MAX_PHOTOS_PER_REQUEST));
  }

  async function submit() {
    if (!assetNumber.trim() || !inspector.trim()) {
      Toast.show({ type: "error", text1: "Asset number and inspector required" });
      return;
    }
    const answered = Object.values(items).filter(i => i.status !== "").length;
    if (answered === 0) {
      Toast.show({ type: "error", text1: "Mark at least one checklist item" });
      return;
    }

    setSubmitting(true);
    try {
      const form = new FormData();
      form.append("inspection_number", `INS-${Date.now()}`);
      form.append("asset_id", `mobile-${Date.now()}`);
      form.append("asset_type", assetType);
      form.append("asset_number", assetNumber.trim());
      form.append("technician_name", inspector.trim());
      form.append("inspection_type", "DOT Annual");
      form.append("dot_number", dot.trim());
      form.append("vin", vin.trim());
      form.append("overall_status", failed > 0 ? "failed" : "passed");
      const defects = CHECKLIST
        .filter(c => items[c.id].status === "fail")
        .map(c => `${c.label}: ${items[c.id].notes || "Failed"}`)
        .join("\n");
      form.append("defects_found", defects);
      form.append("checklist_data", JSON.stringify(
        CHECKLIST.map(c => ({
          id: c.id, label: c.label,
          status: items[c.id].status,
          notes:  items[c.id].notes,
        }))
      ));

      // Bulk photos (no prefix — backend puts these in the legacy `photos` field)
      bulkPhotos.forEach((p, idx) => {
        // @ts-expect-error  RN FormData accepts { uri, name, type } shape
        form.append("images", { uri: p.uri, name: `bulk-${idx}.jpg`, type: "image/jpeg" });
      });

      // Per-item photos with prefix → backend splits into photos_pass / photos_fail
      for (const c of CHECKLIST) {
        const item = items[c.id];
        if (!item.photo || (item.status !== "pass" && item.status !== "fail")) continue;
        const prefix = item.status === "pass" ? "pass" : "issue";
        // @ts-expect-error
        form.append("images", {
          uri: item.photo.uri,
          name: `${prefix}-${c.id}.jpg`,
          type: "image/jpeg",
        });
      }

      await api("/users/createInspection", { method: "POST", body: form });

      Toast.show({
        type: "success",
        text1: "Inspection submitted",
        text2: `${passed} passed · ${failed} failed`,
      });
      router.back();
    } catch (e: any) {
      Alert.alert("Submission failed", e.message || "Network error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={["bottom"]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          {/* Asset type selector */}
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
          <Input label="VIN"            value={vin}         onChangeText={setVin}         autoCapitalize="characters" />
          <Input label="DOT number"     value={dot}         onChangeText={setDot}         keyboardType="number-pad" />

          <Text style={styles.sectionTitle}>Checklist</Text>
          <FlatList
            scrollEnabled={false}
            data={CHECKLIST}
            keyExtractor={(c) => c.id}
            ItemSeparatorComponent={() => <View style={{ height: SPACING.sm }} />}
            renderItem={({ item: c }) => {
              const state = items[c.id];
              return (
                <View style={styles.checkCard}>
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
                      label="Notes"
                      value={state.notes}
                      onChangeText={(v) => updateItem(c.id, { notes: v })}
                      multiline
                      style={{ minHeight: 60, textAlignVertical: "top" }}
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
            }}
          />

          {/* Bulk gallery */}
          <View style={{ marginTop: SPACING.lg }}>
            <Text style={styles.sectionTitle}>Additional photos</Text>
            <View style={styles.bulkGrid}>
              {bulkPhotos.map((p, idx) => (
                <View key={idx} style={styles.bulkItem}>
                  <Image source={{ uri: p.uri }} style={styles.bulkThumb} />
                  <Pressable onPress={() => setBulkPhotos(prev => prev.filter((_, i) => i !== idx))} style={styles.bulkRemove}>
                    <Trash2 size={12} color="#fff" />
                  </Pressable>
                </View>
              ))}
              {bulkPhotos.length < MAX_PHOTOS_PER_REQUEST && (
                <Pressable onPress={pickBulkPhotos} style={styles.bulkAdd}>
                  <ImageIcon size={20} color={C.mutedFg} />
                </Pressable>
              )}
            </View>
          </View>

          <View style={styles.summary}>
            <Text style={styles.summaryText}>{passed} passed · {failed} failed · {totalPhotos} photos</Text>
          </View>

          <Button
            title={submitting ? "Submitting…" : "Submit inspection"}
            onPress={submit}
            loading={submitting}
            variant={failed > 0 ? "danger" : "primary"}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe:   { flex: 1, backgroundColor: C.background },
  scroll: { padding: SPACING.lg, gap: SPACING.md, paddingBottom: 80 },

  segGroup: { flexDirection: "row", gap: SPACING.sm },
  segBtn: {
    flex: 1, padding: SPACING.md, borderRadius: RADIUS.md,
    borderWidth: 1.5, borderColor: C.divider, backgroundColor: C.card,
    alignItems: "center",
  },
  segBtnActive: { backgroundColor: C.primary, borderColor: C.primary },
  segBtnText:   { fontSize: FONT_SIZE.sm, fontWeight: "600", color: C.fg },
  segBtnTextActive: { color: C.primaryFg },

  sectionTitle: {
    fontSize: FONT_SIZE.lg, fontWeight: "700",
    color: C.fg, letterSpacing: -0.3,
    marginTop: SPACING.md, marginBottom: SPACING.sm,
  },

  checkCard: {
    backgroundColor: C.card, padding: SPACING.md,
    borderRadius: RADIUS.md, borderWidth: 1, borderColor: C.cardBorder,
    gap: SPACING.sm,
  },
  checkLabel: { flex: 1, fontSize: FONT_SIZE.base, color: C.fg, fontWeight: "500" },
  checkGroup: { flexDirection: "row", gap: SPACING.xs },
  checkBtn: {
    width: TAP_TARGET as number, height: TAP_TARGET as number,
    borderRadius: 99, borderWidth: 1.5, borderColor: C.divider, backgroundColor: C.card,
    alignItems: "center", justifyContent: "center",
  },
  checkBtnPass: { backgroundColor: C.green, borderColor: C.green },
  checkBtnFail: { backgroundColor: C.red, borderColor: C.red },

  photoBtn: { width: "100%", minHeight: TAP_TARGET as number },
  photoEmpty: {
    flexDirection: "row", alignItems: "center", gap: SPACING.sm,
    padding: SPACING.md, borderRadius: RADIUS.md,
    borderWidth: 1, borderColor: C.divider, borderStyle: "dashed",
    backgroundColor: C.muted, justifyContent: "center",
  },
  photoEmptyText: { color: C.mutedFg, fontSize: FONT_SIZE.sm },
  photoThumb: { width: "100%", height: 100, borderRadius: RADIUS.md, resizeMode: "cover" },

  bulkGrid: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm, marginTop: SPACING.sm },
  bulkItem: { width: 80, height: 80, position: "relative" },
  bulkThumb: { width: "100%", height: "100%", borderRadius: RADIUS.md },
  bulkRemove: {
    position: "absolute", top: 4, right: 4,
    width: 22, height: 22, borderRadius: 11,
    backgroundColor: "rgba(0,0,0,0.7)",
    alignItems: "center", justifyContent: "center",
  },
  bulkAdd: {
    width: 80, height: 80, borderRadius: RADIUS.md,
    borderWidth: 1, borderColor: C.divider, borderStyle: "dashed",
    backgroundColor: C.muted,
    alignItems: "center", justifyContent: "center",
  },

  summary: { alignItems: "center", paddingVertical: SPACING.md },
  summaryText: { color: C.mutedFg, fontSize: FONT_SIZE.sm, fontWeight: "500" },
});
