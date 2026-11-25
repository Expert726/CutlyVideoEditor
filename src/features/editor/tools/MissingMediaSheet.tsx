import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import type { Clip } from '@core/project/types';
import { colors, radius } from '@core/theme';

// "Some media is missing" (opening a draft whose files were deleted / moved). One missing clip
// at a time; the timeline shows striped placeholders for all of them.

interface Props {
  clip: Clip;
  /** Clip number on the timeline (1-based) and how many clips are missing in total. */
  position: number;
  missingClips: number;
  /** Missing audio / overlay files (only listed; remove them from the timeline). */
  otherMissing: number;
  onReplace: () => void;
  onRemove: () => void;
  onLater: () => void;
}

export default function MissingMediaSheet({ clip, position, missingClips, otherMissing, onReplace, onRemove, onLater }: Props) {
  return (
    <View style={styles.backdrop}>
      <View style={styles.sheet}>
        <View style={styles.head}>
          <Icon name="alert-circle-outline" size={26} color={colors.danger} />
          <Text style={styles.title}>Some media is missing</Text>
        </View>
        <Text style={styles.msg}>
          Clip {position} ({clip.kind === 'image' ? 'photo' : 'video'}) can't be found. It may have been deleted or moved.
          {missingClips > 1 ? ` ${missingClips - 1} more clip${missingClips > 2 ? 's are' : ' is'} missing too.` : ''}
          {otherMissing > 0 ? ` ${otherMissing} audio / overlay file${otherMissing > 1 ? 's are' : ' is'} also missing.` : ''}
        </Text>
        <View style={styles.clipCard}><Icon name={clip.kind === 'image' ? 'image-outline' : 'videocam-outline'} size={22} color={colors.muted}/><View><Text style={styles.clipTitle}>Clip {position} · {clip.kind === 'image' ? 'Photo' : 'Video'}</Text><Text style={styles.clipDetail}>{((clip.endMs - clip.startMs) / 1000).toFixed(1)} seconds</Text></View></View>
        <Pressable style={styles.primary} onPress={onReplace}><Text style={styles.primaryTxt}>Replace media</Text></Pressable>
        <Pressable style={styles.secondary} onPress={onRemove}><Text style={styles.danger}>Remove clip {position}</Text></Pressable>
        <Pressable style={styles.ghost} onPress={onLater}><Text style={styles.ghostTxt}>Decide later</Text></Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFillObject, zIndex: 60, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { color: colors.text, fontSize: 18, fontWeight: '700' },
  msg: { color: colors.muted, lineHeight: 20, marginBottom: 6 },
  clipCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, backgroundColor: colors.surface3, borderRadius: radius.md, marginBottom: 4 },
  clipTitle: { color: colors.text, fontWeight: '700' },
  clipDetail: { color: colors.muted, fontSize: 12, marginTop: 3 },
  primary: { backgroundColor: colors.accent, borderRadius: radius.md, minHeight: 50, alignItems: 'center', justifyContent: 'center' },
  primaryTxt: { color: colors.onAccent, fontWeight: '700', fontSize: 15 },
  secondary: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  danger: { color: colors.danger, fontWeight: '600' },
  ghost: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  ghostTxt: { color: colors.muted },
});
