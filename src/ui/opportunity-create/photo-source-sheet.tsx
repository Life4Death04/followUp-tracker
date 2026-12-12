import Ionicons from '@expo/vector-icons/Ionicons';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, fonts, radii, spacing, typography } from '@/ui/theme';

export function PhotoSourceSheet({
  visible,
  isChange,
  onCamera,
  onLibrary,
  onClose,
}: {
  visible: boolean;
  isChange: boolean;
  onCamera: () => void;
  onLibrary: () => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityRole="button" accessibilityLabel="Cerrar selector de foto" style={styles.backdrop} onPress={onClose}>
        <Pressable accessible={false} style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.xl) }]} onPress={() => {}}>
          <View style={styles.handle} />
          <Text style={styles.title}>{isChange ? 'Cambiar foto' : 'Añadir foto'}</Text>
          {isChange && (
            <Text style={styles.description}>
              Los datos que has introducido se conservarán. Si cancelas, se mantiene la foto actual.
            </Text>
          )}
          <SourceAction icon="camera-outline" label="Tomar una foto nueva" onPress={onCamera} />
          <SourceAction icon="image-outline" label="Elegir de la galería" onPress={onLibrary} />
          <Pressable accessibilityRole="button" accessibilityLabel="Cancelar selección de foto" onPress={onClose} style={({ pressed }) => [styles.cancel, pressed && styles.pressed]}>
            <Text style={styles.cancelText}>Cancelar</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function SourceAction({ icon, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
      <Ionicons name={icon} size={27} color={colors.textPrimary} />
      <Text style={styles.actionText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(21,25,34,0.46)' },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: spacing.xl, gap: spacing.sm },
  handle: { width: 32, height: 5, borderRadius: 3, backgroundColor: '#C6CBD4', alignSelf: 'center', marginBottom: spacing.sm },
  title: { fontFamily: fonts.bold, fontSize: 24, lineHeight: 31, color: colors.textPrimary },
  description: { ...typography.body, fontSize: 16, lineHeight: 23, color: colors.textSecondary, marginBottom: spacing.md },
  action: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: spacing.lg, paddingHorizontal: spacing.xs },
  actionText: { ...typography.bodyStrong, fontSize: 17, color: colors.textPrimary },
  cancel: { minHeight: 48, borderWidth: 1, borderColor: '#C8D0FA', borderRadius: radii.md, alignItems: 'center', justifyContent: 'center', marginTop: spacing.md },
  cancelText: { ...typography.bodyStrong, color: colors.brand },
  pressed: { opacity: 0.7 },
});
