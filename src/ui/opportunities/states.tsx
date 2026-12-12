import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radii, spacing, typography } from '@/ui/theme';

export function OpportunitiesLoading() {
  return <View style={styles.loading} accessibilityLabel="Cargando oportunidades">
    <View style={styles.skeletonSearch} />
    <View style={styles.skeletonChips}>{[1, 2, 3].map((key) => <View key={key} style={styles.skeletonChip} />)}</View>
    {[1, 2, 3].map((key) => <View key={key} style={styles.skeletonCard} />)}
    <Text style={styles.loadingText}>Cargando oportunidades...</Text>
  </View>;
}

export function OpportunitiesError({ onRetry }: { onRetry: () => void }) {
  return <CenteredState icon="server-outline" title="No se pudieron cargar las oportunidades" body="Ha habido un problema al leer los datos guardados en este teléfono. Vuelve a intentarlo." footer="Si el problema continúa, cierra y vuelve a abrir la aplicación.">
    <PrimaryButton icon="refresh" label="Reintentar" onPress={onRetry} />
  </CenteredState>;
}

export function OpportunitiesEmpty({ onCreate }: { onCreate: () => void }) {
  return <CenteredState icon="document-text-outline" title="Todavía no tienes oportunidades" body="Registra una comparativa comercial para comenzar a gestionar tus clientes potenciales.">
    <PrimaryButton icon="add" label="Nueva oportunidad" onPress={onCreate} />
  </CenteredState>;
}

export function NoSearchResults({ scopeLabel, onClear }: { scopeLabel: string; onClear: () => void }) {
  return <CenteredState icon="search-outline" title="No encontramos oportunidades" body="No hay coincidencias con tu búsqueda." footer={`Solo se busca en el filtro seleccionado (${scopeLabel}). Prueba con «Todas».`}>
    <OutlineButton icon="close" label="Borrar búsqueda" onPress={onClear} />
  </CenteredState>;
}

export function NoFilterResults({ onReset }: { onReset: () => void }) {
  return <CenteredState icon="options-outline" title="No hay oportunidades con estos filtros" body="Prueba a quitar algún filtro o cambia el estado seleccionado.">
    <OutlineButton icon="refresh" label="Restablecer filtros" onPress={onReset} />
  </CenteredState>;
}

function CenteredState({ icon, title, body, footer, children }: { icon: keyof typeof Ionicons.glyphMap; title: string; body: string; footer?: string; children: ReactNode }) {
  return <View style={styles.centered}><View style={styles.icon}><Ionicons name={icon} size={38} color={colors.brand} /></View><Text style={styles.title}>{title}</Text><Text style={styles.body}>{body}</Text>{children}{footer && <Text style={styles.footer}>{footer}</Text>}</View>;
}

function PrimaryButton({ icon, label, onPress }: ButtonProps) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}><Ionicons name={icon} size={26} color={colors.surface} /><Text style={styles.primaryText}>{label}</Text></Pressable>;
}

function OutlineButton({ icon, label, onPress }: ButtonProps) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.outlineButton, pressed && styles.pressed]}><Ionicons name={icon} size={24} color={colors.brand} /><Text style={styles.outlineText}>{label}</Text></Pressable>;
}

interface ButtonProps { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }
const skeleton = { backgroundColor: colors.skeleton, borderRadius: radii.md } as const;
const styles = StyleSheet.create({
  loading: { gap: spacing.md, paddingTop: spacing.sm }, skeletonSearch: { ...skeleton, height: 48 }, skeletonChips: { flexDirection: 'row', gap: spacing.sm }, skeletonChip: { ...skeleton, width: 120, height: 42 }, skeletonCard: { ...skeleton, height: 170 }, loadingText: { ...typography.body, color: colors.textTertiary, textAlign: 'center' },
  centered: { flex: 1, minHeight: 420, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xxl, paddingBottom: 72 }, icon: { width: 72, height: 72, borderRadius: radii.full, backgroundColor: colors.brandContainer, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.xxl }, title: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 28, textAlign: 'center', color: colors.textPrimary }, body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 23, color: colors.textSecondary, textAlign: 'center', maxWidth: 370, marginTop: spacing.md }, footer: { ...typography.body, color: colors.textTertiary, textAlign: 'center', maxWidth: 340, marginTop: spacing.xl }, primaryButton: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: colors.brand, borderRadius: radii.md, paddingHorizontal: spacing.xxl, marginTop: spacing.xxl }, primaryText: { ...typography.bodyStrong, color: colors.surface }, outlineButton: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderWidth: 1, borderColor: '#C8CFFC', backgroundColor: colors.surface, borderRadius: radii.md, paddingHorizontal: spacing.xl, marginTop: spacing.xxl }, outlineText: { ...typography.bodyStrong, color: colors.brand }, pressed: { opacity: 0.72 },
});
