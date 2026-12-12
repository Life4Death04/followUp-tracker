import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Channel, Direction, FollowUpOutcome, isOpenKeepingOutcome } from '@/domain/follow-up';
import { colors, fonts, radii, spacing, typography } from '@/ui/theme';
import { ScheduleSelector } from './date-time-selector';
import { formatFollowUpDateTime, outcomeContent } from './formatters';
import { availableOutcomes, type FollowUpFormState, type FollowUpValidation, NOTES_LIMIT, reconcileOutcome, withLocalTime } from './follow-up-form-state';

type IconName = keyof typeof Ionicons.glyphMap;
const outcomeStyle: Record<FollowUpOutcome, { icon: IconName; color: string; background: string }> = {
  NO_ANSWER: { icon: 'call-outline', color: colors.warning, background: '#FFF0D6' },
  AWAITING_RESPONSE: { icon: 'time-outline', color: colors.neutral, background: '#ECEEF1' },
  CONSIDERING: { icon: 'hourglass-outline', color: colors.considering, background: '#F0E8FC' },
  RESCHEDULE_REQUESTED: { icon: 'sync-outline', color: colors.brand, background: colors.brandContainer },
  ACCEPTED: { icon: 'checkmark-circle-outline', color: colors.accepted, background: colors.successContainer },
  CONTRACTED: { icon: 'checkmark-circle-outline', color: colors.accepted, background: colors.successContainer },
  REJECTED: { icon: 'close-circle-outline', color: '#C3261E', background: colors.overdueContainer },
};

export function FollowUpForm({ state, originalSchedule, now, errors, submitted, disabled, section = 'all', onChange }: {
  state: FollowUpFormState;
  originalSchedule: number | null;
  now: number;
  errors: FollowUpValidation;
  submitted: boolean;
  disabled: boolean;
  section?: 'all' | 'primary' | 'secondary';
  onChange(next: FollowUpFormState): void;
}) {
  const [contactPicker, setContactPicker] = useState<'date' | 'time' | null>(null);
  const update = (patch: Partial<FollowUpFormState>) => onChange({ ...state, ...patch });
  const setChannel = (channel: Channel) => update({ channel, outcome: reconcileOutcome(state.outcome, channel, state.direction) });
  const setDirection = (direction: Direction) => update({ direction, outcome: reconcileOutcome(state.outcome, state.channel, direction) });
  const selectOutcome = (outcome: FollowUpOutcome) => update({
    outcome,
    nextFollowUpAt: isOpenKeepingOutcome(outcome) ? state.nextFollowUpAt : null,
    contractedConfirmed: outcome === FollowUpOutcome.CONTRACTED ? state.contractedConfirmed : false,
    markDoNotContact: outcome === FollowUpOutcome.REJECTED ? state.markDoNotContact : false,
  });
  const updateContactPicker = (event: DateTimePickerEvent, selected?: Date) => {
    if (Platform.OS === 'android') setContactPicker(null);
    if (!selected || !contactPicker || event.type === 'dismissed') return;
    const next = contactPicker === 'time'
      ? withLocalTime(state.contactedAt, selected.getTime())
      : (() => { const current = new Date(state.contactedAt); const date = new Date(selected); date.setHours(current.getHours(), current.getMinutes(), 0, 0); return date.getTime(); })();
    update({ contactedAt: next });
  };

  const primary = section !== 'secondary';
  const secondary = section !== 'primary';
  return <View style={[styles.form, disabled && styles.disabled]} pointerEvents={disabled ? 'none' : 'auto'}>
    {primary && <>
    <View style={styles.segmentRow}>
      <Segmented label="Canal de contacto" options={[{ value: Channel.PHONE, label: 'Llamada', icon: 'call-outline' }, { value: Channel.WHATSAPP, label: 'WhatsApp', icon: 'chatbubble-outline' }]} value={state.channel} disabled={disabled} onChange={(value) => setChannel(value as Channel)} />
      <Segmented label="Dirección del contacto" options={[{ value: Direction.OUTBOUND, label: 'Saliente', icon: 'arrow-up-outline' }, { value: Direction.INBOUND, label: 'Entrante', icon: 'arrow-down-outline' }]} value={state.direction} disabled={disabled} onChange={(value) => setDirection(value as Direction)} />
    </View>
    <View style={styles.outcomeSection}>
      <Text style={styles.fieldLabel}>Resultado del seguimiento <Text style={styles.required}>*</Text></Text>
      {submitted && errors.outcome && <Text accessibilityLiveRegion="polite" style={styles.error}>ⓘ  {errors.outcome}</Text>}
      <View style={styles.outcomeGrid}>
        {availableOutcomes(state.channel, state.direction).filter((outcome) => outcome !== FollowUpOutcome.CONTRACTED && outcome !== FollowUpOutcome.REJECTED).map((outcome) => <OutcomeCard key={outcome} outcome={outcome} selected={state.outcome === outcome} error={submitted && !!errors.outcome} disabled={disabled} onPress={() => selectOutcome(outcome)} />)}
      </View>
      <View style={styles.dividerRow}><Text style={styles.dividerText}>Cierran la oportunidad</Text><View style={styles.divider} /></View>
      <View style={styles.outcomeGrid}>{[FollowUpOutcome.CONTRACTED, FollowUpOutcome.REJECTED].map((outcome) => <OutcomeCard key={outcome} outcome={outcome} selected={state.outcome === outcome} error={submitted && !!errors.outcome} disabled={disabled} onPress={() => selectOutcome(outcome)} />)}</View>
    </View>
    </>}
    {secondary && <>
    <View style={styles.field}>
      <View style={styles.notesHeading}><Text style={styles.fieldLabel}>Observaciones <Text style={styles.optional}>(opcional)</Text></Text><Text style={styles.counter}>{state.notes.length}/{NOTES_LIMIT}</Text></View>
      <TextInput value={state.notes} onChangeText={(notes) => update({ notes })} editable={!disabled} maxLength={NOTES_LIMIT} multiline textAlignVertical="top" disableFullscreenUI placeholder="¿Qué sucedió durante el contacto?" placeholderTextColor="#7A7F87" accessibilityLabel="Observaciones del seguimiento" style={styles.notes} />
    </View>
    <View style={styles.contactControl}>
      <Ionicons name="time-outline" size={25} color={colors.textSecondary} /><View style={styles.contactText}><Text style={styles.contactLabel}>Fecha del contacto</Text><Text style={styles.contactValue}>{formatFollowUpDateTime(state.contactedAt)}</Text></View>
      <View style={styles.contactActions}><Pressable accessibilityRole="button" accessibilityLabel="Cambiar fecha del contacto" accessibilityState={{ disabled }} disabled={disabled} onPress={() => setContactPicker('date')} style={styles.changeButton}><Text style={styles.changeText}>Fecha</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Cambiar hora del contacto" accessibilityState={{ disabled }} disabled={disabled} onPress={() => setContactPicker('time')} style={styles.changeButton}><Text style={styles.changeText}>Hora</Text></Pressable></View>
    </View>
    {contactPicker && <DateTimePicker value={new Date(state.contactedAt)} mode={contactPicker} maximumDate={contactPicker === 'date' ? new Date() : undefined} onChange={updateContactPicker} />}
    {state.outcome === FollowUpOutcome.CONTRACTED && <Confirmation checked={state.contractedConfirmed} error={submitted ? errors.contractedConfirmed : undefined} disabled={disabled} tone="success" icon="checkmark-circle-outline" title="Confirmo la contratación" body="La oportunidad se marcará como convertida y dejará de aparecer en la Agenda." onPress={() => update({ contractedConfirmed: !state.contractedConfirmed })} />}
    {state.outcome === FollowUpOutcome.REJECTED && <Confirmation checked={state.markDoNotContact} disabled={disabled} tone="danger" icon="ban-outline" title="No volver a contactar" body="También se bloquearán futuros contactos con esta oportunidad." onPress={() => update({ markDoNotContact: !state.markDoNotContact })} />}
    {state.outcome && isOpenKeepingOutcome(state.outcome) && <ScheduleSelector value={state.nextFollowUpAt} original={originalSchedule} now={now} error={submitted ? errors.nextFollowUpAt : undefined} disabled={disabled} onChange={(nextFollowUpAt) => update({ nextFollowUpAt })} />}
    </>}
  </View>;
}

function Segmented({ label, options, value, disabled, onChange }: { label: string; options: readonly { value: string; label: string; icon: IconName }[]; value: string; disabled: boolean; onChange(value: string): void }) {
  return <View style={styles.segment}><Text style={styles.segmentLabel}>{label}</Text><View style={styles.segmentTrack}>{options.map((option) => { const selected = value === option.value; return <Pressable key={option.value} accessibilityRole="button" accessibilityLabel={`${label}: ${option.label}`} accessibilityState={{ selected, disabled }} disabled={disabled} onPress={() => onChange(option.value)} style={({ pressed }) => [styles.segmentButton, selected && styles.segmentSelected, pressed && styles.pressed]}><Ionicons name={option.icon} size={21} color={selected ? colors.textPrimary : colors.textSecondary} /><Text style={[styles.segmentText, selected && styles.segmentSelectedText]}>{option.label}</Text></Pressable>; })}</View></View>;
}

function OutcomeCard({ outcome, selected, error, disabled, onPress }: { outcome: FollowUpOutcome; selected: boolean; error: boolean; disabled: boolean; onPress(): void }) {
  const visual = outcomeStyle[outcome]; const content = outcomeContent[outcome];
  return <Pressable accessibilityRole="button" accessibilityLabel={`${content.label}${content.description ? `. ${content.description}` : ''}`} accessibilityState={{ selected, disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.outcome, error && styles.outcomeError, selected && { borderColor: visual.color, backgroundColor: visual.background, borderWidth: 2 }, pressed && styles.pressed]}>
    <View style={[styles.outcomeIcon, { backgroundColor: visual.background }]}><Ionicons name={visual.icon} size={22} color={visual.color} /></View><View style={styles.outcomeCopy}><Text style={styles.outcomeLabel}>{content.label}</Text>{content.description && <Text style={styles.outcomeDescription}>{content.description}</Text>}</View><View style={[styles.radio, selected && { backgroundColor: visual.color, borderColor: visual.color }]}>{selected && <Ionicons name="checkmark" size={18} color="#FFFFFF" />}</View>
  </Pressable>;
}

function Confirmation({ checked, error, disabled, tone, icon, title, body, onPress }: { checked: boolean; error?: string; disabled: boolean; tone: 'success' | 'danger'; icon: IconName; title: string; body: string; onPress(): void }) {
  const color = tone === 'success' ? colors.accepted : colors.overdue;
  return <View><Pressable accessibilityRole="checkbox" accessibilityLabel={title} accessibilityState={{ checked, disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.confirmation, { borderColor: checked ? color : colors.border, backgroundColor: tone === 'success' ? '#F0FAF4' : '#FFF4F3' }, pressed && styles.pressed]}><View style={[styles.checkbox, checked && { backgroundColor: color, borderColor: color }]}>{checked && <Ionicons name="checkmark" size={18} color="#FFFFFF" />}</View><Ionicons name={icon} size={25} color={color} /><View style={styles.confirmationCopy}><Text style={[styles.confirmationTitle, { color }]}>{title}</Text><Text style={styles.confirmationBody}>{body}</Text></View></Pressable>{error && <Text accessibilityLiveRegion="polite" style={styles.error}>ⓘ  {error}</Text>}</View>;
}

const styles = StyleSheet.create({
  form: { gap: spacing.xl }, disabled: { opacity: 0.58 }, segmentRow: { flexDirection: 'row', gap: spacing.md }, segment: { flex: 1, gap: spacing.sm }, segmentLabel: { ...typography.label, color: colors.textSecondary }, segmentTrack: { minHeight: 52, borderRadius: radii.md, backgroundColor: '#E4E7EC', flexDirection: 'row', padding: 3 }, segmentButton: { flex: 1, minHeight: 48, borderRadius: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 }, segmentSelected: { backgroundColor: colors.surface, shadowColor: '#151922', shadowOpacity: 0.1, shadowRadius: 3, shadowOffset: { width: 0, height: 2 }, elevation: 2 }, segmentText: { fontFamily: fonts.semibold, fontSize: 15, color: colors.textSecondary }, segmentSelectedText: { color: colors.textPrimary }, pressed: { opacity: 0.72 }, outcomeSection: { gap: spacing.sm }, fieldLabel: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22, color: colors.textPrimary }, required: { color: colors.overdue }, error: { ...typography.label, color: colors.overdue, marginTop: spacing.xs }, outcomeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }, outcome: { width: '48.7%', minHeight: 72, borderWidth: 1, borderColor: '#CED3DC', borderRadius: radii.md, backgroundColor: colors.surface, padding: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.sm }, outcomeError: { borderColor: '#EF938D' }, outcomeIcon: { width: 38, height: 38, borderRadius: 999, alignItems: 'center', justifyContent: 'center' }, outcomeCopy: { flex: 1, minWidth: 0 }, outcomeLabel: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 21, color: colors.textPrimary }, outcomeDescription: { ...typography.body, color: colors.textSecondary }, radio: { width: 27, height: 27, borderRadius: 999, borderWidth: 2, borderColor: '#8C94A0', alignItems: 'center', justifyContent: 'center' }, dividerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md }, dividerText: { ...typography.label, color: colors.textSecondary }, divider: { height: 1, flex: 1, backgroundColor: colors.border }, field: { gap: spacing.sm }, notesHeading: { flexDirection: 'row', justifyContent: 'space-between' }, optional: { fontFamily: fonts.regular, color: colors.textSecondary }, counter: { ...typography.body, color: colors.textTertiary }, notes: { minHeight: 112, borderWidth: 1, borderColor: '#CED3DC', borderRadius: radii.md, backgroundColor: colors.surface, padding: spacing.md, fontFamily: fonts.regular, fontSize: 17, lineHeight: 24, color: colors.textPrimary }, contactControl: { minHeight: 70, borderWidth: 1, borderColor: '#D5D9E1', borderRadius: radii.md, backgroundColor: colors.surface, paddingHorizontal: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.md }, contactText: { flex: 1 }, contactLabel: { ...typography.body, color: colors.textSecondary }, contactValue: { ...typography.bodyStrong, color: colors.textPrimary }, contactActions: { flexDirection: 'row' }, changeButton: { minWidth: 52, minHeight: 48, alignItems: 'center', justifyContent: 'center' }, changeText: { ...typography.label, color: colors.brand }, confirmation: { minHeight: 84, borderWidth: 1, borderRadius: radii.md, padding: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.sm }, checkbox: { width: 27, height: 27, borderRadius: 7, borderWidth: 2, borderColor: '#8C94A0', alignItems: 'center', justifyContent: 'center' }, confirmationCopy: { flex: 1 }, confirmationTitle: { ...typography.bodyStrong }, confirmationBody: { ...typography.body, color: colors.textSecondary },
});
