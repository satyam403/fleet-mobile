import { useState } from "react";
import {
  KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View,
} from "react-native";
import { Link } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import Toast from "react-native-toast-message";
import { useTranslation } from "react-i18next";

import { Button } from "../../src/components/Button";
import { Input } from "../../src/components/Input";
import { useAuth } from "../../src/contexts/AuthContext";
import { C, FONT_SIZE, RADIUS, SPACING } from "../../src/theme";

type Role = "admin" | "technician";

export default function RegisterScreen() {
  const { t } = useTranslation();
  const { register } = useAuth();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [role, setRole] = useState<Role>("technician");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit() {
    if (!name.trim() || !email.trim() || !password.trim()) {
      setError(t("auth.fillAll"));
      return;
    }
    if (password.length < 6) {
      setError(t("auth.passwordShort"));
      return;
    }
    if (password !== confirm) {
      setError(t("auth.passwordsMatch"));
      return;
    }
    setError(null);
    setLoading(true);
    const { ok, error: err } = await register(name, email, password, role);
    setLoading(false);
    if (!ok) {
      setError(err || t("auth.registerFailed"));
      Toast.show({ type: "error", text1: err || t("auth.registerFailed") });
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.title}>{t("auth.register")}</Text>

          <View style={styles.form}>
            <Input label={t("auth.name")}     value={name}    onChangeText={setName}    autoCapitalize="words" textContentType="name" />
            <Input label={t("auth.email")}    value={email}   onChangeText={setEmail}   keyboardType="email-address" textContentType="emailAddress" autoComplete="email" />
            <Input label={t("auth.password")} value={password} onChangeText={setPassword} password textContentType="newPassword" />
            <Input label={t("auth.confirmPassword")} value={confirm} onChangeText={setConfirm} password textContentType="newPassword"
                   error={error ?? undefined} />

            {/* Role picker — segmented control */}
            <View>
              <Text style={styles.roleLabel}>{t("auth.role")}</Text>
              <View style={styles.roleGroup}>
                {(["technician", "admin"] as Role[]).map(r => (
                  <Pressable
                    key={r}
                    onPress={() => setRole(r)}
                    style={[styles.roleBtn, role === r && styles.roleBtnActive]}
                  >
                    <Text style={[styles.roleBtnText, role === r && styles.roleBtnTextActive]}>
                      {r === "admin" ? t("auth.admin") : t("auth.technician")}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <Button
              title={loading ? t("auth.registering") : t("auth.register")}
              onPress={onSubmit}
              loading={loading}
            />
          </View>

          <View style={styles.footer}>
            <Text style={styles.footerText}>{t("auth.haveAccount")}</Text>
            <Link href="/(auth)/login" style={styles.footerLink}>
              {t("auth.signIn")}
            </Link>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe:   { flex: 1, backgroundColor: C.background },
  scroll: { flexGrow: 1, paddingHorizontal: SPACING.xxl, paddingVertical: SPACING.xxl, justifyContent: "center" },
  title: {
    fontSize: FONT_SIZE.title, fontWeight: "800",
    color: C.fg, letterSpacing: -0.5,
    marginBottom: SPACING.xxl,
  },
  form: { gap: SPACING.lg },
  roleLabel: {
    fontSize: FONT_SIZE.xs, fontWeight: "600",
    color: C.mutedFg, textTransform: "uppercase",
    letterSpacing: 0.5, marginBottom: SPACING.xs,
  },
  roleGroup: { flexDirection: "row", gap: SPACING.sm },
  roleBtn: {
    flex: 1, padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1.5, borderColor: C.divider,
    backgroundColor: C.card,
    alignItems: "center",
  },
  roleBtnActive: { borderColor: C.primary, backgroundColor: C.primary },
  roleBtnText: { fontSize: FONT_SIZE.sm, fontWeight: "600", color: C.fg },
  roleBtnTextActive: { color: C.primaryFg },
  footer: {
    flexDirection: "row", justifyContent: "center", gap: SPACING.xs,
    marginTop: SPACING.xxl,
  },
  footerText: { color: C.mutedFg, fontSize: FONT_SIZE.sm },
  footerLink: { color: C.blue, fontWeight: "600", fontSize: FONT_SIZE.sm },
});
