import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radii, spacing, typography } from '@/ui/theme';

export function AgendaLoading() {
  return <View style={styles.stateContent} accessibilityLabel="Cargando tu agenda">
    <View style={styles.skeletonSummary}>{[0, 1, 2].map((key) => <View key={key} style={styles.skeletonCell} />)}</View>
    <View style={styles.skeletonHeading} />
    {[0, 1, 2].map((key) => <View key={key} style={styles.skeletonCard}><View style={styles.skeletonPhoto} /><View style={styles.skeletonLines}><View style={styles.skeletonWide} /><View style={styles.skeletonNarrow} /><View style={styles.skeletonMedium} /></View><View style={styles.skeletonTime} /></View>)}
    <Text style={styles.loadingLabel}>Cargando tu agenda...</Text>
  </View>;
}

export function AgendaError({ onRetry }: { onRetry: () => void }) {
  return <CenteredState icon="server-outline" iconColor={colors.overdue} iconBackground={colors.overdueContainer} title="No se pudo cargar la agenda" body="Ha habido un problema al leer los datos guardados en este teléfono. Vuelve a intentarlo." footer="Si el problema continúa, cierra y vuelve a abrir la aplicación.">
    <StateButton icon="refresh" label="Reintentar" onPress={onRetry} />
  </CenteredState>;
}

export function AgendaEmpty({ onCreate }: { onCreate: () => void }) {
  return <CenteredState icon="document-text-outline" iconColor={colors.brand} iconBackground={colors.brandContainer} title="Tu agenda está vacía" body="Registra una oportunidad para comenzar a organizar tus seguimientos." footer="Haz una foto de la hoja comparativa y añade el teléfono del cliente.">
    <StateButton icon="add" label="Nueva oportunidad" onPress={onCreate} />
  </CenteredState>;
}

function CenteredState({ icon, iconColor, iconBackground, title, body, footer, children }: { icon: keyof typeof Ionicons.glyphMap; iconColor: string; iconBackground: string; title: string; body: string; footer: string; children: ReactNode }) {
  return <View style={styles.centered}><View style={[styles.stateIcon, { backgroundColor: iconBackground }]}><Ionicons name={icon} size={46} color={iconColor} /></View><Text style={styles.stateTitle}>{title}</Text><Text style={styles.stateBody}>{body}</Text>{children}<Text style={styles.stateFooter}>{footer}</Text></View>;
}

function StateButton({ icon, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.button, pressed && { opacity: 0.75 }]}><Ionicons name={icon} size={28} color={colors.surface} /><Text style={styles.buttonText}>{label}</Text></Pressable>;
}

const skeleton = { backgroundColor: colors.skeleton, borderRadius: radii.sm } as const;
const styles = StyleSheet.create({
  stateContent: { gap: spacing.lg }, skeletonSummary: { flexDirection: 'row', gap: spacing.sm }, skeletonCell: { ...skeleton, flex: 1, height: 68, borderRadius: radii.md }, skeletonHeading: { ...skeleton, width: 110, height: 22 }, skeletonCard: { height: 90, borderRadius: radii.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.md }, skeletonPhoto: { ...skeleton, width: 48, height: 64 }, skeletonLines: { flex: 1, gap: spacing.sm }, skeletonWide: { ...skeleton, width: '70%', height: 14 }, skeletonNarrow: { ...skeleton, width: '46%', height: 12 }, skeletonMedium: { ...skeleton, width: '58%', height: 18 }, skeletonTime: { ...skeleton, width: 44, height: 18 }, loadingLabel: { ...typography.body, color: colors.textTertiary, textAlign: 'center', marginTop: spacing.sm },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xxl, paddingBottom: 60 }, stateIcon: { width: 80, height: 80, borderRadius: radii.full, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.xxxl }, stateTitle: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 28, color: colors.textPrimary, textAlign: 'center' }, stateBody: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 23, color: colors.textSecondary, textAlign: 'center', marginTop: spacing.md, maxWidth: 360 }, button: { minHeight: 56, backgroundColor: colors.brand, borderRadius: radii.md, paddingHorizontal: spacing.xxl, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xxl }, buttonText: { ...typography.bodyStrong, color: colors.surface }, stateFooter: { ...typography.body, color: colors.textTertiary, textAlign: 'center', maxWidth: 340, marginTop: spacing.xl },
});
