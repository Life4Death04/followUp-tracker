import Ionicons from '@expo/vector-icons/Ionicons';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { FollowUpOutcome } from '@/domain/follow-up';
import { AgendaUiItem } from './agenda-provider';
import { colors, dimensions, elevation, fonts, radii, spacing, typography } from '@/ui/theme';

type IconName = keyof typeof Ionicons.glyphMap;

const outcomes: Record<FollowUpOutcome, { label: string; icon: IconName; color: string; background: string }> = {
  NO_ANSWER: { label: 'No contesta', icon: 'call-outline', color: colors.warning, background: '#FFF0D6' },
  AWAITING_RESPONSE: { label: 'Pendiente de respuesta', icon: 'time-outline', color: colors.neutral, background: '#ECEEF1' },
  CONSIDERING: { label: 'En consideración', icon: 'hourglass-outline', color: colors.considering, background: '#F0E8FC' },
  RESCHEDULE_REQUESTED: { label: 'Solicita otro contacto', icon: 'sync-outline', color: colors.brand, background: colors.brandContainer },
  ACCEPTED: { label: 'Oferta aceptada', icon: 'checkmark-circle-outline', color: colors.accepted, background: colors.successContainer },
  CONTRACTED: { label: 'Contratado', icon: 'checkmark-circle-outline', color: colors.accepted, background: colors.successContainer },
  REJECTED: { label: 'Oferta rechazada', icon: 'close-circle-outline', color: colors.overdue, background: colors.overdueContainer },
};

export function FollowUpOutcomeBadge({ outcome }: { outcome: FollowUpOutcome | null }) {
  const config = outcome ? outcomes[outcome] : { label: 'Primer seguimiento', icon: 'sparkles-outline' as IconName, color: colors.new, background: '#DDF3F8' };
  return (
    <View style={[styles.badge, { backgroundColor: config.background }]} accessibilityLabel={`Resultado: ${config.label}`}>
      <Ionicons name={config.icon} size={15} color={config.color} />
      <Text style={[styles.badgeText, { color: config.color }]}>{config.label}</Text>
    </View>
  );
}

export function AgendaSummary({ overdue, today, upcoming, onJump }: {
  overdue: number; today: number; upcoming: number;
  onJump: (section: 'overdue' | 'today' | 'upcoming') => void;
}) {
  const cells = [
    { key: 'overdue' as const, label: 'Atrasados', value: overdue, icon: overdue ? 'alert-circle-outline' : 'checkmark', danger: overdue > 0 },
    { key: 'today' as const, label: 'Hoy', value: today, icon: 'time-outline', active: today > 0 },
    { key: 'upcoming' as const, label: 'Próximos', value: upcoming, icon: 'calendar-outline' },
  ];
  return (
    <View style={styles.summary}>
      {cells.map((cell) => (
        <Pressable
          key={cell.key}
          accessibilityRole="button"
          accessibilityLabel={`${cell.label}: ${cell.value}. Ir a la sección ${cell.label}`}
          onPress={() => onJump(cell.key)}
          style={({ pressed }) => [styles.summaryCell, cell.danger && styles.summaryDanger, cell.active && styles.summaryActive, pressed && styles.pressed]}
        >
          <View style={styles.summaryLabelRow}>
            <Ionicons name={cell.icon as IconName} size={18} color={cell.danger ? colors.overdue : colors.textSecondary} />
            <Text style={[styles.summaryLabel, cell.danger && { color: colors.overdue }]}>{cell.label}</Text>
          </View>
          <Text style={[styles.summaryValue, cell.danger && { color: colors.overdue }, cell.active && { color: colors.brand }, !cell.danger && cell.value === 0 && { color: colors.textTertiary }]}>{cell.value}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function Photo({ uri, compact = false, name }: { uri: string | null; compact?: boolean; name: string }) {
  const size = compact ? 44 : 64;
  if (uri) return <Image source={{ uri }} style={[styles.photo, { width: size, height: size }]} accessibilityLabel={`Foto comparativa de ${name}`} />;
  return (
    <View style={[styles.photo, styles.missingPhoto, { width: size, height: size }]} accessibilityLabel={`Sin foto para ${name}`}>
      <Ionicons name="image-outline" size={compact ? 20 : 24} color={colors.textTertiary} />
      {!compact && <Text style={styles.missingPhotoText}>Sin foto</Text>}
    </View>
  );
}

export function OpportunityCard({ item, variant, timeLabel, secondaryTimeLabel, overdueLabel, scheduleLabel, onOpen, onRegister, onCall, onWhatsApp }: {
  item: AgendaUiItem; variant: 'overdue' | 'today' | 'upcoming'; timeLabel: string;
  secondaryTimeLabel?: string; overdueLabel?: string; scheduleLabel?: string;
  onOpen: () => void; onRegister: () => void; onCall: () => void; onWhatsApp: () => void;
}) {
  const { opportunity } = item;
  const name = opportunity.customerName ?? opportunity.phoneNumber;
  if (variant === 'upcoming') {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={`Abrir ${name}, ${timeLabel}`} onPress={onOpen} style={({ pressed }) => [styles.compactCard, pressed && styles.pressed]}>
        <Photo uri={item.photoUri} compact name={name} />
        <View style={styles.compactIdentity}>
          <Text numberOfLines={1} style={styles.cardName}>{name}</Text>
          <FollowUpOutcomeBadge outcome={item.latestOutcome} />
        </View>
        <Text style={styles.compactTime}>{timeLabel}</Text>
        <Ionicons name="chevron-forward" size={20} color={colors.disabled} />
      </Pressable>
    );
  }

  return (
    <View style={[styles.fullCard, variant === 'overdue' && styles.overdueCard]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Abrir ${name}`} onPress={onOpen} style={({ pressed }) => [styles.cardBody, pressed && styles.pressed]}>
        <Photo uri={item.photoUri} name={name} />
        <View style={styles.identity}>
          <Text numberOfLines={1} style={styles.cardName}>{name}</Text>
          {opportunity.customerName && <Text style={styles.phone}>{opportunity.phoneNumber}</Text>}
          {!opportunity.customerName && <Text style={styles.unnamed}>Sin nombre</Text>}
          <View style={styles.metadataRow}>
            <FollowUpOutcomeBadge outcome={item.latestOutcome} />
            {item.contactCount > 0 && <Text style={styles.contactCount}>{item.contactCount} {item.contactCount === 1 ? 'contacto' : 'contactos'}</Text>}
          </View>
        </View>
        <View style={styles.schedule}>
          {overdueLabel ? <View style={styles.overduePill}><Ionicons name="alert-circle-outline" size={16} color={colors.overdue} /><Text style={styles.overduePillText}>{overdueLabel}</Text></View> : <Text style={styles.time}>{timeLabel}</Text>}
          <Text style={styles.relative}>{secondaryTimeLabel ?? scheduleLabel}</Text>
        </View>
      </Pressable>
      <View style={styles.actions}>
        <Action icon="call-outline" label="Llamar" onPress={onCall} disabled={!item.canCall} />
        <Action icon="chatbubble-outline" label="WhatsApp" onPress={onWhatsApp} disabled={!item.canWhatsApp} />
        <Action icon="clipboard-outline" label="Registrar" onPress={onRegister} primary />
      </View>
    </View>
  );
}

function Action({ icon, label, onPress, disabled = false, primary = false }: { icon: IconName; label: string; onPress: () => void; disabled?: boolean; primary?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.action, primary && styles.primaryAction, pressed && styles.pressed]}>
      <Ionicons name={icon} size={21} color={disabled ? colors.disabled : primary ? colors.onBrandContainer : colors.textPrimary} />
      <Text style={[styles.actionText, primary && { color: colors.onBrandContainer }, disabled && styles.disabledAction]}>{label}</Text>
    </Pressable>
  );
}

export function AgendaSectionHeader({ icon, title, count, trailing }: { icon: IconName; title: string; count: number; trailing?: string }) {
  return <View style={styles.sectionHeader}><View style={styles.sectionTitle}><Ionicons name={icon} size={23} color={title === 'Atrasados' ? colors.overdue : colors.textPrimary} /><Text style={[styles.sectionTitleText, title === 'Atrasados' && { color: colors.overdue }]}>{title}</Text><View style={styles.countPill}><Text style={styles.countText}>{count}</Text></View></View>{trailing && <Text style={styles.sectionTrailing}>{trailing}</Text>}</View>;
}

export function AgendaInfoPanel({ tomorrow, name, time }: { tomorrow: boolean; name?: string; time?: string }) {
  return <View style={[styles.infoPanel, !tomorrow && styles.successPanel]}><View style={[styles.infoIcon, !tomorrow && styles.successIcon]}><Ionicons name={tomorrow ? 'calendar-outline' : 'checkmark'} size={28} color={tomorrow ? colors.textSecondary : colors.surface} /></View><View style={styles.infoText}><Text style={[styles.infoTitle, !tomorrow && { color: '#155D36' }]}>{tomorrow ? 'Hoy no tienes seguimientos' : '¡Agenda al día!'}</Text><Text style={[styles.infoBody, !tomorrow && { color: '#155D36' }]}>{tomorrow ? `El próximo es mañana a las ${time} con ${name}.` : 'No tienes seguimientos pendientes para hoy.'}</Text></View></View>;
}

export function AgendaFab({ compact, onPress }: { compact: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel="Nueva oportunidad" onPress={onPress} style={({ pressed }) => [styles.fab, compact && styles.compactFab, pressed && styles.pressed]}><Ionicons name="add" size={30} color={colors.surface} />{!compact && <Text style={styles.fabText}>Nueva oportunidad</Text>}{compact && <Text style={styles.compactFabLabel}>Nueva</Text>}</Pressable>;
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.72 },
  badge: { alignSelf: 'flex-start', minHeight: 24, paddingHorizontal: 8, borderRadius: radii.full, flexDirection: 'row', alignItems: 'center', gap: 4 },
  badgeText: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 18 },
  summary: { flexDirection: 'row', gap: spacing.sm },
  summaryCell: { flex: 1, minHeight: 72, borderWidth: 1, borderColor: colors.border, borderRadius: radii.md, backgroundColor: colors.surface, padding: spacing.md, justifyContent: 'space-between' },
  summaryDanger: { backgroundColor: colors.overdueContainer, borderColor: '#F3BAB5' }, summaryActive: { borderColor: '#BEC6FB' },
  summaryLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 5 }, summaryLabel: { ...typography.bodyMedium, color: colors.textSecondary },
  summaryValue: { fontFamily: fonts.bold, fontSize: 25, lineHeight: 28, color: colors.textPrimary },
  photo: { borderRadius: radii.sm, backgroundColor: '#D8D4C8' }, missingPhoto: { borderWidth: 1, borderStyle: 'dashed', borderColor: '#B9C0CA', backgroundColor: colors.subtle, alignItems: 'center', justifyContent: 'center' }, missingPhotoText: { fontFamily: fonts.medium, fontSize: 9, color: colors.textTertiary },
  fullCard: { backgroundColor: colors.surface, borderRadius: radii.md, borderWidth: 1, borderColor: colors.border, overflow: 'hidden', ...elevation }, overdueCard: { borderColor: '#F3C1BC' },
  cardBody: { minHeight: 116, padding: spacing.md, flexDirection: 'row', gap: spacing.md }, identity: { flex: 1, minWidth: 0 }, cardName: { ...typography.bodyStrong, color: colors.textPrimary }, phone: { ...typography.body, color: colors.textSecondary, marginTop: 1 }, unnamed: { ...typography.body, color: colors.textTertiary, fontStyle: 'italic' }, metadataRow: { marginTop: spacing.sm, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm }, contactCount: { ...typography.body, color: colors.textTertiary },
  schedule: { alignItems: 'flex-end', maxWidth: 122 }, time: { ...typography.time, color: colors.textPrimary }, relative: { ...typography.body, color: colors.textTertiary, textAlign: 'right', marginTop: 2 }, overduePill: { minHeight: 26, paddingHorizontal: 8, borderRadius: radii.full, backgroundColor: colors.overdueContainer, flexDirection: 'row', alignItems: 'center', gap: 4 }, overduePillText: { ...typography.label, color: colors.overdue },
  actions: { height: dimensions.actionRow, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.subtle, flexDirection: 'row', alignItems: 'stretch' }, action: { flex: 1, minWidth: dimensions.minimumTouchTarget, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }, primaryAction: { backgroundColor: colors.brandContainer, borderRadius: radii.sm, margin: 4 }, actionText: { ...typography.label, color: colors.textPrimary }, disabledAction: { color: colors.disabled, textDecorationLine: 'line-through' },
  compactCard: { height: dimensions.upcomingRow, paddingHorizontal: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.surface, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }, compactIdentity: { flex: 1, minWidth: 0, gap: 2 }, compactTime: { ...typography.bodyStrong, color: colors.textSecondary },
  sectionHeader: { minHeight: 40, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm }, sectionTitle: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm }, sectionTitleText: { ...typography.title, color: colors.textPrimary }, countPill: { borderRadius: radii.full, backgroundColor: '#EEF0F4', minWidth: 26, height: 26, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center' }, countText: { fontFamily: fonts.bold, fontSize: 12, color: colors.textSecondary }, sectionTrailing: { ...typography.body, color: colors.textTertiary },
  infoPanel: { minHeight: 94, borderRadius: radii.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: spacing.lg, flexDirection: 'row', alignItems: 'center', gap: spacing.md }, successPanel: { backgroundColor: colors.successContainer, borderColor: '#B2DFC4' }, infoIcon: { width: 48, height: 48, borderRadius: radii.full, backgroundColor: '#EEF0F4', alignItems: 'center', justifyContent: 'center' }, successIcon: { backgroundColor: colors.accepted }, infoText: { flex: 1 }, infoTitle: { ...typography.title, color: colors.textPrimary }, infoBody: { ...typography.body, color: colors.textSecondary, marginTop: 2 },
  fab: { position: 'absolute', right: spacing.lg, bottom: spacing.lg, minHeight: dimensions.portraitFabHeight, paddingHorizontal: spacing.xl, borderRadius: radii.lg, backgroundColor: colors.brand, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, ...elevation }, fabText: { ...typography.bodyStrong, color: colors.surface }, compactFab: { position: 'relative', right: undefined, bottom: undefined, width: dimensions.landscapeFab, height: dimensions.landscapeFab, paddingHorizontal: 0, marginTop: spacing.lg }, compactFabLabel: { position: 'absolute', top: dimensions.landscapeFab + 4, ...typography.label, color: colors.onBrandContainer },
});
