import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, ToastAndroid, View } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { launchImageLibrary } from 'react-native-image-picker';
import { stickerPacks, type StickerItemDef, type StickerPack } from '@shared/content/catalog';
import { formatSize } from '@shared/utils/format';
import { downloadFile, listDownloads } from '@core/engine/VideoEngine';
import { requireOnline } from '@shared/net/online';
import { useOnline } from '@shared/net/useOnline';
import OfflineBanner from '@shared/ui/OfflineBanner';
import { markDownloaded, useDownloaded } from '@shared/content/downloaded';
import { colors, radius } from '@core/theme';

// Stickers tool (E4): built-in packs (assets), downloadable packs (catalog, cached), Emoji (typed /
// tapped emoji become text items, so they render with the text engine), My stickers (PNG from
// the gallery, transparency kept). Picked images become sticker items on the yellow track.

const EMOJI = ['😀', '😂', '😍', '🥰', '😎', '🤩', '🔥', '✨', '❤️', '💖', '👏', '👍', '🎉', '🎂', '🎁', '💯', '🌈', '⭐', '🌙', '🕌', '💍', '🌹', '🎈', '🙏', '💐'];
const MY = 'mine';
const COLS = 5;

interface Props {
  /** Emoji: added as a text item. */
  onAdd: (emoji: string) => void;
  /** Image sticker (asset:// or file://). */
  onAddImage: (src: string, animated?: boolean) => void;
  onClose: () => void;
}

export default function StickerSheet({ onAdd, onAddImage, onClose }: Props) {
  const [tab, setTab] = useState<string>(stickerPacks[0]?.id ?? 'emoji');
  const pack = stickerPacks.find((p) => p.id === tab);
  return (
    <View style={styles.sheet}>
      <View style={styles.header}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>
          {[...stickerPacks.map((p) => ({ id: p.id, name: p.name })), { id: MY, name: 'My stickers' }].map((t) => (
            <Pressable key={t.id} onPress={() => setTab(t.id)} style={styles.tab} hitSlop={4}>
              <Text style={[styles.tabTxt, tab === t.id && styles.tabOn]}>{t.name}</Text>
              {tab === t.id && <View style={styles.underline} />}
            </Pressable>
          ))}
        </ScrollView>
        <Pressable onPress={onClose} hitSlop={10} style={styles.done}><Icon name="checkmark" size={26} color={colors.accent} /></Pressable>
      </View>
      <ScrollView style={styles.body}>
        {tab === MY ? <MyStickers onAddImage={onAddImage} /> : tab === 'emoji' ? <EmojiPack pack={pack} onAdd={onAdd} onAddImage={onAddImage} /> : pack ? <Pack pack={pack} onAddImage={onAddImage} /> : null}
      </ScrollView>
    </View>
  );
}

function Grid({ children }: { children: React.ReactNode }) {
  return <View style={styles.grid}>{children}</View>;
}

function Cell({ src, animated, onPress }: { src?: string; animated?: boolean; onPress: () => void }) {
  return (
    <Pressable style={styles.cell} onPress={onPress}>
      {src ? <Image source={{ uri: src }} style={styles.img} resizeMode="contain" /> : null}
      {animated && <View style={styles.animDot} />}
    </Pressable>
  );
}

function Pack({ pack, onAddImage }: { pack: StickerPack; onAddImage: Props['onAddImage'] }) {
  const remote = !pack.builtIn;
  const [local, setLocal] = useState<Record<string, string>>({}); // item id -> file:// once downloaded
  const [progress, setProgress] = useState<number | null>(null);
  const { offline, checking, retry } = useOnline();
  const packDownloaded = useDownloaded('stickers').has(pack.id);
  // A pack downloaded earlier: its files are cached, so resolve them without the network.
  useEffect(() => {
    if (!remote || !packDownloaded || Object.keys(local).length) return;
    Promise.all(pack.items.map((it) => downloadFile(it.src, 'stickers').then((u) => [it.id, u] as const)))
      .then((pairs) => setLocal(Object.fromEntries(pairs)))
      .catch(() => {});
  }, [remote, packDownloaded, pack.items, local]);

  const download = () =>
    requireOnline(`${pack.name} stickers`, async () => {
      setProgress(0);
      const next: Record<string, string> = {};
      try {
        for (let i = 0; i < pack.items.length; i++) {
          next[pack.items[i].id] = await downloadFile(pack.items[i].src, 'stickers');
          setProgress(Math.round(((i + 1) / pack.items.length) * 100));
        }
        setLocal(next);
        markDownloaded('stickers', pack.id);
      } catch {
        ToastAndroid.show('Download failed. Check your connection and try again.', ToastAndroid.SHORT);
      } finally {
        setProgress(null);
      }
    });

  if (pack.items.length === 0) return <Text style={styles.note}>No stickers in this pack yet.</Text>;
  const ready = !remote || Object.keys(local).length === pack.items.length;
  return (
    <View style={remote && offline && !packDownloaded && styles.faded}>
      {remote && offline && <OfflineBanner onRetry={retry} checking={checking} />}
      {remote && packDownloaded && <Text style={styles.offlineOk}>✓ Offline</Text>}
      {remote && !ready && (
        <View style={styles.packBar}>
          <View style={styles.flex}>
            <Text style={styles.packName}>{pack.name}</Text>
            <Text style={styles.note}>{[`${pack.items.length} stickers`, formatSize(pack.sizeBytes), offline && 'Needs internet'].filter(Boolean).join(' · ')}</Text>
          </View>
          {progress === null ? (
            <Pressable style={[styles.dl, offline && styles.dim]} onPress={download} disabled={offline}><Text style={styles.dlTxt}>Download</Text></Pressable>
          ) : (
            <View style={styles.dlProgress}><View style={[styles.dlFill, { width: `${progress}%` }]} /><Text style={styles.dlPct}>{progress}%</Text></View>
          )}
        </View>
      )}
      <Grid>
        {pack.items.map((it: StickerItemDef) => (
          <Cell key={it.id} src={remote ? local[it.id] ?? it.src : it.src} animated={it.animated}
            onPress={() => (ready ? onAddImage(remote ? local[it.id] : it.src, it.animated) : download())} />
        ))}
      </Grid>
    </View>
  );
}

function EmojiPack({ pack, onAdd, onAddImage }: { pack?: StickerPack; onAdd: Props['onAdd']; onAddImage: Props['onAddImage'] }) {
  const [value, setValue] = useState('');
  const add = () => {
    if (value.trim()) onAdd(value.trim());
    setValue('');
  };
  return (
    <View>
      <View style={styles.inputRow}>
        <TextInput value={value} onChangeText={setValue} onSubmitEditing={add} placeholder="Type or paste an emoji" placeholderTextColor={colors.subtle} style={styles.input} returnKeyType="done" />
        <Pressable style={[styles.add, !value.trim() && styles.dim]} disabled={!value.trim()} onPress={add}><Icon name="add" size={22} color={colors.onAccent} /></Pressable>
      </View>
      <Grid>
        {pack?.items.map((it) => <Cell key={it.id} src={it.src} animated={it.animated} onPress={() => onAddImage(it.src, it.animated)} />)}
        {EMOJI.map((e) => (
          <Pressable key={e} style={styles.cell} onPress={() => onAdd(e)}><Text style={styles.emoji}>{e}</Text></Pressable>
        ))}
      </Grid>
    </View>
  );
}

function MyStickers({ onAddImage }: { onAddImage: Props['onAddImage'] }) {
  const [items, setItems] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(() => {
    listDownloads('mystickers').then(setItems).catch(() => setItems([]));
  }, []);
  useEffect(refresh, [refresh]);

  const pick = async () => {
    const res = await launchImageLibrary({ mediaType: 'photo', selectionLimit: 1 });
    const uri = res.assets?.[0]?.uri;
    if (res.didCancel || !uri) return;
    setBusy(true);
    try {
      const local = await downloadFile(uri, 'mystickers'); // copies the file as-is (PNG keeps transparency)
      refresh();
      onAddImage(local);
    } catch {
      ToastAndroid.show("Couldn't add that image", ToastAndroid.SHORT);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View>
      <Text style={styles.note}>PNG with a transparent background works best.</Text>
      <Grid>
        <Pressable style={[styles.cell, styles.addCell]} onPress={pick} disabled={busy}>
          {busy ? <ActivityIndicator color={colors.accent} /> : <Icon name="add" size={28} color={colors.text} />}
        </Pressable>
        {(items ?? []).map((u) => <Cell key={u} src={u} onPress={() => onAddImage(u)} />)}
      </Grid>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: 380 },
  header: { flexDirection: 'row', alignItems: 'center', height: 52, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border, paddingRight: 12 },
  tabs: { paddingHorizontal: 12, gap: 18 },
  tab: { height: 52, justifyContent: 'center', alignItems: 'center' },
  tabTxt: { color: colors.muted, fontSize: 14, fontWeight: '600' },
  tabOn: { color: colors.text },
  underline: { position: 'absolute', bottom: 0, width: 24, height: 2.5, borderRadius: 2, backgroundColor: colors.accent },
  done: { minWidth: 44, minHeight: 44, alignItems: 'flex-end', justifyContent: 'center' },
  body: { padding: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / COLS}%`, aspectRatio: 1, padding: 6, alignItems: 'center', justifyContent: 'center' },
  img: { width: '100%', height: '100%' },
  animDot: { position: 'absolute', top: 6, right: 6, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.stickerTrack },
  emoji: { fontSize: 30 },
  addCell: { backgroundColor: colors.surface3, borderRadius: radius.sm, margin: 4, width: `${100 / COLS - 2}%` },
  note: { color: colors.muted, fontSize: 12, padding: 6 },
  inputRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 4, paddingBottom: 6 },
  input: { flex: 1, height: 44, borderRadius: radius.sm, backgroundColor: colors.surface3, color: colors.text, paddingHorizontal: 12 },
  add: { width: 44, height: 44, borderRadius: radius.sm, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  dim: { opacity: 0.4 },
  faded: { opacity: 0.55 },
  offlineOk: { color: colors.audioTrack, fontWeight: '700', fontSize: 12, padding: 6 },
  packBar: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 6 },
  flex: { flex: 1 },
  packName: { color: colors.text, fontWeight: '700', fontSize: 15 },
  dl: { backgroundColor: colors.accent, borderRadius: radius.sm, paddingHorizontal: 16, minHeight: 40, justifyContent: 'center' },
  dlTxt: { color: colors.onAccent, fontWeight: '700' },
  dlProgress: { width: 110, height: 40, borderRadius: radius.sm, backgroundColor: colors.surface3, overflow: 'hidden', justifyContent: 'center' },
  dlFill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: colors.accent },
  dlPct: { color: colors.text, fontWeight: '700', textAlign: 'center' },
});
