import { useState } from "react";
import {
  KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View,
} from "react-native";
import { Link } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import Toast from "react-native-toast-message";
import { useTranslation } from "react-i18next";
import { Truck } from "lucide-react-native";

import { Button } from "../../src/components/Button";
import { Input } from "../../src/components/Input";
import { useAuth } from "../../src/contexts/AuthContext";
import { C, FONT_SIZE, RADIUS, SPACING } from "../../src/theme";

export default function LoginScreen() {
  const { t } = useTranslation();
  const { login } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit() {
    if (!email.trim() || !password.trim()) {
      setError(t("auth.fillAll"));
      return;
    }
    setError(null);
    setLoading(true);
    const { ok, error: err } = await login(email, password);
    setLoading(false);
    if (!ok) {
      setError(err || t("auth.loginFailed"));
      Toast.show({ type: "error", text1: err || t("auth.loginFailed") });
    }
    // success → AuthAwareNavigator redirects to /(tabs)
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
          <View style={styles.brand}>
            <View style={styles.logo}><Truck size={32} color={C.primaryFg} /></View>
            <Text style={styles.title}>{t("app.name")}</Text>
            <Text style={styles.tagline}>{t("auth.welcome")}</Text>
          </View>

          <View style={styles.form}>
            <Input
              label={t("auth.email")}
              value={email}
              onChangeText={setEmail}
              autoComplete="email"
              keyboardType="email-address"
              textContentType="emailAddress"
              placeholder="you@company.com"
              autoFocus
            />
            <Input
              label={t("auth.password")}
              value={password}
              onChangeText={setPassword}
              password
              autoComplete="current-password"
              textContentType="password"
              placeholder="••••••••"
              onSubmitEditing={onSubmit}
              returnKeyType="go"
              error={error ?? undefined}
            />
            <Button
              title={loading ? t("auth.loggingIn") : t("auth.login")}
              onPress={onSubmit}
              loading={loading}
            />
          </View>

          <View style={styles.footer}>
            <Text style={styles.footerText}>{t("auth.noAccount")}</Text>
            <Link href="/(auth)/register" style={styles.footerLink}>
              {t("auth.signUp")}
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
  brand:  { alignItems: "center", marginBottom: SPACING.xxl + SPACING.lg },
  logo: {
    width: 64, height: 64, borderRadius: RADIUS.xl,
    backgroundColor: C.primary,
    alignItems: "center", justifyContent: "center",
    marginBottom: SPACING.lg,
  },
  title: {
    fontSize: FONT_SIZE.title, fontWeight: "800",
    color: C.fg, letterSpacing: -0.5, marginBottom: SPACING.xs,
  },
  tagline: { fontSize: FONT_SIZE.base, color: C.mutedFg },
  form: { gap: SPACING.lg },
  footer: {
    flexDirection: "row", justifyContent: "center", gap: SPACING.xs,
    marginTop: SPACING.xxl,
  },
  footerText: { color: C.mutedFg, fontSize: FONT_SIZE.sm },
  footerLink: { color: C.blue, fontWeight: "600", fontSize: FONT_SIZE.sm },
});
