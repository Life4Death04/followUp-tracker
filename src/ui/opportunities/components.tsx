import Ionicons from '@expo/vector-icons/Ionicons';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  CrmRegistrationFilter,
  CrmRegistrationFilterValue,
  OpportunityOrder,
  OpportunityOrderValue,
  OpportunityScope,
  OpportunityScopeCounts,
  OpportunityScopeValue,
} from '@/application';
import { FollowUpOutcome } from '@/domain/follow-up';
import { OpportunityStatus } from '@/domain/opportunity';
import { AgendaFab } from '@/ui/agenda/components';
import { colors, elevation, fonts, radii, spacing, typography } from '@/ui/theme';
import { OpportunityUiItem } from './opportunities-provider';
import { formatCapturedAt, formatOverdue, formatSchedule, formatShortDate, outcomeLabels } from './formatters';

type IconName = keyof typeof Ionicons.glyphMap;

export const scopeLabels: Record<OpportunityScopeValue, string> = {
  ACTIVE: 'Activas', NEW: 'Nuevas', IN_PROGRESS: 'En seguimiento',
  CONVERTED: 'Convertidas', ALL: 'Todas',
};

export const orderLabels: Record<OpportunityOrderValue, string> = {
  CAPTURED_DESC: 'Más recientes', CAPTURED_ASC: 'Más antiguas',
  NEXT_FOLLOW_UP: 'Próximo seguimiento', UPDATED_DESC: 'Última actualización',
};

export function OpportunitiesHeader({ total }: { total: number }) {
  return <View style={styles.header}><View style={styles.totalRow}><Ionicons name="layers-outline" size={18} color={colors.textSecondary} /><Text style={styles.totalText}>{total ? `${total} oportunidades registradas` : 'Sin oportunidades registradas'}</Text></View><Text style={styles.heading}>Oportunidades</Text></View>;
}

export function SearchBar({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return <View style={[styles.search, value.length > 0 && styles.searchFocused]}><Ionicons name="search-outline" size={24} color={colors.textSecondary} /><TextInput accessibilityLabel="Buscar por nombre o teléfono" value={value} onChangeText={onChange} placeholder="Buscar por nombre o teléfono..." placeholderTextColor="#737373" style={styles.searchInput} returnKeyType="search" />{value.length > 0 && <Pressable accessibilityRole="button" accessibilityLabel="Borrar búsqueda" onPress={() => onChange('')} hitSlop={10}><Ionicons name="close" size={24} color={colors.textSecondary} /></Pressable>}</View>;
}

export function ScopeChips({ scope, counts, onChange }: { scope: OpportunityScopeValue; counts: OpportunityScopeCounts; onChange: (scope: OpportunityScopeValue) => void }) {
  const chips = [
    [OpportunityScope.ACTIVE, counts.active], [OpportunityScope.NEW, counts.new],
    [OpportunityScope.IN_PROGRESS, counts.inProgress], [OpportunityScope.CONVERTED, counts.converted],
    [OpportunityScope.ALL, counts.all],
  ] as const;
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>{chips.map(([value, count]) => {
    const active = scope === value;
    return <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: active }} onPress={() => onChange(value)} style={({ pressed }) => [styles.chip, active && styles.chipActive, pressed && styles.pressed]}>{active && <Ionicons name="checkmark" size={20} color={colors.surface} />}<Text style={[styles.chipText, active && styles.chipTextActive]}>{scopeLabels[value]}</Text><View style={[styles.count, active && styles.countActive]}><Text style={[styles.countText, active && styles.countTextActive]}>{count}</Text></View></Pressable>;
  })}</ScrollView>;
}

export function ResultsToolbar({ count, search, order, filterCount, onOrder, onFilters }: { count: number; search: string; order: OpportunityOrderValue; filterCount: number; onOrder: () => void; onFilters: () => void }) {
  const result = search ? `${count} ${count === 1 ? 'resultado' : 'resultados'} para «${search}»` : `${count} ${count === 1 ? 'oportunidad' : 'oportunidades'}`;
  return <View style={styles.toolbar}><Text numberOfLines={1} style={styles.resultCount}>{result}</Text><Pressable accessibilityRole="button" onPress={onOrder} style={({ pressed }) => [styles.toolbarAction, pressed && styles.pressed]}><Ionicons name="swap-vertical" size={21} color={colors.brand} /><Text style={styles.toolbarText}>{orderLabels[order]}</Text><Ionicons name="chevron-down" size={18} color={colors.brand} /></Pressable><Pressable accessibilityRole="button" onPress={onFilters} style={({ pressed }) => [styles.toolbarAction, filterCount > 0 && styles.toolbarActionActive, pressed && styles.pressed]}><Ionicons name="options-outline" size={21} color={colors.brand} /><Text style={styles.toolbarText}>Filtros</Text>{filterCount > 0 && <View style={styles.filterCount}><Text style={styles.filterCountText}>{filterCount}</Text></View>}</Pressable></View>;
}

export function ActiveFilters({ outcomes, onRemove }: { outcomes: readonly (FollowUpOutcome | null)[]; onRemove: (outcome: FollowUpOutcome | null) => void }) {
  if (!outcomes.length) return null;
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.activeFilters}><Text style={styles.activeFiltersLabel}>Filtros:</Text>{outcomes.map((outcome) => <Pressable key={outcome ?? 'FIRST'} onPress={() => onRemove(outcome)} style={styles.activeFilter}><Text style={styles.activeFilterText}>{outcome ? outcomeLabels[outcome] : 'Primer seguimiento'}</Text><Ionicons name="close" size={19} color={colors.onBrandContainer} /></Pressable>)}</ScrollView>;
}

export function CrmSegments({ value, counts, onChange }: { value: CrmRegistrationFilterValue; counts: { all: number; pending: number; registered: number }; onChange: (value: CrmRegistrationFilterValue) => void }) {
  const options = [[CrmRegistrationFilter.ALL, 'Todas', counts.all], [CrmRegistrationFilter.PENDING, 'Pendientes CRM', counts.pending], [CrmRegistrationFilter.REGISTERED, 'Registradas', counts.registered]] as const;
  return <View style={styles.segments}>{options.map(([key, label, count]) => <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: key === value }} onPress={() => onChange(key)} style={[styles.segment, key === value && styles.segmentActive]}><Text style={styles.segmentText}>{label} <Text style={{ color: key === CrmRegistrationFilter.PENDING ? colors.warning : key === CrmRegistrationFilter.REGISTERED ? colors.accepted : colors.textSecondary }}>{count}</Text></Text></Pressable>)}</View>;
}

export function OpportunityCard({ item, now, onOpen, onMenu, onCall, onWhatsApp, onRegister, onConfirmCrm }: { item: OpportunityUiItem; now: number; onOpen: () => void; onMenu: () => void; onCall: () => void; onWhatsApp: () => void; onRegister: () => void; onConfirmCrm: () => void }) {
  const opportunity = item.opportunity;
  const converted = opportunity.status === OpportunityStatus.CONVERTED;
  const name = opportunity.customerName ?? opportunity.phoneNumber;
  const overdue = opportunity.nextFollowUpAt !== null && opportunity.nextFollowUpAt < now;
  return <View style={styles.card}><Pressable accessibilityRole="button" accessibilityLabel={`Abrir ${name}`} onPress={onOpen} style={({ pressed }) => [styles.cardBody, pressed && styles.pressed]}><OpportunityPhoto uri={item.photoUri} name={name} /><View style={styles.cardInfo}><Text numberOfLines={1} style={styles.cardName}>{name}</Text><Text numberOfLines={1} style={styles.cardMeta}>{opportunity.customerName ? opportunity.phoneNumber : 'Sin nombre'} · {formatCapturedAt(opportunity.capturedAt, now)}</Text><View style={styles.badges}><StatusBadge status={opportunity.status} />{!converted && <OutcomeBadge outcome={item.latestOutcome} />}</View>{converted ? <CrmIndicator registeredAt={opportunity.crmRegisteredAt} /> : opportunity.nextFollowUpAt !== null ? <View style={styles.scheduleRow}><Ionicons name={overdue ? 'alert-circle-outline' : 'time-outline'} size={17} color={overdue ? colors.overdue : colors.textPrimary} /><Text style={[styles.scheduleText, overdue && styles.overdueText]}>{overdue ? formatOverdue(opportunity.nextFollowUpAt, now) : `${item.latestOutcome === null ? 'Primer seguimiento · ' : ''}${formatSchedule(opportunity.nextFollowUpAt, now)}`}</Text></View> : null}</View></Pressable><Pressable accessibilityRole="button" accessibilityLabel={`Gestionar ${name}`} onPress={onMenu} style={styles.menuButton}><Ionicons name="ellipsis-vertical" size={23} color={colors.textSecondary} /></Pressable>{converted ? opportunity.crmRegisteredAt === null && <View style={styles.convertedAction}><CardAction icon="checkmark" label="Confirmar registro" onPress={onConfirmCrm} primary /></View> : <View style={styles.cardActions}><CardAction icon="call-outline" label="Llamar" onPress={onCall} disabled={!item.canCall} /><CardAction icon="chatbubble-outline" label="WhatsApp" onPress={onWhatsApp} disabled={!item.canWhatsApp} /><CardAction icon="clipboard-outline" label="Registrar" onPress={onRegister} primary /></View>}</View>;
}

function OpportunityPhoto({ uri, name }: { uri: string | null; name: string }) {
  return uri ? <Image source={{ uri }} style={styles.photo} accessibilityLabel={`Foto comparativa de ${name}`} /> : <View style={[styles.photo, styles.missingPhoto]}><Ionicons name="image-outline" size={20} color={colors.textTertiary} /><Text style={styles.missingPhotoText}>Sin foto</Text></View>;
}

function StatusBadge({ status }: { status: OpportunityStatus }) {
  const config = status === OpportunityStatus.NEW ? ['Nueva', 'sparkles-outline', colors.new, '#DDF3F8'] as const : status === OpportunityStatus.CONVERTED ? ['Convertida', 'checkmark-circle-outline', colors.accepted, '#E2F4E9'] as const : ['En seguimiento', 'pulse-outline', colors.brand, colors.brandContainer] as const;
  return <View style={[styles.badge, { backgroundColor: config[3] }]}><Ionicons name={config[1]} size={14} color={config[2]} /><Text style={[styles.badgeText, { color: config[2] }]}>{config[0]}</Text></View>;
}

function OutcomeBadge({ outcome }: { outcome: FollowUpOutcome | null }) {
  if (!outcome) return null;
  const warning = outcome === FollowUpOutcome.NO_ANSWER;
  const success = outcome === FollowUpOutcome.ACCEPTED;
  const color = warning ? colors.warning : success ? colors.accepted : outcome === FollowUpOutcome.CONSIDERING ? colors.considering : colors.neutral;
  const background = warning ? '#FFF0D6' : success ? colors.successContainer : outcome === FollowUpOutcome.CONSIDERING ? '#F0E8FC' : '#ECEEF1';
  return <View style={[styles.badge, { backgroundColor: background }]}><Text style={[styles.badgeText, { color }]}>{outcomeLabels[outcome]}</Text></View>;
}

function CrmIndicator({ registeredAt }: { registeredAt: number | null }) {
  return <View style={styles.crmIndicator}><Ionicons name={registeredAt ? 'checkmark' : 'alert-circle-outline'} size={18} color={registeredAt ? colors.accepted : colors.warning} /><Text style={[styles.crmText, { color: registeredAt ? colors.accepted : colors.warning }]}>{registeredAt ? `Registrada en CRM · ${formatShortDate(registeredAt)}` : 'Pendiente de registrar en CRM'}</Text></View>;
}

function CardAction({ icon, label, onPress, disabled = false, primary = false }: { icon: IconName; label: string; onPress: () => void; disabled?: boolean; primary?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.cardAction, primary && styles.cardActionPrimary, pressed && styles.pressed]}><Ionicons name={icon} size={20} color={disabled ? colors.disabled : primary ? colors.onBrandContainer : colors.textPrimary} /><Text style={[styles.cardActionText, primary && { color: colors.onBrandContainer }, disabled && styles.disabledText]}>{label}</Text></Pressable>;
}

export function FilterSheet({ visible, converted, order, outcomes, crm, resultCount, onClose, onApply, onReset }: { visible: boolean; converted: boolean; order: OpportunityOrderValue; outcomes: readonly (FollowUpOutcome | null)[]; crm: CrmRegistrationFilterValue; resultCount: number; onClose: () => void; onApply: (value: { order: OpportunityOrderValue; outcomes: readonly (FollowUpOutcome | null)[]; crm: CrmRegistrationFilterValue }) => void; onReset: () => void }) {
  return <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}><Pressable style={styles.backdrop} onPress={onClose}><Pressable style={styles.sheet} onPress={() => {}}><SheetHeader title="Filtros y orden" onClose={onClose} /><ScrollView contentContainerStyle={styles.sheetContent}><Text style={styles.sheetLabel}>ORDENAR POR</Text>{([OpportunityOrder.CAPTURED_DESC, OpportunityOrder.CAPTURED_ASC, ...(converted ? [] : [OpportunityOrder.NEXT_FOLLOW_UP]), OpportunityOrder.UPDATED_DESC] as OpportunityOrderValue[]).map((value) => <RadioRow key={value} selected={order === value} label={orderLabels[value] === 'Más recientes' ? 'Captación más reciente' : orderLabels[value] === 'Más antiguas' ? 'Captación más antigua' : orderLabels[value]} onPress={() => onApply({ order: value, outcomes, crm })} />)}{converted ? <><Text style={styles.sheetLabel}>REGISTRO EN CRM</Text><Text style={styles.sheetHelp}>Comprueba que cada venta está en el CRM oficial de la empresa.</Text>{([CrmRegistrationFilter.ALL, CrmRegistrationFilter.PENDING, CrmRegistrationFilter.REGISTERED] as const).map((value) => <RadioRow key={value} selected={crm === value} label={value === CrmRegistrationFilter.ALL ? 'Todas' : value === CrmRegistrationFilter.PENDING ? 'Pendiente de registrar en CRM' : 'Registrada en CRM'} onPress={() => onApply({ order, outcomes, crm: value })} />)}</> : <><Text style={styles.sheetLabel}>ÚLTIMO RESULTADO</Text><Text style={styles.sheetHelp}>Según el último seguimiento registrado. Puedes elegir varios.</Text><View style={styles.outcomeOptions}>{([null, FollowUpOutcome.NO_ANSWER, FollowUpOutcome.AWAITING_RESPONSE, FollowUpOutcome.CONSIDERING, FollowUpOutcome.RESCHEDULE_REQUESTED, FollowUpOutcome.ACCEPTED] as const).map((value) => { const selected = outcomes.includes(value); return <Pressable key={value ?? 'FIRST'} onPress={() => onApply({ order, crm, outcomes: selected ? outcomes.filter((entry) => entry !== value) : [...outcomes, value] })} style={[styles.outcomeOption, selected && styles.outcomeOptionActive]}><Ionicons name={selected ? 'checkmark' : 'ellipse-outline'} size={19} color={selected ? colors.brand : colors.textPrimary} /><Text style={styles.outcomeOptionText}>{value ? outcomeLabels[value] : 'Primer seguimiento'}</Text></Pressable>; })}</View></>}</ScrollView><View style={styles.sheetFooter}><Pressable onPress={onReset} style={styles.resetButton}><Ionicons name="refresh" size={22} color={colors.brand} /><Text style={styles.resetText}>Restablecer</Text></Pressable><Pressable onPress={onClose} style={styles.applyButton}><Text style={styles.applyText}>Mostrar {resultCount} oportunidades</Text></Pressable></View></Pressable></Pressable></Modal>;
}

export function OrderSheet({ visible, value, converted, onClose, onChange }: { visible: boolean; value: OpportunityOrderValue; converted: boolean; onClose: () => void; onChange: (value: OpportunityOrderValue) => void }) {
  const values = [OpportunityOrder.CAPTURED_DESC, OpportunityOrder.CAPTURED_ASC, ...(converted ? [] : [OpportunityOrder.NEXT_FOLLOW_UP]), OpportunityOrder.UPDATED_DESC] as OpportunityOrderValue[];
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}><Pressable style={styles.backdrop} onPress={onClose}><View style={styles.orderPanel}>{values.map((entry) => <RadioRow key={entry} label={orderLabels[entry]} selected={entry === value} onPress={() => { onChange(entry); onClose(); }} />)}</View></Pressable></Modal>;
}

export function ManagementSheet({ item, visible, now, onClose, onAction }: { item: OpportunityUiItem | null; visible: boolean; now: number; onClose: () => void; onAction: (action: 'detail' | 'edit' | 'reschedule' | 'register' | 'convert' | 'block' | 'discard') => void }) {
  if (!item) return null;
  const opportunity = item.opportunity;
  const name = opportunity.customerName ?? opportunity.phoneNumber;
  const converted = opportunity.status === OpportunityStatus.CONVERTED;
  return <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}><Pressable style={styles.backdrop} onPress={onClose}><Pressable style={styles.managementSheet} onPress={() => {}}><View style={styles.handle} /><View style={styles.managementIdentity}><OpportunityPhoto uri={item.photoUri} name={name} /><View><Text style={styles.managementName}>{name}</Text><Text style={styles.managementMeta}>{opportunity.phoneNumber} · {converted ? 'Convertida' : opportunity.status === OpportunityStatus.NEW ? 'Nueva' : 'En seguimiento'}</Text></View></View><ManagementRow icon="eye-outline" label="Ver detalle" onPress={() => onAction('detail')} /><ManagementRow icon="pencil-outline" label="Editar oportunidad" onPress={() => onAction('edit')} />{!converted && <><ManagementRow icon="calendar-outline" label="Reprogramar seguimiento" detail={opportunity.nextFollowUpAt ? `Ahora: ${formatSchedule(opportunity.nextFollowUpAt, now)}` : undefined} onPress={() => onAction('reschedule')} /><ManagementRow icon="clipboard-outline" label="Registrar seguimiento" onPress={() => onAction('register')} /><View style={styles.divider} /><ManagementRow icon="checkmark-circle-outline" label="Marcar como convertida" detail="Contrato completado; sale de la agenda" tone="success" onPress={() => onAction('convert')} /><View style={styles.divider} /><ManagementRow icon="ban-outline" label="Bloquear contacto" detail="Desactiva llamadas y WhatsApp" tone="danger" onPress={() => onAction('block')} /><ManagementRow icon="trash-outline" label="Descartar oportunidad" detail="Se mueve a la Papelera" tone="danger" onPress={() => onAction('discard')} /></>}</Pressable></Pressable></Modal>;
}

function ManagementRow({ icon, label, detail, tone, onPress }: { icon: IconName; label: string; detail?: string; tone?: 'success' | 'danger'; onPress: () => void }) {
  const color = tone === 'success' ? colors.accepted : tone === 'danger' ? colors.overdue : colors.textPrimary;
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.managementRow, pressed && styles.pressed]}><Ionicons name={icon} size={25} color={color} /><View style={styles.managementCopy}><Text style={[styles.managementLabel, { color }]}>{label}</Text>{detail && <Text style={styles.managementDetail}>{detail}</Text>}</View></Pressable>;
}

export function ConfirmationDialog({ visible, icon, title, body, detail, confirmLabel, danger = false, onCancel, onConfirm }: { visible: boolean; icon: IconName; title: string; body: string; detail?: string; confirmLabel: string; danger?: boolean; onCancel: () => void; onConfirm: () => void }) {
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}><View style={styles.dialogBackdrop}><View accessibilityRole="alert" style={styles.dialog}><View style={[styles.dialogIcon, danger && styles.dialogIconDanger]}><Ionicons name={icon} size={28} color={danger ? colors.overdue : colors.brand} /></View><Text style={styles.dialogTitle}>{title}</Text><Text style={styles.dialogBody}>{body}</Text>{detail && <Text style={styles.dialogBody}>{detail}</Text>}<View style={styles.dialogActions}><Pressable onPress={onCancel} style={styles.dialogCancel}><Text style={styles.dialogCancelText}>Cancelar</Text></Pressable><Pressable onPress={onConfirm} style={[styles.dialogConfirm, danger && styles.dialogConfirmDanger]}><Text style={styles.dialogConfirmText}>{confirmLabel}</Text></Pressable></View></View></View></Modal>;
}

export function OpportunitiesFab({ landscape, onPress }: { landscape: boolean; onPress: () => void }) {
  return landscape ? null : <AgendaFab compact={false} onPress={onPress} />;
}

function SheetHeader({ title, onClose }: { title: string; onClose: () => void }) { return <View style={styles.sheetHeader}><Text style={styles.sheetTitle}>{title}</Text><Pressable onPress={onClose} hitSlop={10}><Ionicons name="close" size={28} color={colors.textSecondary} /></Pressable></View>; }
function RadioRow({ selected, label, onPress }: { selected: boolean; label: string; onPress: () => void }) { return <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected }} onPress={onPress} style={styles.radioRow}><Ionicons name={selected ? 'radio-button-on' : 'radio-button-off'} size={25} color={selected ? colors.brand : '#8B939F'} /><Text style={styles.radioText}>{label}</Text></Pressable>; }

const styles = StyleSheet.create({
  pressed: { opacity: 0.72 }, header: { gap: 2 }, totalRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm }, totalText: { ...typography.bodyMedium, color: colors.textSecondary }, heading: { ...typography.display, color: colors.textPrimary },
  search: { height: 48, borderRadius: radii.md, borderWidth: 1, borderColor: '#D1D6DE', backgroundColor: colors.surface, paddingHorizontal: spacing.lg, flexDirection: 'row', alignItems: 'center', gap: spacing.md }, searchFocused: { borderWidth: 2, borderColor: colors.brand }, searchInput: { flex: 1, minWidth: 0, fontFamily: fonts.regular, fontSize: 16, color: colors.textPrimary, paddingVertical: 0 },
  chips: { gap: spacing.sm }, chip: { height: 42, borderRadius: radii.md, borderWidth: 1, borderColor: '#D1D6DE', backgroundColor: colors.surface, paddingHorizontal: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.sm }, chipActive: { backgroundColor: colors.brand, borderColor: colors.brand }, chipText: { ...typography.bodyStrong, color: colors.textPrimary }, chipTextActive: { color: colors.surface }, count: { minWidth: 25, height: 25, borderRadius: radii.full, backgroundColor: '#EEF0F4', paddingHorizontal: 7, alignItems: 'center', justifyContent: 'center' }, countActive: { backgroundColor: '#6170DD' }, countText: { fontFamily: fonts.bold, fontSize: 12, color: colors.textSecondary }, countTextActive: { color: colors.surface },
  toolbar: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.sm }, resultCount: { ...typography.bodyStrong, color: colors.textPrimary, flex: 1 }, toolbarAction: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: spacing.sm, borderRadius: radii.sm }, toolbarActionActive: { backgroundColor: colors.brandContainer }, toolbarText: { ...typography.label, color: colors.brand }, filterCount: { width: 23, height: 23, borderRadius: radii.full, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' }, filterCountText: { fontFamily: fonts.bold, fontSize: 12, color: colors.surface },
  activeFilters: { alignItems: 'center', gap: spacing.sm, paddingBottom: spacing.xs }, activeFiltersLabel: { ...typography.body, color: colors.textTertiary }, activeFilter: { minHeight: 36, borderRadius: radii.sm, backgroundColor: colors.brandContainer, paddingHorizontal: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.sm }, activeFilterText: { ...typography.label, color: colors.onBrandContainer },
  segments: { minHeight: 48, borderRadius: radii.md, backgroundColor: '#E4E6EB', padding: 3, flexDirection: 'row' }, segment: { flex: 1, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 }, segmentActive: { backgroundColor: colors.surface, ...elevation }, segmentText: { fontFamily: fonts.semibold, fontSize: 12, color: colors.textSecondary, textAlign: 'center' },
  card: { borderRadius: radii.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, overflow: 'hidden', ...elevation }, cardBody: { minHeight: 122, padding: spacing.md, paddingRight: 45, flexDirection: 'row', gap: spacing.md }, photo: { width: 48, height: 64, borderRadius: radii.sm, backgroundColor: '#D8D4C8' }, missingPhoto: { borderWidth: 1, borderStyle: 'dashed', borderColor: '#B9C0CA', backgroundColor: colors.subtle, alignItems: 'center', justifyContent: 'center' }, missingPhotoText: { fontFamily: fonts.medium, fontSize: 8, color: colors.textTertiary }, cardInfo: { flex: 1, minWidth: 0 }, cardName: { ...typography.bodyStrong, color: colors.textPrimary }, cardMeta: { ...typography.body, color: colors.textSecondary, marginTop: 1 }, badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: spacing.sm }, badge: { minHeight: 24, borderRadius: radii.full, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', gap: 4 }, badgeText: { fontFamily: fonts.semibold, fontSize: 12 }, scheduleRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: spacing.sm }, scheduleText: { ...typography.label, color: colors.textPrimary }, overdueText: { color: colors.overdue }, crmIndicator: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: spacing.sm }, crmText: { ...typography.label, flex: 1 }, menuButton: { position: 'absolute', top: 10, right: 7, width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  cardActions: { minHeight: 56, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.subtle, flexDirection: 'row' }, convertedAction: { minHeight: 56, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.subtle, padding: 4 }, cardAction: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }, cardActionPrimary: { backgroundColor: colors.brandContainer, borderRadius: radii.sm, margin: 4 }, cardActionText: { ...typography.label, color: colors.textPrimary }, disabledText: { color: colors.disabled, textDecorationLine: 'line-through' },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(25,29,36,0.44)' }, sheet: { maxHeight: '90%', borderTopLeftRadius: 26, borderTopRightRadius: 26, backgroundColor: colors.surface, overflow: 'hidden' }, sheetHeader: { minHeight: 76, paddingHorizontal: spacing.xl, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, sheetTitle: { fontFamily: fonts.bold, fontSize: 22, color: colors.textPrimary }, sheetContent: { paddingHorizontal: spacing.xl, paddingBottom: spacing.xl }, sheetLabel: { ...typography.label, color: colors.textSecondary, marginTop: spacing.lg, marginBottom: spacing.sm }, sheetHelp: { ...typography.body, color: colors.textTertiary, marginBottom: spacing.sm }, radioRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.md }, radioText: { ...typography.bodyStrong, color: colors.textPrimary }, outcomeOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }, outcomeOption: { minHeight: 42, borderWidth: 1, borderColor: '#D1D6DE', borderRadius: radii.md, paddingHorizontal: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.sm }, outcomeOptionActive: { backgroundColor: colors.brandContainer, borderColor: colors.brand }, outcomeOptionText: { ...typography.label, color: colors.textPrimary }, sheetFooter: { borderTopWidth: 1, borderTopColor: colors.border, padding: spacing.lg, flexDirection: 'row', gap: spacing.sm }, resetButton: { minHeight: 52, borderWidth: 1, borderColor: '#C8CFFC', borderRadius: radii.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg }, resetText: { ...typography.bodyStrong, color: colors.brand }, applyButton: { minHeight: 52, flex: 1, borderRadius: radii.md, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md }, applyText: { ...typography.bodyStrong, color: colors.surface },
  orderPanel: { position: 'absolute', left: 32, right: 32, bottom: 100, borderRadius: radii.lg, backgroundColor: colors.surface, padding: spacing.lg, ...elevation }, managementSheet: { borderTopLeftRadius: 26, borderTopRightRadius: 26, backgroundColor: colors.surface, padding: spacing.xl, paddingTop: spacing.sm }, handle: { width: 40, height: 5, borderRadius: radii.full, backgroundColor: '#C6CBD3', alignSelf: 'center', marginBottom: spacing.lg }, managementIdentity: { flexDirection: 'row', gap: spacing.md, alignItems: 'center', paddingBottom: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.border, marginBottom: spacing.sm }, managementName: { ...typography.title, color: colors.textPrimary }, managementMeta: { ...typography.body, color: colors.textSecondary }, managementRow: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: spacing.lg }, managementCopy: { flex: 1 }, managementLabel: { ...typography.bodyStrong }, managementDetail: { ...typography.body, color: colors.textTertiary }, divider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.xs },
  dialogBackdrop: { flex: 1, backgroundColor: 'rgba(25,29,36,0.5)', alignItems: 'center', justifyContent: 'center', padding: spacing.xl }, dialog: { width: '100%', maxWidth: 520, borderRadius: 24, backgroundColor: colors.surface, padding: spacing.xxl }, dialogIcon: { width: 48, height: 48, borderRadius: radii.full, backgroundColor: colors.brandContainer, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.xl }, dialogIconDanger: { backgroundColor: colors.overdueContainer }, dialogTitle: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 28, color: colors.textPrimary }, dialogBody: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 23, color: colors.textSecondary, marginTop: spacing.md }, dialogActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm, marginTop: spacing.xxl }, dialogCancel: { minHeight: 50, paddingHorizontal: spacing.lg, alignItems: 'center', justifyContent: 'center' }, dialogCancelText: { ...typography.bodyStrong, color: colors.brand }, dialogConfirm: { minHeight: 50, borderRadius: radii.md, backgroundColor: colors.brand, paddingHorizontal: spacing.xl, alignItems: 'center', justifyContent: 'center' }, dialogConfirmDanger: { backgroundColor: '#C1261D' }, dialogConfirmText: { ...typography.bodyStrong, color: colors.surface },
});
