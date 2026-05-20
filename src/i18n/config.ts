/**
 * i18next initialization. SDK-friendly setup: no detector, default language
 * from device locale via expo-localization. Persists chosen language to
 * AsyncStorage so a user's pick survives app restarts.
 */
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { getLocales } from "expo-localization";
import AsyncStorage from "@react-native-async-storage/async-storage";
import en from "./locales/en";

const LANG_KEY = "fleetops.lang";

// Strip region: "es-MX" → "es-MX" is fine if you add that locale,
// otherwise fall back to "es" or "en".
function detectLanguage(): string {
  try {
    const code = getLocales()?.[0]?.languageCode ?? "en";
    return code === "es" ? "es" : "en";
  } catch {
    return "en";
  }
}

(async () => {
  const stored = await AsyncStorage.getItem(LANG_KEY).catch(() => null);
  const initialLang = stored || detectLanguage();

  await i18n.use(initReactI18next).init({
    resources: { en: { translation: en } },
    lng: initialLang,
    fallbackLng: "en",
    interpolation: { escapeValue: false },
    returnNull: false,
  });
})();

export async function setLanguage(lang: string): Promise<void> {
  await i18n.changeLanguage(lang);
  await AsyncStorage.setItem(LANG_KEY, lang).catch(() => {});
}

export default i18n;
