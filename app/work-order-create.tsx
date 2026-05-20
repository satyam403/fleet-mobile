/**
 * Create new Work Order — 3 steps: pick asset → describe issue → review/submit.
 * Asset list pulled from /users/getTrailersdashboard + /users/getTrucksdashboard.
 * Photos optional. Final POST → /users/createWorkOrder (multipart).
 */
import { useEffect, useMemo, useState } from "react";
import {
  Image, KeyboardAvoidingView, Platform, Pressable,
  ScrollView, StyleSheet, Text, TextInput, View,
} from "react-native";
import { Stack, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import * as ImageManipulator from "expo-image-manipulator";
import { Search, Truck, Container, Image as ImageIcon, X } from "lucide-react-native";
import Toast from "react-native-toast-message";

import { Button } from "../src/components/Button";
import { Input } from "../src/components/Input";
import { Spinner } from "../src/components/Spinner";
import { api } from "../src/services/api";
import { C, FONT_SIZE, RADIUS, SPACING, TAP_TARGET } from "../src/theme";

interface Asset {
  id?: string;
  number?: string;
  plate?: string;
  vin?: string;
  type?: string;
  kind?: "trailer" | "truck";
}

type Priority = "low" | "medium" | "high";

export default function WorkOrderCreate() {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Asset list state
  const [assets, setAssets] = useState<Asset[]>([]);
  const [search, setSearch]   = useState("");
  const [loadingAssets, setLoadingAssets] = useState(true);

  // Selection + form
  const [selectedAsset, setSelectedAsset] = useState<Asset | null>(null);
  const [issue, setIssue] = useState("");
  const [priority, setPriority] = useState<Priority>("medium");
  const [vendor, setVendor] = useState("");
  const [photos, setPhotos] = useState<ImagePicker.ImagePickerAsset[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const [trailers, trucks] = await Promise.all([
          api<any[]>("/users/getTrailersdashboard").catch(() => []),
          api<any[]>("/users/getTrucksdashboard").catch(() => []),
        ]);
        const t1 = (Array.isArray(trailers) ? trailers : []).map((a: any) => ({
          id: a.id || a._id, number: a.number || a.trailerName, plate: a.plate, vin: a.vin, kind: "trailer" as const,
        }));
        const t2 = (Array.isArray(trucks) ? trucks : []).map((a: any) => ({
          id: a.id || a._id, number: a.number || a.name, plate: a.plate, vin: a.vin, kind: "truck" as const,
        }));
        setAssets([...t1, ...t2]);
      } finally { setLoadingAssets(false); }
    })();
  }, []);

  const filtered = useMemo(() => {
    if (!search.trim()) return assets.slice(0, 50); // cap initial list
    const q = search.toLowerCase();
    return assets.filter(a =>
      (a.number || "").toLowerCase().includes(q) ||
      (a.plate  || "").toLowerCase().includes(q) ||
      (a.vin    || "").toLowerCase().includes(q)
    ).slice(0, 50);
  }, [assets, search]);

  async function pickPhotos() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (perm.status !== "granted") return Toast.show({ type: "error", text1: "Permission denied" });
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsMultipleSelection: true, quality: 0.7, selectionLimit: 10,
    });
    if (result.canceled) return;
    const compressed = await Promise.all(result.assets.map(async a => {
      const m = await ImageManipulator.manipulateAsync(a.uri, [{ resize: { width: 1600 } }],
        { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG }).catch(() => ({ uri: a.uri }));
      return { ...a, uri: m.uri };
    }));
    setPhotos(prev => [...prev, ...compressed].slice(0, 20));
  }

  async function submit() {
    if (!selectedAsset) return Toast.show({ type: "error", text1: "Pick an asset" });
    if (!issue.trim())  return Toast.show({ type: "error", text1: "Describe the issue" });

    setSubmitting(true);
    try {
      const form = new FormData();
      form.append("work_order_number", `WO-${Date.now()}`);
      form.append("asset_id",     selectedAsset.id || "");
      form.append("asset_number", selectedAsset.number || "");
      form.append("asset_type",   selectedAsset.kind || "trailer");
      form.append("issue_description", issue.trim());
      form.append("priority", priority);
      form.append("status",   "pending");
      if (selectedAsset.vin) form.append("vin", selectedAsset.vin);
      if (vendor.trim()) form.append("vendor", vendor.trim());

      photos.forEach((p, idx) => {
        // @ts-expect-error
        form.append("images", { uri: p.uri, name: `wo-${idx}.jpg`, type: "image/jpeg" });
      });

      await api("/users/createWorkOrder", { method: "POST", body: form });
      Toast.show({ type: "success", text1: "Work order created" });
      router.back();
    } catch (e: any) {
      Toast.show({ type: "error", text1: e.message || "Failed to create" });
    } finally { setSubmitting(false); }
  }

  return (
    <>
      <Stack.Screen options={{ title: "New Work Order", headerBackTitle: "Cancel" }} />
      <SafeAreaView style={styles.safe} edges={["bottom"]}>
        <View style={styles.stepBar}>
          {[1, 2, 3].map(n => (
            <View key={n} style={[styles.stepDot, step >= n && styles.stepDotActive]}>
              <Text style={[styles.stepDotText, step >= n && { color: C.primaryFg }]}>{n}</Text>
            </View>
          ))}
        </View>

        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            {/* ── STEP 1: Pick asset ── */}
            {step === 1 && (
              <>
                <Text style={styles.title}>Which asset needs repair?</Text>
                <View style={styles.searchBar}>
                  <Search size={16} color={C.mutedFg} />
                  <TextInput
                    value={search} onChangeText={setSearch}
                    placeholder="Search by number, plate, or VIN..."
                    placeholderTextColor={C.placeholder}
                    style={styles.searchInput} autoCorrect={false} autoCapitalize="none"
                  />
                </View>
                {loadingAssets ? <Spinner /> :
                  filtered.length === 0 ? <Text style={styles.empty}>No assets match</Text> :
                  filtered.map((a, i) => (
                    <Pressable key={a.id || i} onPress={() => { setSelectedAsset(a); setStep(2); }} style={styles.assetRow}>
                      <View style={[styles.assetIcon, a.kind === "truck" ? { backgroundColor: C.purpleBg } : { backgroundColor: C.blueBg }]}>
                        {a.kind === "truck" ? <Truck size={18} color={C.purple} /> : <Container size={18} color={C.blue} />}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.assetTitle}>{a.number || "—"}</Text>
                        <Text style={styles.assetSub}>{a.plate || ""}{a.plate && a.vin ? " · " : ""}{a.vin || ""}</Text>
                      </View>
                      <Text style={styles.assetKind}>{a.kind?.toUpperCase()}</Text>
                    </Pressable>
                  ))
                }
              </>
            )}

            {/* ── STEP 2: Issue + priority + photos ── */}
            {step === 2 && (
              <>
                <Pressable onPress={() => setStep(1)} style={styles.selectedAssetTile}>
                  <View style={[styles.assetIcon, selectedAsset?.kind === "truck" ? { backgroundColor: C.purpleBg } : { backgroundColor: C.blueBg }]}>
                    {selectedAsset?.kind === "truck" ? <Truck size={16} color={C.purple} /> : <Container size={16} color={C.blue} />}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.assetTitle}>{selectedAsset?.number}</Text>
                    <Text style={[styles.assetSub, { color: C.blue }]}>Tap to change</Text>
                  </View>
                </Pressable>

                <Input
                  label="Issue description" value={issue} onChangeText={setIssue}
                  placeholder="What's wrong? Be specific."
                  multiline style={{ minHeight: 80, textAlignVertical: "top" }}
                />

                <View>
                  <Text style={styles.smallLabel}>Priority</Text>
                  <View style={styles.priorityRow}>
                    {(["low", "medium", "high"] as Priority[]).map(p => (
                      <Pressable key={p} onPress={() => setPriority(p)}
                        style={[styles.priorityBtn, priority === p && {
                          backgroundColor: p === "high" ? C.red : p === "medium" ? C.amber : C.green,
                          borderColor:     p === "high" ? C.red : p === "medium" ? C.amber : C.green,
                        }]}
                      >
                        <Text style={[styles.priorityBtnText, priority === p && { color: C.primaryFg }]}>{p}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>

                <Input label="Vendor / Shop (optional)" value={vendor} onChangeText={setVendor} placeholder="e.g. ABC Trucking" />

                <Text style={styles.smallLabel}>Photos (optional)</Text>
                <View style={styles.photoGrid}>
                  {photos.map((p, idx) => (
                    <View key={idx} style={styles.photoItem}>
                      <Image source={{ uri: p.uri }} style={styles.photoThumb} />
                      <Pressable onPress={() => setPhotos(prev => prev.filter((_, i) => i !== idx))} style={styles.photoRemove}>
                        <X size={12} color="#fff" />
                      </Pressable>
                    </View>
                  ))}
                  {photos.length < 10 && (
                    <Pressable onPress={pickPhotos} style={styles.photoAdd}>
                      <ImageIcon size={20} color={C.mutedFg} />
                    </Pressable>
                  )}
                </View>

                <Button title="Review" onPress={() => setStep(3)} />
              </>
            )}

            {/* ── STEP 3: Review + submit ── */}
            {step === 3 && (
              <>
                <Text style={styles.title}>Review</Text>
                <View style={styles.reviewCard}>
                  <Review label="Asset"      value={`${selectedAsset?.number} (${selectedAsset?.kind})`} />
                  <Review label="Issue"      value={issue} />
                  <Review label="Priority"   value={priority} />
                  {!!vendor && <Review label="Vendor" value={vendor} />}
                  <Review label="Photos"     value={`${photos.length} attached`} />
                </View>
                <View style={{ flexDirection: "row", gap: SPACING.md }}>
                  <Pressable onPress={() => setStep(2)} style={[styles.backBtn, { flex: 1 }]}>
                    <Text style={styles.backBtnText}>Back</Text>
                  </Pressable>
                  <View style={{ flex: 2 }}>
                    <Button title={submitting ? "Creating…" : "Create work order"} onPress={submit} loading={submitting} />
                  </View>
                </View>
              </>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </>
  );
}

function Review({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.reviewRow}>
      <Text style={styles.reviewLabel}>{label}</Text>
      <Text style={styles.reviewValue}>{value || "—"}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.background },
  stepBar: {
    flexDirection: "row", justifyContent: "center", gap: SPACING.md,
    paddingTop: SPACING.md, paddingBottom: SPACING.sm,
  },
  stepDot: {
    width: 28, height: 28, borderRadius: 14,
    backgroundColor: C.muted, borderWidth: 1.5, borderColor: C.divider,
    alignItems: "center", justifyContent: "center",
  },
  stepDotActive: { backgroundColor: C.primary, borderColor: C.primary },
  stepDotText:   { fontSize: FONT_SIZE.xs, fontWeight: "700", color: C.mutedFg },
  scroll: { padding: SPACING.lg, gap: SPACING.md, paddingBottom: 80 },
  title: {
    fontSize: FONT_SIZE.xl, fontWeight: "700",
    color: C.fg, letterSpacing: -0.3, marginBottom: SPACING.sm,
  },
  searchBar: {
    flexDirection: "row", alignItems: "center", gap: SPACING.sm,
    paddingHorizontal: SPACING.md, height: TAP_TARGET as number,
    backgroundColor: C.card, borderRadius: RADIUS.md, borderWidth: 1, borderColor: C.cardBorder,
  },
  searchInput: { flex: 1, fontSize: FONT_SIZE.sm, color: C.fg, padding: 0 },
  empty: { textAlign: "center", color: C.mutedFg, padding: SPACING.xxl, fontSize: FONT_SIZE.sm },

  assetRow: {
    flexDirection: "row", alignItems: "center", gap: SPACING.md,
    padding: SPACING.md, backgroundColor: C.card, borderRadius: RADIUS.md,
    borderWidth: 1, borderColor: C.cardBorder,
  },
  assetIcon: {
    width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center",
  },
  assetTitle: { fontSize: FONT_SIZE.base, fontWeight: "700", color: C.fg },
  assetSub:   { fontSize: FONT_SIZE.xs, color: C.mutedFg, marginTop: 2 },
  assetKind:  { fontSize: 9, fontWeight: "700", color: C.mutedFg, letterSpacing: 0.7 },

  selectedAssetTile: {
    flexDirection: "row", alignItems: "center", gap: SPACING.md,
    padding: SPACING.md, backgroundColor: C.muted,
    borderRadius: RADIUS.md, borderWidth: 1, borderColor: C.cardBorder,
  },

  smallLabel: {
    fontSize: FONT_SIZE.xs, fontWeight: "600", color: C.mutedFg,
    textTransform: "uppercase", letterSpacing: 0.5, marginBottom: SPACING.xs,
  },
  priorityRow: { flexDirection: "row", gap: SPACING.sm },
  priorityBtn: {
    flex: 1, padding: SPACING.md, borderRadius: RADIUS.md,
    borderWidth: 1.5, borderColor: C.divider, backgroundColor: C.card, alignItems: "center",
  },
  priorityBtnText: { fontSize: FONT_SIZE.sm, fontWeight: "600", color: C.fg, textTransform: "capitalize" },

  photoGrid: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  photoItem: { width: 80, height: 80, position: "relative" },
  photoThumb: { width: "100%", height: "100%", borderRadius: RADIUS.md },
  photoRemove: {
    position: "absolute", top: 4, right: 4, width: 22, height: 22, borderRadius: 11,
    backgroundColor: "rgba(0,0,0,0.7)", alignItems: "center", justifyContent: "center",
  },
  photoAdd: {
    width: 80, height: 80, borderRadius: RADIUS.md,
    borderWidth: 1, borderColor: C.divider, borderStyle: "dashed",
    backgroundColor: C.muted, alignItems: "center", justifyContent: "center",
  },

  reviewCard: {
    backgroundColor: C.card, padding: SPACING.lg,
    borderRadius: RADIUS.lg, borderWidth: 1, borderColor: C.cardBorder,
    gap: SPACING.md,
  },
  reviewRow:   { gap: SPACING.xs },
  reviewLabel: { fontSize: FONT_SIZE.xs, color: C.mutedFg, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.5 },
  reviewValue: { fontSize: FONT_SIZE.base, color: C.fg, fontWeight: "500" },

  backBtn: {
    minHeight: TAP_TARGET as number, borderRadius: RADIUS.lg,
    backgroundColor: C.muted, borderWidth: 1, borderColor: C.cardBorder,
    alignItems: "center", justifyContent: "center",
  },
  backBtnText: { fontSize: FONT_SIZE.base, fontWeight: "600", color: C.fg },
});
