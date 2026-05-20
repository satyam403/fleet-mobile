/**
 * Pressable button with three variants. Built for ≥44px touch targets per
 * platform HIG. Supports loading state + leading icon.
 */
import { ActivityIndicator, Pressable, StyleSheet, Text, type PressableProps } from "react-native";
import { C, FONT_SIZE, RADIUS, TAP_TARGET } from "../theme";

type Variant = "primary" | "secondary" | "danger";

interface Props extends Omit<PressableProps, "children" | "style"> {
  title: string;
  variant?: Variant;
  loading?: boolean;
  leading?: React.ReactNode;
  fullWidth?: boolean;
}

export function Button({
  title, variant = "primary", loading = false, leading, disabled, fullWidth = true, ...rest
}: Props) {
  const isDisabled = disabled || loading;
  const style = ({ pressed }: { pressed: boolean }) => [
    styles.base,
    fullWidth && styles.fullWidth,
    variant === "primary" && styles.primary,
    variant === "secondary" && styles.secondary,
    variant === "danger" && styles.danger,
    isDisabled && styles.disabled,
    pressed && !isDisabled && { opacity: 0.85 },
  ];
  const textStyle = [
    styles.text,
    variant === "primary" && styles.textOnPrimary,
    variant === "secondary" && styles.textOnSecondary,
    variant === "danger" && styles.textOnPrimary,
  ];
  return (
    <Pressable {...rest} disabled={isDisabled} style={style as any}>
      {loading
        ? <ActivityIndicator color={variant === "secondary" ? C.fg : C.primaryFg} size="small" />
        : <>
            {leading}
            <Text style={textStyle}>{title}</Text>
          </>
      }
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: TAP_TARGET as number,
    paddingVertical: 11, paddingHorizontal: 18,
    borderRadius: RADIUS.lg,
    flexDirection: "row",
    alignItems: "center", justifyContent: "center", gap: 8,
  },
  fullWidth: { width: "100%" },
  primary:   { backgroundColor: C.primary },
  secondary: { backgroundColor: C.muted, borderWidth: 1, borderColor: C.cardBorder },
  danger:    { backgroundColor: C.red },
  disabled:  { opacity: 0.4 },
  text:           { fontSize: FONT_SIZE.base, fontWeight: "600", letterSpacing: -0.2 },
  textOnPrimary:  { color: C.primaryFg },
  textOnSecondary:{ color: C.fg },
});
