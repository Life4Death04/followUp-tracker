import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import Ionicons from '@expo/vector-icons/Ionicons';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { ComponentRef, ReactNode, Ref } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  createOpportunitySchema,
  CreateOpportunityFormValues,
  CreateOpportunityValues,
} from '@/lib/validation';
import { colors, fonts, radii, spacing, typography } from '@/ui/theme';
import {
  contactAuthorizationValues,
  followUpAtDayOffset,
  followUpAtSelectedDate,
  isContactAuthorized,
} from './opportunity-form-state';

export interface OpportunityFormHandle {
  submit(): void;
}

export function OpportunityForm({
  ref,
  photoUri,
  initialValues,
  initialCapturedAt,
  initialNextFollowUpAt,
  onSubmit,
  onDirtyChange,
  onValidationCountChange,
  onDraftChange,
}: {
  ref: Ref<OpportunityFormHandle>;
  photoUri: string | null;
  initialValues: CreateOpportunityFormValues;
  initialCapturedAt: number;
  initialNextFollowUpAt: number;
  onSubmit: (values: CreateOpportunityValues) => void;
  onDirtyChange: (dirty: boolean) => void;
  onValidationCountChange: (count: number) => void;
  onDraftChange: (values: CreateOpportunityFormValues) => void;
}) {
  const nameInput = useRef<ComponentRef<typeof TextInput>>(null);
  const notesInput = useRef<ComponentRef<typeof TextInput>>(null);
  const [picker, setPicker] = useState<{ field: 'capturedAt' | 'nextFollowUpAt'; mode: 'date' | 'time' } | null>(null);
  const {
    control,
    setValue,
    handleSubmit,
    formState: { errors },
  } = useForm<CreateOpportunityFormValues, unknown, CreateOpportunityValues>({
    resolver: zodResolver(createOpportunitySchema),
    defaultValues: initialValues,
  });
  const values = useWatch({ control });

  useImperativeHandle(ref, () => ({ submit: () => void handleSubmit(onSubmit)() }), [handleSubmit, onSubmit]);

  useEffect(() => {
    setValue('comparisonImageTempUri', photoUri ?? '', {
      shouldDirty: !!photoUri,
      shouldValidate: !!photoUri,
    });
  }, [photoUri, setValue]);

  useEffect(() => {
    const dirty = Boolean(
      photoUri ||
      values.phoneNumber?.trim() ||
      values.customerName?.trim() ||
      values.initialNotes?.trim() ||
      values.isPhoneContactAllowed ||
      values.isWhatsAppContactAllowed ||
      values.capturedAt !== initialCapturedAt ||
      values.nextFollowUpAt !== initialNextFollowUpAt
    );
    onDirtyChange(dirty);
  }, [initialCapturedAt, initialNextFollowUpAt, onDirtyChange, photoUri, values]);

  useEffect(() => {
    onDraftChange(values as CreateOpportunityFormValues);
  }, [onDraftChange, values]);

  useEffect(() => {
    onValidationCountChange(Object.keys(errors).length);
  }, [errors, onValidationCountChange]);

  const capturedAt = values.capturedAt ?? initialCapturedAt;
  const nextFollowUpAt = values.nextFollowUpAt ?? initialNextFollowUpAt;
  const contactAuthorized = isContactAuthorized(
    values.isPhoneContactAllowed ?? false,
    values.isWhatsAppContactAllowed ?? false,
  );
  const pickerValue = new Date(picker?.field === 'capturedAt' ? capturedAt : nextFollowUpAt);
  const updatePicker = (event: DateTimePickerEvent, selected?: Date) => {
    if (Platform.OS === 'android') setPicker(null);
    if (!selected || !picker || event.type === 'dismissed') return;
    const current = new Date(picker.field === 'capturedAt' ? capturedAt : nextFollowUpAt);
    const selectedDate = new Date(selected.getFullYear(), selected.getMonth(), selected.getDate()).getTime();
    const timestamp = picker.mode === 'date'
      ? picker.field === 'nextFollowUpAt'
        ? followUpAtSelectedDate(selectedDate)
        : new Date(selected.getFullYear(), selected.getMonth(), selected.getDate(), current.getHours(), current.getMinutes()).getTime()
      : new Date(current.getFullYear(), current.getMonth(), current.getDate(), selected.getHours(), selected.getMinutes()).getTime();
    setValue(picker.field, timestamp, { shouldDirty: true, shouldValidate: true });
  };

  const quickDate = (days: number) => {
    setValue('nextFollowUpAt', followUpAtDayOffset(Date.now(), days), {
      shouldDirty: true,
      shouldValidate: true,
    });
  };

  const toggleContactAuthorization = () => {
    const next = contactAuthorizationValues(!contactAuthorized);
    setValue('isPhoneContactAllowed', next.isPhoneContactAllowed, { shouldDirty: true });
    setValue('isWhatsAppContactAllowed', next.isWhatsAppContactAllowed, { shouldDirty: true });
  };

  return (
    <View style={styles.form}>
      <View style={styles.sectionHeading}><Text style={styles.sectionTitle}>INFORMACIÓN DEL CLIENTE</Text><Text style={styles.requiredLegend}><Text style={styles.required}>*</Text> obligatorio</Text></View>
      <Controller control={control} name="phoneNumber" render={({ field: { value, onChange, onBlur } }) => (
        <Field label="Teléfono del cliente" required error={errors.phoneNumber?.message}>
          <View style={[styles.phoneField, errors.phoneNumber && styles.fieldError]}>
            <View style={styles.prefix}><Text style={styles.prefixText}>+34</Text></View>
            <TextInput
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              placeholder="600 000 000"
              placeholderTextColor="#7A7F87"
              keyboardType="phone-pad"
              returnKeyType="next"
              onSubmitEditing={() => nameInput.current?.focus()}
              blurOnSubmit={false}
              maxLength={18}
              disableFullscreenUI
              style={styles.phoneInput}
              accessibilityLabel="Teléfono del cliente"
            />
          </View>
        </Field>
      )} />
      <Controller control={control} name="customerName" render={({ field: { value, onChange, onBlur } }) => (
        <Field label="Nombre del cliente" optional error={errors.customerName?.message}>
          <TextInput ref={nameInput} value={value ?? ''} onChangeText={onChange} onBlur={onBlur} placeholder="Nombre y apellidos" placeholderTextColor="#7A7F87" returnKeyType="next" onSubmitEditing={() => notesInput.current?.focus()} blurOnSubmit={false} disableFullscreenUI style={[styles.input, errors.customerName && styles.fieldError]} accessibilityLabel="Nombre del cliente" />
        </Field>
      )} />
      <Controller control={control} name="initialNotes" render={({ field: { value, onChange, onBlur } }) => (
        <Field label="Observaciones" optional error={errors.initialNotes?.message}>
          <TextInput ref={notesInput} value={value ?? ''} onChangeText={onChange} onBlur={onBlur} placeholder="Información relevante sobre el cliente o la oferta..." placeholderTextColor="#7A7F87" multiline textAlignVertical="top" disableFullscreenUI style={[styles.input, styles.notes, errors.initialNotes && styles.fieldError]} accessibilityLabel="Observaciones" />
        </Field>
      )} />

      <Text style={[styles.sectionTitle, styles.followUpHeading]}>SEGUIMIENTO</Text>
      <Text style={styles.fieldLabel}>Fecha de captación <Text style={styles.required}>*</Text></Text>
      <View style={styles.dateRow}>
        <DateControl icon="calendar-outline" label="Fecha" value={formatDate(capturedAt)} onPress={() => setPicker({ field: 'capturedAt', mode: 'date' })} />
        <DateControl icon="time-outline" label="Hora" value={formatTime(capturedAt)} onPress={() => setPicker({ field: 'capturedAt', mode: 'time' })} />
      </View>

      <View style={styles.followUpLabelRow}><Text style={styles.fieldLabel}>Primer seguimiento <Text style={styles.required}>*</Text></Text><Text style={styles.nextSummary}>◷ {formatRelative(nextFollowUpAt)}</Text></View>
      <View style={styles.quickDates}>
        <QuickDate label="Hoy" selected={isDayOffset(nextFollowUpAt, 0)} onPress={() => quickDate(0)} />
        <QuickDate label="Mañana" selected={isDayOffset(nextFollowUpAt, 1)} onPress={() => quickDate(1)} />
        <QuickDate label="En 2 días" selected={isDayOffset(nextFollowUpAt, 2)} onPress={() => quickDate(2)} />
        <QuickDate label="En 7 días" selected={isDayOffset(nextFollowUpAt, 7)} onPress={() => quickDate(7)} />
        <QuickDate icon="calendar-outline" label="Elegir fecha" selected={false} onPress={() => setPicker({ field: 'nextFollowUpAt', mode: 'date' })} />
      </View>
      <View style={styles.dateRow}>
        <DateControl icon="calendar-outline" label="Fecha" value={formatDate(nextFollowUpAt)} onPress={() => setPicker({ field: 'nextFollowUpAt', mode: 'date' })} />
        <DateControl icon="time-outline" label="Hora" value={formatTime(nextFollowUpAt)} onPress={() => setPicker({ field: 'nextFollowUpAt', mode: 'time' })} />
      </View>
      {errors.nextFollowUpAt?.message && <Text style={styles.errorText}>ⓘ  {errors.nextFollowUpAt.message}</Text>}

      <Text style={[styles.sectionTitle, styles.channelsHeading]}>CANALES DE CONTACTO AUTORIZADOS</Text>
      <Text style={styles.helper}>Esta autorización se aplica a todos los medios indicados.</Text>
      <View style={styles.channelRow}>
        <ContactAuthorizationControl checked={contactAuthorized} onPress={toggleContactAuthorization} />
      </View>
      {!contactAuthorized && (
        <View style={styles.warning}><Ionicons name="information-circle-outline" size={22} color={colors.textSecondary} /><Text style={styles.warningText}>Contacto no autorizado. Las llamadas, SMS y WhatsApp están deshabilitados. El recordatorio de seguimiento no autoriza a contactar.</Text></View>
      )}

      {picker && <DateTimePicker value={pickerValue} mode={picker.mode} minimumDate={picker.field === 'nextFollowUpAt' && picker.mode === 'date' ? new Date() : undefined} onChange={updatePicker} />}
    </View>
  );
}

function Field({ label, required, optional, error, children }: { label: string; required?: boolean; optional?: boolean; error?: string; children: ReactNode }) {
  return <View style={styles.field}><Text style={styles.fieldLabel}>{label} {required && <Text style={styles.required}>*</Text>}{optional && <Text style={styles.optional}>(opcional)</Text>}</Text>{children}{error && <Text accessibilityLiveRegion="polite" style={styles.errorText}>ⓘ  {error}</Text>}</View>;
}

function DateControl({ icon, label, value, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.dateControl, pressed && styles.pressed]}><Ionicons name={icon} size={25} color={colors.textSecondary} /><View><Text style={styles.dateLabel}>{label}</Text><Text style={styles.dateValue}>{value}</Text></View></Pressable>;
}

function QuickDate({ icon, label, selected, onPress }: { icon?: keyof typeof Ionicons.glyphMap; label: string; selected: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} style={({ pressed }) => [styles.quickDate, selected && styles.quickDateSelected, pressed && styles.pressed]}>{selected && <Ionicons name="checkmark" size={20} color={colors.brand} />}{icon && <Ionicons name={icon} size={20} color={colors.textPrimary} />}<Text style={[styles.quickDateText, selected && { color: colors.brand }]}>{label}</Text></Pressable>;
}

function ContactAuthorizationControl({ checked, onPress }: { checked: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} accessibilityLabel="Autorizar contacto por WhatsApp, SMS y llamadas" onPress={onPress} style={({ pressed }) => [styles.channel, checked && styles.channelSelected, pressed && styles.pressed]}><View style={[styles.checkbox, checked && styles.checkboxSelected]}>{checked && <Ionicons name="checkmark" size={19} color="#FFFFFF" />}</View><Ionicons name={checked ? 'shield-checkmark-outline' : 'shield-outline'} size={25} color={checked ? colors.brand : colors.textSecondary} /><Text style={styles.channelText}>Autorizo contactar al teléfono indicado por WhatsApp, SMS y/o llamadas. {checked ? 'Autorización activa.' : 'Contacto deshabilitado.'}</Text></Pressable>;
}

function formatDate(timestamp: number) { return new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', month: 'short' }).format(timestamp); }
function formatTime(timestamp: number) { return new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit', hour12: false }).format(timestamp); }
function formatRelative(timestamp: number) { return `${formatDate(timestamp)}, ${formatTime(timestamp)}`; }
function isDayOffset(timestamp: number, days: number) { const target = new Date(); target.setDate(target.getDate() + days); const value = new Date(timestamp); return target.getFullYear() === value.getFullYear() && target.getMonth() === value.getMonth() && target.getDate() === value.getDate(); }

const styles = StyleSheet.create({
  form: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.md }, sectionHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, sectionTitle: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 21, letterSpacing: 0.4, color: colors.textSecondary }, requiredLegend: { ...typography.body, color: colors.textSecondary }, required: { color: colors.overdue }, field: { gap: spacing.sm }, fieldLabel: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22, color: colors.textPrimary }, optional: { fontFamily: fonts.regular, color: colors.textSecondary }, input: { minHeight: 52, borderWidth: 1, borderColor: '#CED3DC', borderRadius: radii.md, backgroundColor: colors.surface, paddingHorizontal: spacing.lg, fontFamily: fonts.regular, fontSize: 17, color: colors.textPrimary }, notes: { minHeight: 94, paddingTop: spacing.md }, phoneField: { minHeight: 52, borderWidth: 1, borderColor: '#CED3DC', borderRadius: radii.md, backgroundColor: colors.surface, flexDirection: 'row', overflow: 'hidden' }, prefix: { width: 70, borderRightWidth: 1, borderRightColor: colors.border, alignItems: 'center', justifyContent: 'center' }, prefixText: { fontFamily: fonts.semibold, fontSize: 18, color: colors.textPrimary }, phoneInput: { flex: 1, paddingHorizontal: spacing.lg, fontFamily: fonts.regular, fontSize: 18, color: colors.textPrimary }, fieldError: { borderColor: colors.overdue, borderWidth: 2 }, errorText: { ...typography.label, color: colors.overdue }, followUpHeading: { marginTop: spacing.lg }, dateRow: { flexDirection: 'row', gap: spacing.sm }, dateControl: { flex: 1, minHeight: 64, borderWidth: 1, borderColor: '#D5D9E1', borderRadius: radii.md, backgroundColor: colors.surface, paddingHorizontal: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.md }, dateLabel: { ...typography.body, color: colors.textSecondary }, dateValue: { ...typography.bodyStrong, color: colors.textPrimary, textTransform: 'capitalize' }, followUpLabelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm }, nextSummary: { ...typography.bodyStrong, color: colors.brand, textTransform: 'capitalize' }, quickDates: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }, quickDate: { minHeight: 44, borderWidth: 1, borderColor: '#CED3DC', borderRadius: radii.md, backgroundColor: colors.surface, paddingHorizontal: spacing.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs }, quickDateSelected: { borderColor: colors.brand, backgroundColor: colors.brandContainer }, quickDateText: { ...typography.bodyStrong, color: colors.textPrimary }, channelsHeading: { marginTop: spacing.lg }, helper: { ...typography.body, color: colors.textSecondary }, channelRow: { flexDirection: 'row', gap: spacing.sm }, channel: { flex: 1, minHeight: 64, borderWidth: 1, borderColor: '#CED3DC', borderRadius: radii.md, backgroundColor: colors.surface, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md }, channelSelected: { borderColor: colors.brand, backgroundColor: colors.brandContainer }, checkbox: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: '#9299A4', alignItems: 'center', justifyContent: 'center' }, checkboxSelected: { backgroundColor: colors.brand, borderColor: colors.brand }, channelText: { ...typography.bodyStrong, color: colors.textPrimary }, warning: { borderRadius: radii.md, backgroundColor: '#E8EBF0', padding: spacing.md, flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }, warningText: { ...typography.body, color: colors.textSecondary, flex: 1 }, pressed: { opacity: 0.7 },
});
