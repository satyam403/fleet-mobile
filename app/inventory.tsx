/**
 * Inventory — browse parts catalogue. Read-only mobile view.
 *
 * Search bar (client-side substring match), low-stock badge, photo if any,
 * tap → expand to show all metadata. Mirrors the web Inventory page.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  FlatList, Image, Pressable, RefreshControl, StyleSheet, Text, TextInput, View,
} from "react-native";
import { Stack } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { AlertTriangle, Package, Search, X } from "lucide-react-native";

import { Spinner } from "../src/components/Spinner";
import { api } from "../src/services/api";
import { C, FONT_SIZE, RADIUS, SPACING, TAP_TARGET } from "../src/theme";

interface InventoryItem {
  id?: string;
  airtableId?: string;
  partName?: string;
  partNumber?: string;
  description?: string;
  quantity?: number;
  totalInventory?: number;
  pricePerPart?: number;
  shelfLocation?: string;
  photo?: string | { url?: string }[];
  available?: number;
  used?: number;
  pending?: number;
  lastModified?: string;
}

function photoUri(p?: string | { url?: string }[]): string | null {
  if (!p) return null;
  if (typeof p === "string") return p;
  if (Array.isArray(p) && p[0]?.url) return p[0].url;
  return null;
}

function stockLevel(qty: number): "out" | "low" | "ok" {
  if (qty <= 0) return "out";
  if (qty < 10)  return "low";
  return "ok";
}

export default function InventoryScreen() {
  const { t } = useTranslation();
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await api<{ data?: InventoryItem[] } | InventoryItem[]>("/users/getInventorywork").catch(() => []);
      const arr = Array.isArray(data) ? data : (data?.data ?? []);
      setItems(Array.isArray(arr) ? arr : []);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => {
    if (!query.trim()) return items;
    const q = query.toLowerCase();
    return items.filter(it =>
      (it.partName || "").toLowerCase().includes(q) ||
      (it.partNumber || "").toLowerCase().includes(q) ||
      (it.description || "").toLowerCase().includes(q)
    );
  }, [items, query]);

  return (
    <>
      <Stack.Screen options={{ title: "Inventory", headerBackTitle: "Back" }} />
      <SafeAreaView style={styles.safe} edges={["bottom"]}>
        <View style={styles.searchBar}>
          <Search size={16} color={C.mutedFg} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search part name or number..."
            placeholderTextColor={C.placeholder}
            style={styles.searchInput}
            autoCorrect={false}
            autoCapitalize="none"
          />
          {query.length > 0 && (
            <Pressable onPress={() => setQuery("")} hitSlop={8}>
              <X size={16} color={C.mutedFg} />
            </Pressable>
          )}
        </View>

        {loading ? <Spinner label={t("common.loading")} /> : (
          <FlatList
            data={filtered}
            keyExtractor={(it, idx) => it.id || it.airtableId || String(idx)}
            contentContainerStyle={styles.list}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={C.fg} />}
            ListEmptyComponent={
              <Text style={styles.empty}>
                {items.length === 0 ? "No inventory items" : `No matches for "${query}"`}
              </Text>
            }
            renderItem={({ item }) => <InventoryRow item={item} />}
            ItemSeparatorComponent={() => <View style={{ height: SPACING.sm }} />}
          />
        )}
      </SafeAreaView>
    </>
  );
}

function InventoryRow({ item }: { item: InventoryItem }) {
  const [expanded, setExpanded] = useState(false);
  const qty = item.quantity ?? item.available ?? 0;
  const level = stockLevel(qty);
  const uri = photoUri(item.photo);

  return (
    <Pressable onPress={() => setExpanded(v => !v)} style={styles.row}>
      <View style={styles.thumb}>
        {uri
          ? <Image source={{ uri }} style={{ width: 48, height: 48, borderRadius: RADIUS.md }} />
          : <Package size={22} color={C.mutedFg} />
        }
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.title} numberOfLines={expanded ? undefined : 1}>{item.partName || "—"}</Text>
        <Text style={styles.sub} numberOfLines={1}>{item.partNumber || "—"}</Text>
        {expanded && !!item.description && (
          <Text style={styles.desc}>{item.description}</Text>
        )}
        {expanded && (
          <View style={styles.metaGrid}>
            {item.pricePerPart != null && <Meta label="Price" value={`$${item.pricePerPart.toFixed(2)}`} />}
            {item.shelfLocation && <Meta label="Shelf" value={item.shelfLocation} />}
            {item.used != null && <Meta label="Used" value={String(item.used)} />}
            {item.pending != null && <Meta label="Pending" value={String(item.pending)} />}
          </View>
        )}
      </View>
      <View style={[
        styles.stockBadge,
        level === "out" && { backgroundColor: C.redBg,   borderColor: C.redBorder },
        level === "low" && { backgroundColor: C.amberBg, borderColor: C.amberBorder },
        level === "ok"  && { backgroundColor: C.greenBg, borderColor: C.greenBorder },
      ]}>
        {level === "out" && <AlertTriangle size={12} color={C.red} />}
        <Text style={[
          styles.stockText,
          level === "out" && { color: C.red },
          level === "low" && { color: C.amber },
          level === "ok"  && { color: C.green },
        ]}>
          {qty}
        </Text>
      </View>
    </Pressable>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.meta}>
      <Text style={styles.metaLabel}>{label}</Text>
      <Text style={styles.metaValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.background },
  searchBar: {
    flexDirection: "row", alignItems: "center", gap: SPACING.sm,
    paddingHorizontal: SPACING.md,
    margin: SPACING.lg, marginBottom: SPACING.sm,
    height: TAP_TARGET as number,
    backgroundColor: C.card, borderRadius: RADIUS.md,
    borderWidth: 1, borderColor: C.cardBorder,
  },
  searchInput: { flex: 1, fontSize: FONT_SIZE.sm, color: C.fg, padding: 0 },
  list: { paddingHorizontal: SPACING.lg, paddingBottom: SPACING.xl },
  empty: { textAlign: "center", color: C.mutedFg, padding: SPACING.xxl, fontSize: FONT_SIZE.sm },
  row: {
    backgroundColor: C.card, padding: SPACING.md,
    borderRadius: RADIUS.md, borderWidth: 1, borderColor: C.cardBorder,
    flexDirection: "row", alignItems: "center", gap: SPACING.md,
  },
  thumb: {
    width: 48, height: 48, borderRadius: RADIUS.md,
    backgroundColor: C.muted, alignItems: "center", justifyContent: "center",
  },
  title: { fontSize: FONT_SIZE.sm, fontWeight: "700", color: C.fg },
  sub:   { fontSize: FONT_SIZE.xs, color: C.mutedFg, marginTop: 2 },
  desc:  { fontSize: FONT_SIZE.xs, color: C.fg, marginTop: SPACING.sm, lineHeight: 16 },
  metaGrid: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.md, marginTop: SPACING.sm },
  meta: { gap: 2 },
  metaLabel: { fontSize: 9, fontWeight: "700", color: C.mutedFg, textTransform: "uppercase", letterSpacing: 0.5 },
  metaValue: { fontSize: FONT_SIZE.xs, fontWeight: "600", color: C.fg },
  stockBadge: {
    flexDirection: "row", alignItems: "center", gap: 4,
    paddingHorizontal: SPACING.sm, paddingVertical: 4,
    borderRadius: 99, borderWidth: 1, minWidth: 44, justifyContent: "center",
  },
  stockText: { fontSize: FONT_SIZE.xs, fontWeight: "700" },
});
