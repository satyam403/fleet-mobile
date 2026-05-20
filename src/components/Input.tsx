/**
 * Labeled text input. Supports password masking, helper text, and error state.
 * Auto-corrects + auto-capitalize off for emails/passwords.
 */
import { useState, forwardRef } from "react";
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from "react-native";
import { Eye, EyeOff } from "lucide-react-native";
import { C, FONT_SIZE, RADIUS, SPACING, TAP_TARGET } from "../theme";

interface Props extends TextInputProps {
  label?: string;
  error?: string;
  helper?: string;
  /** Show password reveal button. Mutually exclusive with secureTextEntry=false. */
  password?: boolean;
}

export const Input = forwardRef<TextInput, Props>(function Input(
  { label, error, helper, password, style, ...rest }, ref
) {
  const [hidden, setHidden] = useState(true);
  const [focused, setFocused] = useState(false);

  return (
    <View style={{ width: "100%" }}>
      {label && <Text style={styles.label}>{label}</Text>}
      <View style={[
        styles.wrap,
        focused && styles.wrapFocused,
        error && styles.wrapError,
      ]}>
        <TextInput
          ref={ref}
          {...rest}
          secureTextEntry={password ? hidden : rest.secureTextEntry}
          autoCorrect={false}
          autoCapitalize={rest.autoCapitalize ?? "none"}
          onFocus={(e) => { setFocused(true); rest.onFocus?.(e); }}
          onBlur={(e) => { setFocused(false); rest.onBlur?.(e); }}
          placeholderTextColor={C.placeholder}
          style={[styles.input, style]}
        />
        {password && (
          <Pressable onPress={() => setHidden(h => !h)} hitSlop={8} style={styles.eye}>
            {hidden
              ? <EyeOff size={18} color={C.mutedFg} />
              : <Eye size={18} color={C.mutedFg} />
            }
          </Pressable>
        )}
      </View>
      {(error || helper) && (
        <Text style={[styles.helper, error && styles.helperError]}>{error || helper}</Text>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  label: {
    fontSize: FONT_SIZE.xs, fontWeight: "600",
    color: C.mutedFg, textTransform: "uppercase",
    letterSpacing: 0.5, marginBottom: SPACING.xs,
  },
  wrap: {
    flexDirection: "row", alignItems: "center",
    minHeight: TAP_TARGET as number,
    borderRadius: RADIUS.md,
    borderWidth: 1.5, borderColor: C.divider,
    backgroundColor: C.card,
    paddingHorizontal: SPACING.md,
  },
  wrapFocused: { borderColor: C.fg },
  wrapError:   { borderColor: C.red },
  input: {
    flex: 1,
    fontSize: FONT_SIZE.base,
    color: C.fg,
    paddingVertical: SPACING.md,
  },
  eye: { padding: SPACING.xs },
  helper: {
    marginTop: SPACING.xs,
    fontSize: FONT_SIZE.xs,
    color: C.mutedFg,
  },
  helperError: { color: C.red },
});
