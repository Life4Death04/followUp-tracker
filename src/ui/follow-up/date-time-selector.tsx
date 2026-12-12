import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, fonts, radii, spacing, typography } from '@/ui/theme';
import { formatFollowUpDate, formatFollowUpDateTime, formatFollowUpTime } from './formatters';
import { isFutureTimestamp, scheduleAtDayOffset, scheduleOnLocalDate, withLocalTime } from './follow-up-form-state';

const COMMON_HOURS = [10, 12, 17, 18, 19] as const;
const DAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

export function ScheduleSelector({ value, original, now, error, disabled, onChange }: {
  value: number | null;
  original: number | null;
  now: number;
  error?: string;
  disabled: boolean;
  onChange(value: number): void;
}) {
  const [calendarVisible, setCalendarVisible] = useState(false);
  const current = value ?? scheduleAtDayOffset(now, 1, original);
  const quick = (days: number) => onChange(scheduleAtDayOffset(now, days, original));
  return <View style={styles.section}>
    <View style={styles.headingRow}>
      <Text style={styles.heading}>Próximo seguimiento <Text style={styles.required}>*</Text></Text>
      <Text style={styles.summary}><Ionicons name="calendar-outline" size={18} /> {formatFollowUpDateTime(current)}</Text>
    </View>
    {error && <Text accessibilityLiveRegion="polite" style={styles.error}>ⓘ  {error}</Text>}
    <View style={styles.quickGrid}>
      {isFutureTimestamp(original, now) && <Quick label={`Mantener: ${formatFollowUpDateTime(original)}`} selected={current === original} disabled={disabled} onPress={() => onChange(original)} wide />}
      <Quick label="Hoy" selected={sameLocalDay(current, now)} disabled={disabled} onPress={() => quick(0)} />
      <Quick label="Mañana" selected={sameLocalDay(current, scheduleAtDayOffset(now, 1, original))} disabled={disabled} onPress={() => quick(1)} />
      <Quick label="En 3 días" selected={sameLocalDay(current, scheduleAtDayOffset(now, 3, original))} disabled={disabled} onPress={() => quick(3)} />
      <Quick label="En 7 días" selected={sameLocalDay(current, scheduleAtDayOffset(now, 7, original))} disabled={disabled} onPress={() => quick(7)} />
      <Quick label="Elegir fecha" icon="calendar-outline" selected={false} disabled={disabled} onPress={() => setCalendarVisible(true)} />
    </View>
    <View style={styles.dateFields}>
      <SummaryControl icon="calendar-outline" label="Fecha" value={formatFollowUpDate(current)} disabled={disabled} onPress={() => setCalendarVisible(true)} />
      <SummaryControl icon="time-outline" label="Hora" value={formatFollowUpTime(current)} disabled={disabled} onPress={() => setCalendarVisible(true)} />
    </View>
    <Text style={styles.helper}><Ionicons name="information-circle-outline" size={17} /> La oportunidad seguirá activa y se moverá en la Agenda a la nueva fecha.</Text>
    <CalendarModal visible={calendarVisible} value={current} now={now} onCancel={() => setCalendarVisible(false)} onApply={(next) => { onChange(next); setCalendarVisible(false); }} />
  </View>;
}

function Quick({ label, selected, disabled, icon, wide, onPress }: { label: string; selected: boolean; disabled: boolean; icon?: keyof typeof Ionicons.glyphMap; wide?: boolean; onPress(): void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected, disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.quick, wide && styles.quickWide, selected && styles.quickSelected, pressed && styles.pressed]}>
    {selected && <Ionicons name="checkmark" size={19} color={colors.brand} />}{icon && <Ionicons name={icon} size={19} color={colors.textPrimary} />}<Text style={[styles.quickText, selected && styles.quickTextSelected]}>{label}</Text>
  </Pressable>;
}

function SummaryControl({ icon, label, value, disabled, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string; disabled: boolean; onPress(): void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${value}. Cambiar`} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.control, pressed && styles.pressed]}><Ionicons name={icon} size={24} color={colors.textSecondary} /><View><Text style={styles.controlLabel}>{label}</Text><Text style={styles.controlValue}>{value}</Text></View></Pressable>;
}

function CalendarModal({ visible, value, now, onCancel, onApply }: { visible: boolean; value: number; now: number; onCancel(): void; onApply(value: number): void }) {
  const [draft, setDraft] = useState(value);
  const [visibleMonth, setVisibleMonth] = useState(() => startOfMonth(value));
  const [showTimePicker, setShowTimePicker] = useState(false);
  const cells = calendarCells(visibleMonth);
  const shiftMonth = (amount: number) => { const next = new Date(visibleMonth); next.setMonth(next.getMonth() + amount); setVisibleMonth(next.getTime()); };
  const updateTime = (event: DateTimePickerEvent, selected?: Date) => {
    if (Platform.OS === 'android') setShowTimePicker(false);
    if (event.type !== 'dismissed' && selected) setDraft(withLocalTime(draft, selected.getTime()));
  };
  return <Modal visible={visible} transparent animationType="slide" onShow={() => { setDraft(value); setVisibleMonth(startOfMonth(value)); }} onRequestClose={onCancel}>
    <View style={styles.backdrop}><SafeAreaView edges={['bottom']} style={styles.modal} accessibilityViewIsModal>
      <View style={styles.grabber} /><Text style={styles.modalTitle}>Próximo seguimiento</Text>
      <View style={styles.monthHeader}><IconButton icon="chevron-back" label="Mes anterior" onPress={() => shiftMonth(-1)} /><Text style={styles.monthTitle}>{new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' }).format(visibleMonth)}</Text><IconButton icon="chevron-forward" label="Mes siguiente" onPress={() => shiftMonth(1)} /></View>
      <View style={styles.week}>{DAYS.map((day) => <Text key={day} style={styles.weekDay}>{day}</Text>)}</View>
      <View style={styles.calendar}>{cells.map((timestamp, index) => timestamp === null ? <View key={`empty-${index}`} style={styles.day} /> : <CalendarDay key={timestamp} timestamp={timestamp} now={now} selected={sameLocalDay(timestamp, draft)} onPress={() => setDraft(scheduleOnLocalDate(timestamp, draft))} />)}</View>
      <View style={styles.divider} /><Text style={styles.timeHeading}>Hora</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.times}>{COMMON_HOURS.map((hour) => <Quick key={hour} label={`${String(hour).padStart(2, '0')}:00`} selected={new Date(draft).getHours() === hour && new Date(draft).getMinutes() === 0} disabled={false} onPress={() => { const next = new Date(draft); next.setHours(hour, 0, 0, 0); setDraft(next.getTime()); }} />)}</ScrollView>
      <Pressable accessibilityRole="button" accessibilityLabel="Elegir otra hora" onPress={() => setShowTimePicker(true)} style={styles.otherTime}><Ionicons name="time-outline" size={21} color={colors.brand} /><Text style={styles.otherTimeText}>Otra hora…</Text></Pressable>
      {showTimePicker && <DateTimePicker value={new Date(draft)} mode="time" onChange={updateTime} />}
      <Text style={styles.selected}>Seleccionado: <Text style={styles.selectedStrong}>{formatFollowUpDateTime(draft)}</Text></Text>
      <View style={styles.modalActions}><Pressable accessibilityRole="button" accessibilityLabel="Cancelar selección" onPress={onCancel} style={({ pressed }) => [styles.cancel, pressed && styles.pressed]}><Text style={styles.cancelText}>Cancelar</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Aplicar fecha y hora" onPress={() => onApply(draft)} style={({ pressed }) => [styles.apply, pressed && styles.pressed]}><Text style={styles.applyText}>Aplicar</Text></Pressable></View>
    </SafeAreaView></View>
  </Modal>;
}

function CalendarDay({ timestamp, now, selected, onPress }: { timestamp: number; now: number; selected: boolean; onPress(): void }) {
  const disabled = endOfLocalDay(timestamp) < now;
  const today = sameLocalDay(timestamp, now);
  return <Pressable accessibilityRole="button" accessibilityLabel={formatFollowUpDate(timestamp)} accessibilityState={{ disabled, selected }} disabled={disabled} onPress={onPress} style={[styles.day, today && styles.today, selected && styles.daySelected]}><Text style={[styles.dayText, disabled && styles.dayDisabled, selected && styles.daySelectedText]}>{new Date(timestamp).getDate()}</Text></Pressable>;
}

function IconButton({ icon, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress(): void }) { return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.iconButton}><Ionicons name={icon} size={28} color={colors.textPrimary} /></Pressable>; }
function startOfMonth(value: number) { const date = new Date(value); date.setDate(1); date.setHours(0, 0, 0, 0); return date.getTime(); }
function endOfLocalDay(value: number) { const date = new Date(value); date.setHours(23, 59, 59, 999); return date.getTime(); }
function sameLocalDay(left: number, right: number) { const a = new Date(left); const b = new Date(right); return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); }
function calendarCells(month: number): (number | null)[] { const first = new Date(month); const mondayOffset = (first.getDay() + 6) % 7; const count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate(); return [...Array.from({ length: mondayOffset }, () => null), ...Array.from({ length: count }, (_, index) => new Date(first.getFullYear(), first.getMonth(), index + 1).getTime())]; }

const styles = StyleSheet.create({
  section: { gap: spacing.md }, headingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' }, heading: { ...typography.bodyStrong, color: colors.textPrimary }, required: { color: colors.overdue }, summary: { ...typography.label, color: colors.onBrandContainer }, error: { ...typography.label, color: colors.overdue }, quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }, quick: { minHeight: 48, minWidth: 92, borderWidth: 1, borderColor: '#CED3DC', borderRadius: radii.md, backgroundColor: colors.surface, paddingHorizontal: spacing.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs }, quickWide: { flexGrow: 1 }, quickSelected: { borderWidth: 2, borderColor: colors.brand, backgroundColor: colors.brandContainer }, quickText: { ...typography.label, color: colors.textPrimary }, quickTextSelected: { color: colors.onBrandContainer }, dateFields: { flexDirection: 'row', gap: spacing.sm }, control: { flex: 1, minHeight: 64, borderWidth: 1, borderColor: '#D5D9E1', borderRadius: radii.md, backgroundColor: colors.surface, paddingHorizontal: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.md }, controlLabel: { ...typography.body, color: colors.textSecondary }, controlValue: { ...typography.bodyStrong, color: colors.textPrimary }, helper: { ...typography.body, color: colors.textSecondary }, pressed: { opacity: 0.72 }, backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(21,25,34,0.42)' }, modal: { maxHeight: '92%', backgroundColor: colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: spacing.lg, gap: spacing.md }, grabber: { width: 34, height: 4, borderRadius: 4, backgroundColor: '#C6CBD3', alignSelf: 'center' }, modalTitle: { fontFamily: fonts.bold, fontSize: 24, color: colors.textPrimary }, monthHeader: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, monthTitle: { ...typography.title, color: colors.textPrimary, textTransform: 'capitalize' }, iconButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }, week: { flexDirection: 'row' }, weekDay: { width: '14.285%', textAlign: 'center', ...typography.label, color: colors.textSecondary }, calendar: { flexDirection: 'row', flexWrap: 'wrap' }, day: { width: '14.285%', minHeight: 48, borderRadius: 999, alignItems: 'center', justifyContent: 'center' }, today: { borderWidth: 1, borderColor: colors.brand }, daySelected: { backgroundColor: colors.brand }, dayText: { fontFamily: fonts.regular, fontSize: 17, color: colors.textPrimary }, dayDisabled: { color: '#B8BEC8' }, daySelectedText: { color: '#FFFFFF', fontFamily: fonts.bold }, divider: { height: 1, backgroundColor: colors.border }, timeHeading: { ...typography.label, color: colors.textSecondary }, times: { gap: spacing.sm }, otherTime: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.sm }, otherTimeText: { ...typography.label, color: colors.brand }, selected: { ...typography.body, color: colors.textSecondary }, selectedStrong: { fontFamily: fonts.bold, color: colors.textPrimary }, modalActions: { flexDirection: 'row', gap: spacing.sm }, cancel: { minHeight: 52, flex: 1, borderWidth: 1, borderColor: '#BFC7FA', borderRadius: radii.md, alignItems: 'center', justifyContent: 'center' }, cancelText: { ...typography.bodyStrong, color: colors.brand }, apply: { minHeight: 52, flex: 2, borderRadius: radii.md, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' }, applyText: { ...typography.bodyStrong, color: '#FFFFFF' },
});
