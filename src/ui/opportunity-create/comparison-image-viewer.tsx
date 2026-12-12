import Ionicons from '@expo/vector-icons/Ionicons';
import { useRef, useState } from 'react';
import {
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, dimensions, fonts, radii, spacing, typography } from '@/ui/theme';

const MIN_SCALE = 1;
const MAX_SCALE = 3;
const SCALE_STEP = 0.2;

export function ComparisonImageViewer({
  uri,
  height,
  hasError,
  onChooseSource,
  onHeightChange,
}: {
  uri: string | null;
  height: number;
  hasError: boolean;
  onChooseSource: (source?: 'camera' | 'library') => void;
  onHeightChange: (height: number) => void;
}) {
  const [scale, setScale] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [fullscreen, setFullscreen] = useState(false);
  const gesture = useRef({ distance: 0, scale: 1, x: 0, y: 0, panX: 0, panY: 0 });
  const lastTap = useRef(0);
  const dragStart = useRef({ y: 0, height });

  const reset = () => {
    setScale(1);
    setPan({ x: 0, y: 0 });
  };
  const changeScale = (delta: number) => {
    setScale((current) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, Number((current + delta).toFixed(1)))));
  };
  const chooseSource = () => {
    setFullscreen(false);
    onChooseSource();
  };
  const startGesture = (event: GestureResponderEvent) => {
    const touches = event.nativeEvent.touches;
    gesture.current = {
      distance: touches.length > 1 ? distance(touches[0], touches[1]) : 0,
      scale,
      x: touches[0]?.pageX ?? 0,
      y: touches[0]?.pageY ?? 0,
      panX: pan.x,
      panY: pan.y,
    };
  };
  const moveGesture = (event: GestureResponderEvent) => {
    const touches = event.nativeEvent.touches;
    if (touches.length > 1) {
      const ratio = distance(touches[0], touches[1]) / Math.max(gesture.current.distance, 1);
      setScale(Math.min(MAX_SCALE, Math.max(MIN_SCALE, gesture.current.scale * ratio)));
    } else if (scale > 1 && touches[0]) {
      setPan({
        x: gesture.current.panX + touches[0].pageX - gesture.current.x,
        y: gesture.current.panY + touches[0].pageY - gesture.current.y,
      });
    }
  };
  const tap = () => {
    const now = Date.now();
    if (now - lastTap.current < 280) {
      if (scale > 1) reset();
      else setScale(2);
    }
    lastTap.current = now;
  };

  if (!uri) {
    return (
      <View style={[styles.empty, hasError && styles.emptyError, { height }]}>
        <View style={styles.cameraCircle}><Ionicons name="camera-outline" size={30} color={colors.brand} /></View>
        <Text style={styles.emptyTitle}>Comparativa comercial <Text style={styles.required}>*</Text></Text>
        <Text style={styles.emptyBody}>Añade una fotografía de la comparativa comercial.</Text>
        {hasError && <Text accessibilityLiveRegion="polite" style={styles.error}>ⓘ  Añade la foto de la comparativa para poder registrar.</Text>}
        <View style={styles.emptyActions}>
          <EmptyAction primary icon="camera-outline" label="Tomar foto" onPress={() => onChooseSource('camera')} />
          <EmptyAction icon="image-outline" label="Elegir de la galería" onPress={() => onChooseSource('library')} />
        </View>
      </View>
    );
  }

  const viewer = (
    <View
      style={styles.imageStage}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderGrant={startGesture}
      onResponderMove={moveGesture}
      onResponderRelease={tap}
    >
      <Image source={{ uri }} resizeMode="contain" style={[styles.image, { transform: [{ translateX: pan.x }, { translateY: pan.y }, { scale }] }]} />
      {!fullscreen && <View style={styles.topControls} pointerEvents="box-none">
        <Pressable accessibilityRole="button" accessibilityLabel="Abrir foto a pantalla completa" style={styles.iconControl} onPress={() => setFullscreen(true)}><Ionicons name="scan-outline" size={27} color="#FFFFFF" /></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Cambiar foto" style={styles.iconControl} onPress={chooseSource}><Ionicons name="camera-outline" size={25} color="#FFFFFF" /></Pressable>
      </View>}
      <View style={styles.bottomControls} pointerEvents="box-none">
        {scale > 1 && <Pressable accessibilityRole="button" accessibilityLabel="Ajustar imagen al visor" onPress={reset} style={styles.iconControl}><Ionicons name="contract-outline" size={24} color="#FFFFFF" /></Pressable>}
        <View style={styles.zoomGroup}>
          <ZoomButton label="Reducir zoom" icon="remove" disabled={scale <= MIN_SCALE} onPress={() => changeScale(-SCALE_STEP)} />
          <Text accessibilityLiveRegion="polite" style={styles.zoomText}>{formatScale(scale)}×</Text>
          <ZoomButton label="Aumentar zoom" icon="add" disabled={scale >= MAX_SCALE} onPress={() => changeScale(SCALE_STEP)} />
        </View>
      </View>
    </View>
  );

  return (
    <>
      <View style={[styles.viewer, { height }]}>{viewer}</View>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Cambiar altura del visor"
        style={styles.dragHandleArea}
        onStartShouldSetResponder={() => true}
        onResponderGrant={(event) => { dragStart.current = { y: event.nativeEvent.pageY, height }; }}
        onResponderMove={(event) => onHeightChange(Math.min(dimensions.opportunityViewerMax, Math.max(dimensions.opportunityViewerMin, dragStart.current.height + event.nativeEvent.pageY - dragStart.current.y)))}
      ><View style={styles.dragHandle} /></View>
      <Modal visible={fullscreen} animationType="fade" onRequestClose={() => setFullscreen(false)}>
        <SafeAreaView style={styles.fullscreen}>
          <View style={styles.fullscreenActions} pointerEvents="box-none">
            <Pressable accessibilityRole="button" accessibilityLabel="Cerrar pantalla completa" onPress={() => setFullscreen(false)} style={styles.iconControl}><Ionicons name="close" size={27} color="#FFFFFF" /></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Cambiar foto" onPress={chooseSource} style={styles.iconControl}><Ionicons name="camera-outline" size={25} color="#FFFFFF" /></Pressable>
          </View>
          <View style={styles.fullscreenViewer}>{viewer}</View>
        </SafeAreaView>
      </Modal>
    </>
  );
}

function distance(a: { pageX: number; pageY: number }, b: { pageX: number; pageY: number }) {
  return Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY);
}

function formatScale(scale: number) {
  return Number(scale.toFixed(1)).toLocaleString('es-ES', { maximumFractionDigits: 1 });
}

function ZoomButton({ label, icon, disabled, onPress }: { label: string; icon: 'add' | 'remove'; disabled: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={styles.zoomButton}><Ionicons name={icon} size={28} color={disabled ? '#8D929B' : '#FFFFFF'} /></Pressable>;
}

function EmptyAction({ primary = false, icon, label, onPress }: { primary?: boolean; icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.emptyAction, primary && styles.emptyActionPrimary, pressed && { opacity: 0.72 }]}><Ionicons name={icon} size={23} color={primary ? '#FFFFFF' : colors.brand} /><Text style={[styles.emptyActionText, primary && { color: '#FFFFFF' }]}>{label}</Text></Pressable>;
}

const overlay = 'rgba(15,18,24,0.74)';
const styles = StyleSheet.create({
  empty: { marginHorizontal: spacing.lg, borderWidth: 1, borderStyle: 'dashed', borderColor: '#B9C1CE', borderRadius: radii.md, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.sm },
  emptyError: { borderColor: colors.overdue }, cameraCircle: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.brandContainer }, emptyTitle: { ...typography.title, color: colors.textPrimary }, required: { color: colors.overdue }, emptyBody: { ...typography.body, fontSize: 16, color: colors.textSecondary, textAlign: 'center' }, error: { ...typography.label, color: colors.overdue, textAlign: 'center' }, emptyActions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md }, emptyAction: { minHeight: 48, paddingHorizontal: spacing.md, borderRadius: radii.md, borderWidth: 1, borderColor: '#C8D0FA', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm }, emptyActionPrimary: { backgroundColor: colors.brand, borderColor: colors.brand }, emptyActionText: { ...typography.bodyStrong, color: colors.brand },
  viewer: { marginHorizontal: spacing.lg, borderRadius: radii.md, overflow: 'hidden', backgroundColor: '#22262E' }, imageStage: { flex: 1, overflow: 'hidden', backgroundColor: '#22262E' }, image: { position: 'absolute', inset: 0 }, topControls: { position: 'absolute', top: spacing.sm, left: spacing.sm, right: spacing.sm, flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'flex-start', gap: spacing.sm }, iconControl: { width: 48, height: 48, borderRadius: radii.md, backgroundColor: overlay, alignItems: 'center', justifyContent: 'center' }, bottomControls: { position: 'absolute', left: spacing.sm, right: spacing.sm, bottom: spacing.sm, flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'flex-end', gap: spacing.sm }, zoomGroup: { height: 48, minWidth: 152, borderRadius: radii.md, backgroundColor: overlay, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, zoomButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }, zoomText: { minWidth: 44, textAlign: 'center', fontFamily: fonts.bold, fontSize: 17, color: '#FFFFFF' }, dragHandleArea: { height: 28, alignItems: 'center', justifyContent: 'center' }, dragHandle: { width: 36, height: 5, borderRadius: 3, backgroundColor: '#BEC4CE' }, fullscreen: { flex: 1, backgroundColor: '#111419' }, fullscreenViewer: { flex: 1 }, fullscreenActions: { position: 'absolute', zIndex: 2, top: spacing.lg, left: spacing.lg, right: spacing.lg, flexDirection: 'row', justifyContent: 'space-between' },
});
