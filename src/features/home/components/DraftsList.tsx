import React, { useCallback, useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { useFocusEffect } from '@react-navigation/native';
import { deleteDraft, getSetting, getThumbnails, listDrafts, loadDraftJson, saveDraftJson, setSetting, type DraftSummary } from '@core/engine/VideoEngine';
import { colors, radius } from '@core/theme';
import { showAlert, showPrompt } from '@shared/ui/AppAlert';

const clock = (ms: number) => {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
const when = (t: number) => {
  const d = new Date(t);
  const today = new Date();
  return d.toDateString() === today.toDateString()
    ? `Today ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`
    : d.toLocaleDateString();
};

/** Home: saved projects, newest first. Refreshes whenever Home comes back into view. */
interface Props {
  onOpen: (projectJson: string) => void;
  /** Empty state buttons. */
  onStart: () => void;
  onTemplates: () => void;
}

export default function DraftsList({ onOpen, onStart, onTemplates }: Props) {
  const [drafts, setDrafts] = useState<DraftSummary[] | null>(null);
  const [sort, setSortState] = useState<'edited' | 'name'>('edited');
  const [view, setViewState] = useState<'list' | 'grid'>('list');
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [deleting, setDeleting] = useState(false);
  const toggle = (id: string) => setSelected((previous) => {
    const next = new Set(previous);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const cancelSelection = () => { setSelecting(false); setSelected(new Set()); };
  // Sort + list / grid are remembered across app starts (settings.json).
  useEffect(() => {
    getSetting('draftsSort').then((v) => (v === 'name' || v === 'edited') && setSortState(v));
    getSetting('draftsView').then((v) => (v === 'list' || v === 'grid') && setViewState(v));
  }, []);
  const setSort = (v: 'edited' | 'name') => {
    setSortState(v);
    setSetting('draftsSort', v);
  };
  const setView = (v: 'list' | 'grid') => {
    setViewState(v);
    setSetting('draftsView', v);
  };
  const refresh = useCallback(() => {
    listDrafts().then(setDrafts).catch((e) => {
      console.warn('[drafts]', e?.message ?? e);
      setDrafts([]);
    });
  }, []);
  useFocusEffect(refresh);

  const open = async (d: DraftSummary) => {
    try {
      onOpen(await loadDraftJson(d.id));
    } catch (e: any) {
      showAlert("Couldn't open this draft", e?.message ?? String(e));
    }
  };
  const remove = (d: DraftSummary) =>
    showAlert('Delete draft?', `"${d.name}" from ${when(d.updatedAt)} will be deleted. This can't be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteDraft(d.id).then(refresh) },
    ]);

  const removeSelected = () => {
    const ids = [...selected];
    if (!ids.length || deleting) return;
    showAlert('Delete drafts?', `${ids.length} selected draft${ids.length === 1 ? '' : 's'} will be deleted. This can't be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        setDeleting(true);
        const results = await Promise.allSettled(ids.map((id) => deleteDraft(id)));
        const failed = results.filter((result) => result.status === 'rejected').length;
        setDeleting(false);
        cancelSelection();
        refresh();
        if (failed) showAlert("Couldn't delete all drafts", `${failed} draft${failed === 1 ? '' : 's'} could not be deleted. Please try again.`);
      } },
    ]);
  };

  /** Rename = load, change `name`, save (the draft file is the source of truth while on Home). */
  const rename = (d: DraftSummary) =>
    showPrompt('Rename draft', undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Save',
        onPress: async (value) => {
          const name = (value ?? '').trim().slice(0, 60);
          if (!name || name === d.name) return;
          try {
            const p = JSON.parse(await loadDraftJson(d.id));
            await saveDraftJson(JSON.stringify({ ...p, name }));
            refresh();
          } catch (e: any) {
            showAlert("Couldn't rename this draft", e?.message ?? String(e));
          }
        },
      },
    ], { defaultValue: d.name, placeholder: 'Project name' });
  const actions = (d: DraftSummary) =>
    showAlert(d.name, undefined, [
      { text: 'Rename', onPress: () => rename(d) },
      { text: 'Delete', style: 'destructive', onPress: () => remove(d) },
      { text: 'Cancel', style: 'cancel' },
    ]);

  if (drafts === null) return null;
  if (drafts.length === 0)
    return (
      <View style={styles.emptyBox}>
        <Icon name="film-outline" size={34} color={colors.subtle} />
        <Text style={styles.emptyTitle}>No drafts yet</Text>
        <Text style={styles.empty}>Your projects are saved here automatically.</Text>
        <View style={styles.emptyActions}>
          <Pressable style={styles.emptyPrimary} onPress={onStart}><Text style={styles.emptyPrimaryTxt}>Start editing</Text></Pressable>
          <Pressable style={styles.emptySecondary} onPress={onTemplates}><Text style={styles.emptySecondaryTxt}>Try a template</Text></Pressable>
        </View>
      </View>
    );
  const sorted =
    sort === 'name'
      ? [...drafts].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }) || b.updatedAt - a.updatedAt)
      : drafts; // native list is already newest first
  return (
    <View style={styles.flex}>
      <View style={styles.selectionRow}>
        {selecting ? <>
          <Pressable onPress={cancelSelection} disabled={deleting}><Text style={styles.selectionText}>Cancel</Text></Pressable>
          <Pressable onPress={() => setSelected(new Set(drafts.map((d) => d.id)))} disabled={deleting}><Text style={styles.selectionText}>Select all</Text></Pressable>
          <View style={styles.flex} />
          <Pressable onPress={removeSelected} disabled={!selected.size || deleting} accessibilityRole="button" accessibilityLabel={`Delete ${selected.size} selected drafts`} style={[styles.deleteButton, (!selected.size || deleting) && styles.disabled]}>
            <Icon name="trash-outline" size={18} color="#FFFFFF" />
            <Text style={styles.deleteText}>Delete ({selected.size})</Text>
          </Pressable>
        </> : <>
          <View style={styles.flex} />
          <Pressable onPress={() => setSelecting(true)} accessibilityRole="button" accessibilityLabel="Select drafts"><Text style={styles.selectionText}>Select</Text></Pressable>
        </>}
      </View>
      <View style={styles.sortRow}>
        {(['edited', 'name'] as const).map((k) => (
          <Pressable key={k} onPress={() => setSort(k)} style={[styles.sortChip, sort === k && styles.sortChipOn]} hitSlop={4}>
            <Text style={[styles.sortTxt, sort === k && styles.sortTxtOn]}>{k === 'edited' ? 'Last edited' : 'Name'}</Text>
          </Pressable>
        ))}
        <View style={styles.flex} />
        {/* List / grid toggle */}
        <View style={styles.viewToggle}>
          {(['list', 'grid'] as const).map((k) => (
            <Pressable key={k} onPress={() => setView(k)} style={[styles.viewBtn, view === k && styles.viewBtnOn]} hitSlop={4}
              accessibilityRole="button" accessibilityLabel={k === 'list' ? 'List view' : 'Grid view'} accessibilityState={{ selected: view === k }}>
              <Icon name={k === 'list' ? 'list-outline' : 'grid-outline'} size={18} color={view === k ? colors.onAccent : colors.text} />
            </Pressable>
          ))}
        </View>
      </View>
      {/* Plain rendering: Home already scrolls (a FlatList inside a ScrollView would warn and misbehave). */}
      {view === 'grid' ? (
        <View style={styles.grid}>
          {rows(sorted, GRID_COLUMNS).map((row) => (
            <View key={row[0].id} style={styles.gridRow}>
              {row.map((d) => (
                <Pressable key={d.id} style={styles.tile} onPress={() => selecting ? toggle(d.id) : open(d)} onLongPress={() => { if (!selecting) { setSelecting(true); toggle(d.id); } }} accessibilityState={selecting ? { selected: selected.has(d.id) } : undefined}>
                  <View>
                    <Cover d={d} style={styles.tileCover} />
                    <View style={styles.tileDur}>
                      <Icon name="play" size={10} color={colors.text} />
                      <Text style={styles.tileDurTxt}>{clock(d.durationMs)}</Text>
                    </View>
                    {selecting ? <View style={styles.tileMore} pointerEvents="none"><Icon name={selected.has(d.id) ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={selected.has(d.id) ? colors.accent : colors.text} /></View> : <Pressable hitSlop={8} onPress={() => actions(d)} style={styles.tileMore} accessibilityLabel="Draft options"><Icon name="ellipsis-horizontal" size={16} color={colors.text} /></Pressable>}
                  </View>
                  <Text numberOfLines={1} style={styles.tileName}>{d.name}</Text>
                  <Text numberOfLines={1} style={styles.meta}>{when(d.updatedAt)}</Text>
                </Pressable>
              ))}
              {Array.from({ length: GRID_COLUMNS - row.length }, (_, i) => <View key={`pad-${i}`} style={styles.tile} />)}
            </View>
          ))}
        </View>
      ) : (
        <View style={styles.grid}>
          {sorted.map((d) => (
            <Pressable key={d.id} style={styles.card} onPress={() => selecting ? toggle(d.id) : open(d)} onLongPress={() => { if (!selecting) { setSelecting(true); toggle(d.id); } }} accessibilityState={selecting ? { selected: selected.has(d.id) } : undefined}>
              <Cover d={d} />
              <View style={styles.info}>
                <Text numberOfLines={1} style={styles.name}>{d.name}</Text>
                <Text style={styles.meta}>{clock(d.durationMs)} · {when(d.updatedAt)}</Text>
              </View>
              {selecting ? <Icon name={selected.has(d.id) ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={selected.has(d.id) ? colors.accent : colors.muted} /> : <Pressable hitSlop={12} onPress={() => actions(d)} style={styles.more} accessibilityLabel="Draft options"><Icon name="ellipsis-vertical" size={18} color={colors.muted} /></Pressable>}
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

function Cover({ d, style }: { d: DraftSummary; style?: StyleProp<ViewStyle> }) {
  const [uri, setUri] = useState<string | null>(d.coverKind === 'image' ? d.coverUri : null);
  useEffect(() => {
    if (d.coverKind !== 'video' || !d.coverUri) return;
    let alive = true;
    const t = Math.max(0, d.coverSourceMs);
    getThumbnails(d.coverUri, t, t + 1, 1, 240)
      .then((p) => alive && setUri(p[0] ?? null))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [d.coverUri, d.coverKind, d.coverSourceMs]);
  return (
    <View style={[styles.cover, style]}>
      {uri ? <Image source={{ uri: uri.startsWith('/') ? `file://${uri}` : uri }} style={StyleSheet.absoluteFill} /> : <Icon name="film-outline" size={26} color={colors.subtle} />}
    </View>
  );
}

const GRID_COLUMNS = 3;
const rows = <T,>(list: T[], n: number) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));

const styles = StyleSheet.create({
  flex: { flex: 1 },
  selectionRow: { flexDirection: 'row', alignItems: 'center', gap: 16, marginBottom: 10, minHeight: 44 },
  selectionText: { color: colors.accent, fontSize: 14, fontWeight: '700' },
  deleteButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44, paddingHorizontal: 14, borderRadius: 12, backgroundColor: '#C93642' },
  deleteText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  disabled: { opacity: 0.4 },
  sortRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  viewToggle: { flexDirection: 'row', backgroundColor: colors.surface3, borderRadius: 999, padding: 3 },
  viewBtn: { width: 36, height: 30, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  viewBtnOn: { backgroundColor: colors.accent },
  gridRow: { flexDirection: 'row', gap: 10 },
  tile: { flex: 1, gap: 3 },
  tileCover: { width: '100%', height: undefined, aspectRatio: 3 / 4, borderRadius: radius.md },
  tileDur: { position: 'absolute', left: 6, bottom: 6, flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999 },
  tileDurTxt: { color: colors.text, fontSize: 11, fontWeight: '700' },
  tileMore: { position: 'absolute', right: 4, top: 4, width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  tileName: { color: colors.text, fontSize: 13, fontWeight: '600', marginTop: 4 },
  sortChip: { paddingHorizontal: 14, minHeight: 36, justifyContent: 'center', borderRadius: 999, backgroundColor: colors.surface3 },
  sortChipOn: { backgroundColor: colors.accent },
  sortTxt: { color: colors.text, fontSize: 13, fontWeight: '600' },
  sortTxtOn: { color: colors.onAccent },
  empty: { color: colors.muted, textAlign: 'center' },
  emptyBox: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface2, borderRadius: radius.md, padding: 18, alignItems: 'center', gap: 8 },
  emptyTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
  emptyActions: { flexDirection: 'row', gap: 10, marginTop: 8 },
  emptyPrimary: { backgroundColor: colors.accent, borderRadius: radius.sm, paddingHorizontal: 16, minHeight: 44, justifyContent: 'center' },
  emptyPrimaryTxt: { color: colors.onAccent, fontWeight: '700' },
  emptySecondary: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, paddingHorizontal: 16, minHeight: 44, justifyContent: 'center' },
  emptySecondaryTxt: { color: colors.text, fontWeight: '600' },
  grid: { gap: 10, paddingBottom: 24 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.surface, borderRadius: radius.md, padding: 10, minHeight: 64 },
  cover: { width: 54, height: 72, borderRadius: 8, overflow: 'hidden', backgroundColor: colors.surface3, alignItems: 'center', justifyContent: 'center' },
  info: { flex: 1, gap: 4 },
  name: { color: colors.text, fontSize: 15, fontWeight: '600' },
  meta: { color: colors.muted, fontSize: 12 },
  more: { padding: 8, minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
