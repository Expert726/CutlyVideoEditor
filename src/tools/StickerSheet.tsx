import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { colors } from '../theme';

const EMOJI = ['😀', '😂', '😍', '🔥', '✨', '❤️', '👏', '👍', '🎉', '💯', '🌈', '⭐'];

/** Compact sticker keyboard. Any typed/pasted emoji is added as an editable text-based sticker. */
export default function StickerSheet({ onAdd, onClose }: { onAdd: (value: string) => void; onClose: () => void }) {
  const [value, setValue] = useState('');
  const add = (next = value) => {
    const text = next.trim();
    if (!text) return;
    onAdd(text);
    setValue('');
  };
  return <Modal transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
    <Pressable style={styles.backdrop} onPress={onClose}>
      <Pressable style={styles.sheet} onPress={() => {}}>
    <View style={styles.header}><Text style={styles.title}>Stickers</Text><Pressable onPress={onClose} hitSlop={10}><Icon name="check" size={27} color={colors.text} /></Pressable></View>
    <View style={styles.inputRow}>
      <TextInput value={value} onChangeText={setValue} onSubmitEditing={() => add()} placeholder="Type or paste an emoji" placeholderTextColor={colors.subtle} style={styles.input} returnKeyType="done" />
      <Pressable style={[styles.add, !value.trim() && styles.addDisabled]} disabled={!value.trim()} onPress={() => add()}><Icon name="plus" size={23} color={colors.onAccent} /></Pressable>
    </View>
    <View style={styles.grid}>{EMOJI.map((emoji) => <Pressable key={emoji} style={styles.emoji} onPress={() => add(emoji)}><Text style={styles.emojiText}>{emoji}</Text></Pressable>)}</View>
      </Pressable>
    </Pressable>
  </Modal>;
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.62)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  sheet: { width: '100%', maxWidth: 390, backgroundColor: colors.surface, borderRadius: 18, overflow: 'hidden', elevation: 12 },
  header: { height: 52, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  title: { color: colors.text, fontSize: 16, fontWeight: '600' },
  inputRow: { flexDirection: 'row', gap: 9, padding: 14 },
  input: { flex: 1, height: 42, borderRadius: 9, backgroundColor: colors.surface3, paddingHorizontal: 12, color: colors.text, fontSize: 18 },
  add: { width: 42, height: 42, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent },
  addDisabled: { opacity: .4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, paddingHorizontal: 14, paddingBottom: 16 },
  emoji: { width: 45, height: 45, borderRadius: 9, backgroundColor: colors.surface3, alignItems: 'center', justifyContent: 'center' },
  emojiText: { fontSize: 25 },
});
