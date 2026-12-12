import Feather from '@expo/vector-icons/Feather';
import { useState, type ComponentProps, type ReactNode } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View,
  type StyleProp, type TextInputProps, type TextProps, type TextStyle, type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { color, font, radius, space, tone as tones } from '@/lib/theme';

export type IconName = ComponentProps<typeof Feather>['name'];

/* Text */

const variants = {
  display: { fontFamily: font.semibold, fontSize: 44, lineHeight: 50, letterSpacing: -1.2 },
  title: { fontFamily: font.semibold, fontSize: 26, lineHeight: 32, letterSpacing: -0.5 },
  heading: { fontFamily: font.semibold, fontSize: 18, lineHeight: 24, letterSpacing: -0.2 },
  body: { fontFamily: font.regular, fontSize: 16, lineHeight: 23 },
  label: { fontFamily: font.medium, fontSize: 16, lineHeight: 22 },
  small: { fontFamily: font.regular, fontSize: 14, lineHeight: 20 },
} satisfies Record<string, TextStyle>;

type TProps = TextProps & { variant?: keyof typeof variants; soft?: boolean; center?: boolean; tint?: string };

export function T({ variant = 'body', soft, center, tint, style, ...rest }: TProps) {
  return (
    <Text
      maxFontSizeMultiplier={variant === 'display' ? 1.15 : 1.5}
      style={[
        variants[variant],
        { color: tint ?? (soft ? color.inkSoft : color.ink), fontVariant: ['tabular-nums'] },
        center && { textAlign: 'center' },
        style,
      ]}
      {...rest}
    />
  );
}

export function Icon({ name, size = 20, tint = color.inkSoft }: { name: IconName; size?: number; tint?: string }) {
  return <Feather name={name} size={size} color={tint} />;
}

/* Layout */

type ScreenProps = { children: ReactNode; footer?: ReactNode; top?: boolean; style?: StyleProp<ViewStyle>; onRefresh?: () => Promise<void> };

/** Scrolling page. `top` adds status bar spacing for screens without a header. */
export function Screen({ children, footer, top, style, onRefresh }: ScreenProps) {
  const insets = useSafeAreaInsets();
  const [refreshing, setRefreshing] = useState(false);
  const pull = async () => {
    setRefreshing(true);
    await onRefresh?.();
    setRefreshing(false);
  };
  return (
    <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'web' ? undefined : 'padding'} keyboardVerticalOffset={top ? 0 : 90}>
      <ScrollView
        style={styles.fill}
        refreshControl={onRefresh && <RefreshControl refreshing={refreshing} onRefresh={pull} colors={[color.brand]} tintColor={color.brand} />}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.page, { paddingTop: top ? insets.top + space.l : space.m }, style]}>
        {children}
      </ScrollView>
      {footer && <View style={[styles.footer, { paddingBottom: insets.bottom + space.m }]}>{footer}</View>}
    </KeyboardAvoidingView>
  );
}

export function PageTitle({ title, detail, right }: { title: string; detail?: string; right?: ReactNode }) {
  return (
    <View style={styles.pageTitle}>
      <View style={styles.fill}>
        <T variant="title" accessibilityRole="header">{title}</T>
        {detail && <T variant="small" soft style={{ marginTop: 2 }}>{detail}</T>}
      </View>
      {right}
    </View>
  );
}

export function Section({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <View style={{ gap: space.s + 2 }}>
      {title && <T variant="heading" accessibilityRole="header">{title}</T>}
      {children}
    </View>
  );
}

/** A white group of rows with hairlines between them. */
export function Group({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.group, style]}>{children}</View>;
}

type RowProps = {
  title: string; detail?: string; value?: string; left?: ReactNode; right?: ReactNode;
  onPress?: () => void; first?: boolean; danger?: boolean;
  /** Hide the arrow on tappable rows where a value sits at the edge. */
  plain?: boolean;
};

export function Row({ title, detail, value, left, right, onPress, first, danger, plain }: RowProps) {
  const body = (
    <>
      {left}
      <View style={styles.fill}>
        <T variant="label" tint={danger ? color.absent : undefined}>{title}</T>
        {detail && <T variant="small" soft>{detail}</T>}
      </View>
      {value && <T soft style={styles.rowValue}>{value}</T>}
      {right}
      {onPress && !right && !danger && !plain && <Icon name="chevron-right" size={18} />}
    </>
  );
  const base = [styles.row, !first && styles.rowLine];
  if (!onPress) return <View style={base}>{body}</View>;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [base, pressed && { backgroundColor: color.page }]}>
      {body}
    </Pressable>
  );
}

/* Controls */

type ButtonProps = {
  label: string; onPress: () => void; kind?: 'primary' | 'secondary' | 'quiet'; icon?: IconName;
  disabled?: boolean; busy?: boolean; compact?: boolean; tone?: keyof typeof tones; style?: StyleProp<ViewStyle>;
};

export function Button({ label, onPress, kind = 'primary', icon, disabled, busy, compact, tone, style }: ButtonProps) {
  const ink = disabled ? color.neutral : kind !== 'primary' ? color.brand : tone ? tones[tone].on : '#FFFFFF';
  const fill = tone ? tones[tone] : { fill: color.brand, pressed: color.brandPressed };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled, busy: !!busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        compact && styles.buttonCompact,
        kind === 'primary' && { backgroundColor: pressed ? fill.pressed : fill.fill },
        kind === 'secondary' && { backgroundColor: pressed ? color.brandTint : color.surface, borderWidth: 1, borderColor: color.line },
        kind === 'quiet' && pressed && { backgroundColor: color.brandTint },
        disabled && kind !== 'quiet' && { backgroundColor: color.track, borderWidth: 0 },
        style,
      ]}>
      {busy ? <ActivityIndicator color={ink} /> : icon && <Icon name={icon} tint={ink} size={18} />}
      <T variant="label" tint={ink} style={compact ? { fontSize: 15 } : undefined}>{label}</T>
    </Pressable>
  );
}

type FieldProps = TextInputProps & { label: string; hint?: string; error?: string | null };

export function Field({ label, hint, error, style, ...input }: FieldProps) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <T variant="small" style={{ fontFamily: font.medium }}>{label}</T>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor="#75857F"
        maxFontSizeMultiplier={1.5}
        {...input}
        onFocus={(e) => { setFocused(true); input.onFocus?.(e); }}
        onBlur={(e) => { setFocused(false); input.onBlur?.(e); }}
        style={[styles.input, focused && { borderColor: color.brand }, !!error && { borderColor: color.absent }, style]}
      />
      {(error || hint) && <T variant="small" soft tint={error ? color.absent : undefined}>{error || hint}</T>}
    </View>
  );
}

type SegmentedProps<V extends string> = { value: V; options: { value: V; label: string }[]; onChange: (v: V) => void; label: string };

export function Segmented<V extends string>({ value, options, onChange, label }: SegmentedProps<V>) {
  return (
    <View style={styles.segmented} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            onPress={() => onChange(o.value)}
            style={[styles.segment, on && styles.segmentOn]}>
            <T variant="small" soft={!on} style={{ fontFamily: font.medium }}>{o.label}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

type StepperProps = { label: string; detail?: string; value: string; onLess?: () => void; onMore?: () => void; first?: boolean };

/** Leave out onLess or onMore at the limit to disable that side. */
export function Stepper({ label, detail, value, onLess, onMore, first }: StepperProps) {
  const side = (name: IconName, action: string, onPress?: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${action} ${label.toLowerCase()}`}
      accessibilityState={{ disabled: !onPress }}
      disabled={!onPress}
      hitSlop={4}
      onPress={onPress}
      style={({ pressed }) => [styles.step, pressed && { backgroundColor: color.brandTint }, !onPress && { opacity: 0.35 }]}>
      <Icon name={name} size={18} tint={color.brand} />
    </Pressable>
  );
  return (
    <Row
      first={first}
      title={label}
      detail={detail}
      right={
        <View style={styles.stepper}>
          {side('minus', 'Decrease', onLess)}
          <T variant="label" center style={{ minWidth: 58 }}>{value}</T>
          {side('plus', 'Increase', onMore)}
        </View>
      }
    />
  );
}

export function IconButton({ name, label, onPress, disabled }: { name: IconName; label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.iconButton, pressed && { backgroundColor: color.brandTint }, disabled && { opacity: 0.3 }]}>
      <Icon name={name} tint={color.ink} />
    </Pressable>
  );
}

/* Small pieces */

export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  const initials = name.split(' ').map((w) => w[0]).slice(0, 2).join('');
  return (
    <View style={[styles.avatar, { width: size, height: size }]}>
      <Text allowFontScaling={false} style={{ fontFamily: font.semibold, fontSize: size * 0.35, color: color.brand }}>{initials}</Text>
    </View>
  );
}

export function Notice({ icon = 'alert-circle', title, detail, action, good }: {
  icon?: IconName; title: string; detail: string; action?: ReactNode; /** All is well, rather than a warning. */ good?: boolean;
}) {
  const ink = good ? color.brand : color.warnInk;
  return (
    <View style={[styles.notice, good && { backgroundColor: color.brandTint }]}>
      <Icon name={icon} tint={ink} />
      <View style={[styles.fill, { gap: 2 }]}>
        <T variant="label" tint={ink}>{title}</T>
        <T variant="small" tint={ink}>{detail}</T>
        {action}
      </View>
    </View>
  );
}

export function Empty({ icon, title, detail }: { icon: IconName; title: string; detail: string }) {
  return (
    <View style={styles.empty}>
      <Icon name={icon} size={28} tint={color.brand} />
      <T variant="heading" center style={{ marginTop: space.s }}>{title}</T>
      <T soft center>{detail}</T>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { paddingHorizontal: 20, paddingBottom: space.xxl, gap: space.l, width: '100%', maxWidth: 560, alignSelf: 'center', flexGrow: 1 },
  footer: { paddingHorizontal: 20, paddingTop: space.m, gap: space.s, backgroundColor: color.page, width: '100%', maxWidth: 560, alignSelf: 'center' },
  pageTitle: { flexDirection: 'row', alignItems: 'center', gap: space.m },
  group: { backgroundColor: color.surface, borderRadius: radius.l, overflow: 'hidden', borderWidth: 1, borderColor: color.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.m - 2, paddingHorizontal: space.m, paddingVertical: 14, minHeight: 60 },
  rowLine: { borderTopWidth: 1, borderTopColor: color.line },
  rowValue: { flexShrink: 1, textAlign: 'right' },
  button: {
    minHeight: 54, borderRadius: radius.m, paddingHorizontal: space.l, flexDirection: 'row',
    alignItems: 'center', justifyContent: 'center', gap: space.s,
  },
  buttonCompact: { minHeight: 44, paddingHorizontal: space.m, borderRadius: radius.s },
  input: {
    minHeight: 54, borderRadius: radius.m, borderWidth: 1.5, borderColor: color.line, backgroundColor: color.surface,
    paddingHorizontal: space.m, paddingVertical: 12, fontFamily: font.regular, fontSize: 16, color: color.ink,
    ...(Platform.OS === 'web' ? { outlineStyle: 'none' as never } : null),
  },
  segmented: { flexDirection: 'row', backgroundColor: color.track, borderRadius: radius.m, padding: 4 },
  segment: { flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: radius.s, paddingHorizontal: space.s },
  segmentOn: { backgroundColor: color.surface },
  stepper: { flexDirection: 'row', alignItems: 'center' },
  step: { width: 40, height: 40, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: color.line },
  iconButton: { width: 44, height: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  avatar: { borderRadius: radius.pill, backgroundColor: color.brandTint, alignItems: 'center', justifyContent: 'center' },
  notice: { flexDirection: 'row', gap: 12, padding: space.m, borderRadius: radius.m, backgroundColor: color.warnTint },
  empty: { alignItems: 'center', gap: space.xs, paddingVertical: space.xxl, paddingHorizontal: space.l },
});
