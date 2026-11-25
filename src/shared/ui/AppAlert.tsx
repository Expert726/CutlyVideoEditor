import React, { useEffect, useRef, useState } from 'react';
import { Animated, BackHandler, Easing, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors } from '@core/theme';

// iOS-style alert for the whole app (instead of Android's system dialog).
// Use exactly like Alert.alert:  showAlert('Delete clip?', 'You can undo this.', [{ text: 'Cancel', style: 'cancel' }, …])
// <AppAlertHost /> is mounted once in App.tsx.

export interface AlertButton {
  text: string;
  style?: 'default' | 'cancel' | 'destructive';
  /** For prompts, receives the typed text. */
  onPress?: (value?: string) => void;
}
interface AlertRequest {
  title: string;
  message?: string;
  buttons: AlertButton[];
  /** showPrompt: a text field under the message. */
  input?: { defaultValue?: string; placeholder?: string };
}

const queue: AlertRequest[] = [];
let notify: (() => void) | null = null;

/** Shows an alert. No buttons = a single "OK". Alerts opened while one is visible wait their turn. */
export function showAlert(title: string, message?: string, buttons?: AlertButton[]) {
  queue.push({ title, message, buttons: buttons?.length ? buttons : [{ text: 'OK' }] });
  notify?.();
}

/** iOS-style prompt: an alert with one text field; buttons get the typed text. */
export function showPrompt(title: string, message: string | undefined, buttons: AlertButton[], input: { defaultValue?: string; placeholder?: string } = {}) {
  queue.push({ title, message, buttons, input });
  notify?.();
}

export function AppAlertHost() {
  const [value, setValue] = useState('');
  const [current, setCurrent] = useState<AlertRequest | null>(null);
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    notify = () => setCurrent((c) => c ?? queue.shift() ?? null);
    notify();
    return () => {
      notify = null;
    };
  }, []);

  useEffect(() => {
    if (!current) return;
    setValue(current.input?.defaultValue ?? '');
    anim.setValue(0);
    Animated.timing(anim, { toValue: 1, duration: 180, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [current, anim]);

  const close = (b?: AlertButton) => {
    setCurrent(queue.shift() ?? null);
    b?.onPress?.(current?.input ? value : undefined);
  };

  // Android back = the cancel button (if there is one), like iOS swipe-away semantics.
  useEffect(() => {
    if (!current) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      const cancel = current.buttons.find((b) => b.style === 'cancel');
      if (cancel) close(cancel);
      return true;
    });
    return () => sub.remove();
  });

  if (!current) return null;
  const { title, message, buttons } = current;
  const row = buttons.length === 2; // 2 buttons side by side, else stacked
  // iOS puts Cancel on the left in a row, and last when stacked.
  const ordered = row
    ? [...buttons].sort((a, b) => (a.style === 'cancel' ? -1 : b.style === 'cancel' ? 1 : 0))
    : [...buttons].sort((a, b) => (a.style === 'cancel' ? 1 : b.style === 'cancel' ? -1 : 0));

  return (
    <Modal transparent visible animationType="none" statusBarTranslucent onRequestClose={() => {}}>
      <Animated.View style={[styles.backdrop, { opacity: anim }]}>
        <Animated.View
          style={[styles.card, { opacity: anim, transform: [{ scale: anim.interpolate({ inputRange: [0, 1], outputRange: [1.12, 1] }) }] }]}
          accessibilityRole="alert">
          <View style={styles.body}>
            <Text style={styles.title}>{title}</Text>
            {!!message && <Text style={styles.message}>{message}</Text>}
            {current.input && (
              <TextInput
                value={value}
                onChangeText={setValue}
                placeholder={current.input.placeholder}
                placeholderTextColor={colors.subtle}
                autoFocus
                selectTextOnFocus
                style={styles.input}
              />
            )}
          </View>
          <View style={row ? styles.row : undefined}>
            {ordered.map((b, i) => (
              <Pressable
                key={`${b.text}${i}`}
                onPress={() => close(b)}
                style={({ pressed }) => [styles.button, row && styles.buttonRow, row && i > 0 && styles.dividerLeft, pressed && styles.pressed]}>
                <Text style={[styles.buttonTxt, b.style === 'cancel' && styles.cancel, b.style === 'destructive' && styles.destructive]}>{b.text}</Text>
              </Pressable>
            ))}
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const HAIR = StyleSheet.hairlineWidth;

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { width: 272, borderRadius: 14, backgroundColor: colors.surface, overflow: 'hidden' },
  body: { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 18, alignItems: 'center', gap: 4 },
  title: { color: colors.text, fontSize: 17, fontWeight: '600', textAlign: 'center' },
  message: { color: colors.text, fontSize: 13, lineHeight: 18, textAlign: 'center', opacity: 0.85 },
  input: { alignSelf: 'stretch', marginTop: 12, minHeight: 40, borderRadius: 8, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, backgroundColor: colors.bg, color: colors.text, paddingHorizontal: 10, fontSize: 15 },
  row: { flexDirection: 'row' },
  button: { minHeight: 44, alignItems: 'center', justifyContent: 'center', borderTopWidth: HAIR, borderTopColor: colors.border, paddingHorizontal: 8 },
  buttonRow: { flex: 1 },
  dividerLeft: { borderLeftWidth: HAIR, borderLeftColor: colors.border },
  pressed: { backgroundColor: colors.surface3 },
  buttonTxt: { color: colors.accent, fontSize: 17 },
  cancel: { fontWeight: '600' },
  destructive: { color: colors.danger },
});
