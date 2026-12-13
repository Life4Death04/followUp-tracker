import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Image, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { isDomainError } from '@/domain/errors';
import { isOpenStatus, OpportunityStatus } from '@/domain/opportunity';
import { colors, elevation, fonts, radii, spacing, typography, useResponsiveLayout } from '@/ui/theme';
import { formatFollowUpDateTime } from './formatters';
import { FollowUpForm } from './follow-up-form';
import { createInitialFollowUpState, ctaForOutcome, isFollowUpDirty, normalizedForSubmission, parseFollowUpRouteParams, postSaveKind, type FollowUpFormState, validateFollowUp, validationCount } from './follow-up-form-state';
import { FollowUpProvider, type FollowUpDetailModel, useFollowUpServices } from './follow-up-provider';

type LoadState = { status: 'loading' } | { status: 'error' } | { status: 'not-found' } | { status: 'ready'; detail: FollowUpDetailModel };

export function FollowUpScreen() { return <FollowUpProvider><FollowUpContent /></FollowUpProvider>; }

function FollowUpContent() {
  const raw = useLocalSearchParams<{ id?: string | string[]; outcome?: string | string[]; mode?: string | string[]; channel?: string | string[]; direction?: string | string[] }>();
  const id = Array.isArray(raw.id) ? raw.id[0] : raw.id;
  const routeOutcome = raw.outcome;
  const routeMode = raw.mode;
  const routeChannel = raw.channel;
  const routeDirection = raw.direction;
  const services = useFollowUpServices();
  const { isLandscape } = useResponsiveLayout();
  const insets = useSafeAreaInsets();
  const pendingRemoval = useRef<(() => void) | null>(null);
  const savingLock = useRef(false);
  const [loadState, setLoadState] = useState<LoadState>({ status: 'loading' });
  const [form, setForm] = useState<FollowUpFormState | null>(null);
  const [initial, setInitial] = useState<FollowUpFormState | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [submitted, setSubmitted] = useState(false);
  const [validationAt, setValidationAt] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [exitVisible, setExitVisible] = useState(false);
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  const dirty = !!form && !!initial && isFollowUpDirty(initial, form);
  const disablePrevention = usePreventRemove(dirty && !saving, ({ repeat }) => { pendingRemoval.current = repeat; setExitVisible(true); });

  useEffect(() => {
    let active = true;
    const run = async () => {
      await Promise.resolve();
      if (!id) { if (active) setLoadState({ status: 'not-found' }); return; }
      try {
        const detail = await services.loadOpportunity(id);
        if (!active) return;
        const opportunity = detail.opportunity;
        if (opportunity.deletedAt !== null || opportunity.doNotContactAt !== null || !isOpenStatus(opportunity.status)) { setLoadState({ status: 'not-found' }); return; }
        const loadedInitial = createInitialFollowUpState(parseFollowUpRouteParams({ outcome: routeOutcome, mode: routeMode, channel: routeChannel, direction: routeDirection }), Date.now(), opportunity.nextFollowUpAt);
        setInitial(loadedInitial);
        setForm(loadedInitial);
        setLoadState({ status: 'ready', detail });
      } catch (error) {
        if (active) setLoadState(isDomainError(error) && error.code === 'NOT_FOUND' ? { status: 'not-found' } : { status: 'error' });
      }
    };
    void run();
    return () => { active = false; };
  }, [id, routeChannel, routeDirection, routeMode, routeOutcome, reloadToken, services]);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setKeyboardVisible(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboardVisible(false));
    return () => { show.remove(); hide.remove(); };
  }, []);

  const close = () => router.back();
  if (loadState.status === 'loading') return <StateShell onClose={close}><ActivityIndicator size="large" color={colors.brand} /><Text style={styles.stateText}>Cargando seguimiento…</Text></StateShell>;
  if (loadState.status === 'error') return <StateShell onClose={close}><Ionicons name="cloud-offline-outline" size={42} color={colors.textSecondary} /><Text style={styles.stateTitle}>No se pudo cargar la oportunidad</Text><Text style={styles.stateText}>Comprueba la conexión e inténtalo de nuevo.</Text><StateButton label="Reintentar" onPress={() => { setLoadState({ status: 'loading' }); setReloadToken((value) => value + 1); }} /></StateShell>;
  if (loadState.status === 'not-found' || !form) return <StateShell onClose={close}><Ionicons name="search-outline" size={42} color={colors.textSecondary} /><Text style={styles.stateTitle}>Oportunidad no disponible</Text><Text style={styles.stateText}>No existe o ya no está abierta para registrar seguimientos.</Text><StateButton label="Volver a Agenda" onPress={() => router.replace('/')} /></StateShell>;

  const detail = loadState.detail;
  const validationNow = validationAt ?? initial?.contactedAt ?? form.contactedAt;
  const errors = validateFollowUp(form, validationNow);
  const count = validationCount(errors);
  const cta = ctaForOutcome(form.outcome);

  const submit = async () => {
    if (savingLock.current) return;
    setSubmitted(true);
    const currentNow = Date.now();
    setValidationAt(currentNow);
    const currentErrors = validateFollowUp(form, currentNow);
    if (validationCount(currentErrors) > 0 || !form.outcome) return;
    savingLock.current = true; setSaving(true); setSaveError(false);
    const values = normalizedForSubmission(form);
    try {
      const result = await services.registerFollowUp({ opportunityId: detail.opportunity.id, channel: values.channel, direction: values.direction, outcome: values.outcome!, notes: values.notes || null, contactedAt: values.contactedAt, nextFollowUpAt: values.nextFollowUpAt, markDoNotContact: values.markDoNotContact });
      setInitial(values);
      disablePrevention();
      router.replace({ pathname: '/', params: { feedback: postSaveKind(values.outcome!), feedbackOpportunityId: detail.opportunity.id, feedbackNextAt: result.opportunity.nextFollowUpAt?.toString() ?? '' } });
    } catch {
      setSaveError(true);
    } finally { savingLock.current = false; setSaving(false); }
  };

  const primary = <FollowUpForm section="primary" state={form} originalSchedule={detail.opportunity.nextFollowUpAt} now={validationNow} errors={errors} submitted={submitted} disabled={saving} onChange={(next) => { setSaveError(false); setForm(next); }} />;
  const secondary = <FollowUpForm section="secondary" state={form} originalSchedule={detail.opportunity.nextFollowUpAt} now={validationNow} errors={errors} submitted={submitted} disabled={saving} onChange={(next) => { setSaveError(false); setForm(next); }} />;
  const header = <OpportunityHeader detail={detail} onClose={close} compact={isLandscape} disabled={saving} />;
  const footer = <SaveFooter saving={saving} saveError={saveError} submitted={submitted} validationCount={count} label={cta.label} tone={cta.tone} bottomInset={insets.bottom} onSave={() => void submit()} />;

  return <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
    {isLandscape ? <View style={styles.landscape}>
      {!keyboardVisible && header}
      <View style={styles.columns}>
        <ScrollView style={styles.column} contentContainerStyle={[styles.columnContent, { paddingBottom: spacing.xl + insets.bottom }]} keyboardShouldPersistTaps="handled">{primary}</ScrollView>
        <KeyboardAvoidingView style={styles.rightColumn} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {keyboardVisible && <View style={styles.keyboardHeader}><Text style={styles.keyboardTitle}>Observaciones</Text><Pressable accessibilityRole="button" accessibilityLabel="Ocultar teclado" onPress={() => Keyboard.dismiss()} style={styles.hideKeyboard}><Ionicons name="keypad-outline" size={22} color={colors.brand} /><Text style={styles.hideKeyboardText}>Ocultar teclado</Text></Pressable></View>}
          <ScrollView style={styles.column} contentContainerStyle={[styles.columnContent, { paddingBottom: keyboardVisible ? spacing.xl : 104 + insets.bottom }]} keyboardShouldPersistTaps="handled">{secondary}</ScrollView>
          {!keyboardVisible && footer}
        </KeyboardAvoidingView>
      </View>
    </View> : <KeyboardAvoidingView style={styles.portrait} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {header}<ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.portraitContent, { paddingBottom: 130 + insets.bottom }]}><FollowUpForm state={form} originalSchedule={detail.opportunity.nextFollowUpAt} now={validationNow} errors={errors} submitted={submitted} disabled={saving} onChange={(next) => { setSaveError(false); setForm(next); }} /></ScrollView>{footer}
    </KeyboardAvoidingView>}
    <ExitModal visible={exitVisible} onKeep={() => { pendingRemoval.current = null; setExitVisible(false); }} onDiscard={() => { const repeat = pendingRemoval.current; pendingRemoval.current = null; setInitial(form); setExitVisible(false); repeat?.(); }} />
  </SafeAreaView>;
}

function OpportunityHeader({ detail, compact, disabled, onClose }: { detail: FollowUpDetailModel; compact: boolean; disabled: boolean; onClose(): void }) {
  const opportunity = detail.opportunity; const name = opportunity.customerName ?? opportunity.phoneNumber;
  return <View style={[styles.header, compact && styles.headerCompact]}><Pressable accessibilityRole="button" accessibilityLabel="Cerrar registro de seguimiento" accessibilityState={{ disabled }} disabled={disabled} onPress={onClose} style={styles.close}><Ionicons name="close" size={30} color={colors.textSecondary} /></Pressable><Text style={[styles.headerTitle, compact && styles.headerTitleCompact]}>Registrar seguimiento</Text><View style={styles.headerDivider} />{detail.photoUri ? <Image source={{ uri: detail.photoUri }} style={styles.photo} accessibilityLabel={`Foto comparativa de ${name}`} /> : <View style={[styles.photo, styles.photoMissing]}><Ionicons name="image-outline" size={20} color={colors.textTertiary} /></View>}<View style={styles.identity}><Text numberOfLines={1} style={styles.name}>{name}</Text><Text numberOfLines={compact ? 1 : 2} style={styles.metadata}>{opportunity.customerName ? opportunity.phoneNumber : 'Sin nombre'}{opportunity.nextFollowUpAt ? ` · Previsto: ${formatFollowUpDateTime(opportunity.nextFollowUpAt)}` : ''}</Text></View><View style={styles.status}><Ionicons name="pulse-outline" size={18} color={colors.brand} /><Text style={styles.statusText}>{opportunity.status === OpportunityStatus.NEW ? 'Nueva' : 'En seguimiento'}</Text></View></View>;
}

function SaveFooter({ saving, saveError, submitted, validationCount: count, label, tone, bottomInset, onSave }: { saving: boolean; saveError: boolean; submitted: boolean; validationCount: number; label: string; tone: 'brand' | 'success' | 'danger'; bottomInset: number; onSave(): void }) {
  const background = tone === 'success' ? colors.accepted : tone === 'danger' ? '#C3261E' : colors.brand;
  return <View style={[styles.footer, { paddingBottom: Math.max(bottomInset, spacing.md) }]}>
    {saveError && <View style={styles.saveError} accessibilityLiveRegion="assertive"><Ionicons name="alert-circle-outline" size={23} color={colors.overdue} /><Text style={styles.saveErrorText}><Text style={styles.saveErrorStrong}>No se pudo guardar el seguimiento. Inténtalo de nuevo.</Text> Tus datos siguen aquí y la oportunidad no ha cambiado.</Text></View>}
    {submitted && count > 0 && !saveError && <Text accessibilityLiveRegion="polite" style={styles.validationSummary}>ⓘ  Revisa {count} {count === 1 ? 'campo' : 'campos'} para guardar.</Text>}
    <Pressable accessibilityRole="button" accessibilityLabel={saving ? 'Guardando seguimiento' : label} accessibilityState={{ busy: saving, disabled: saving }} disabled={saving} onPress={onSave} style={({ pressed }) => [styles.saveButton, { backgroundColor: background }, saving && styles.saving, pressed && styles.pressed]}>{saving ? <ActivityIndicator color="#FFFFFF" /> : <Ionicons name={tone === 'danger' ? 'trash-outline' : 'checkmark-circle-outline'} size={25} color="#FFFFFF" />}<Text style={styles.saveText}>{saving ? 'Guardando…' : label}</Text></Pressable>
  </View>;
}

function ExitModal({ visible, onKeep, onDiscard }: { visible: boolean; onKeep(): void; onDiscard(): void }) { return <Modal visible={visible} transparent animationType="fade" onRequestClose={onKeep}><View style={styles.exitBackdrop}><View style={styles.exitDialog} accessibilityViewIsModal><View style={styles.exitIcon}><Ionicons name="trash-outline" size={30} color={colors.overdue} /></View><Text style={styles.exitTitle}>¿Salir sin guardar?</Text><Text style={styles.exitBody}>El seguimiento todavía no se ha registrado. Los cambios se perderán.</Text><Pressable accessibilityRole="button" accessibilityLabel="Descartar cambios" onPress={onDiscard} style={({ pressed }) => [styles.discardButton, pressed && styles.pressed]}><Text style={styles.discardText}>Descartar cambios</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Continuar editando" onPress={onKeep} style={({ pressed }) => [styles.keepButton, pressed && styles.pressed]}><Text style={styles.keepText}>Continuar editando</Text></Pressable></View></View></Modal>; }
function StateShell({ children, onClose }: { children: ReactNode; onClose(): void }) { return <SafeAreaView style={styles.stateShell}><Pressable accessibilityRole="button" accessibilityLabel="Cerrar" onPress={onClose} style={styles.stateClose}><Ionicons name="close" size={30} color={colors.textSecondary} /></Pressable><View style={styles.stateContent}>{children}</View></SafeAreaView>; }
function StateButton({ label, onPress }: { label: string; onPress(): void }) { return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.stateButton}><Text style={styles.stateButtonText}>{label}</Text></Pressable>; }

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.canvas }, portrait: { flex: 1 }, portraitContent: { padding: spacing.lg }, header: { minHeight: 150, backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border, padding: spacing.lg, paddingTop: spacing.sm, flexDirection: 'row', alignItems: 'flex-end', gap: spacing.md, flexWrap: 'wrap' }, headerCompact: { minHeight: 64, paddingVertical: spacing.xs, alignItems: 'center', flexWrap: 'nowrap' }, close: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }, headerTitle: { width: '82%', fontFamily: fonts.bold, fontSize: 24, lineHeight: 31, color: colors.textPrimary }, headerTitleCompact: { width: 'auto', fontSize: 21 }, headerDivider: { width: 1, height: 48, backgroundColor: colors.border }, photo: { width: 52, height: 52, borderRadius: radii.sm, backgroundColor: '#D8D4C8' }, photoMissing: { alignItems: 'center', justifyContent: 'center' }, identity: { flex: 1, minWidth: 140 }, name: { ...typography.title, color: colors.textPrimary }, metadata: { ...typography.body, color: colors.textSecondary }, status: { minHeight: 36, borderRadius: 999, backgroundColor: colors.brandContainer, paddingHorizontal: spacing.md, flexDirection: 'row', alignItems: 'center', gap: 5 }, statusText: { ...typography.label, color: colors.brand }, footer: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: spacing.lg, paddingTop: spacing.md, gap: spacing.sm, ...elevation }, saveButton: { minHeight: 54, borderRadius: radii.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm }, saveText: { fontFamily: fonts.semibold, fontSize: 18, color: '#FFFFFF' }, saving: { opacity: 0.72 }, pressed: { opacity: 0.72 }, saveError: { borderWidth: 1, borderColor: '#F2B9B5', borderRadius: radii.md, backgroundColor: colors.overdueContainer, padding: spacing.md, flexDirection: 'row', gap: spacing.sm }, saveErrorText: { ...typography.body, color: '#7A201B', flex: 1 }, saveErrorStrong: { fontFamily: fonts.bold }, validationSummary: { ...typography.label, color: colors.overdue }, landscape: { flex: 1 }, columns: { flex: 1, flexDirection: 'row' }, column: { flex: 1 }, rightColumn: { flex: 1, borderLeftWidth: 1, borderLeftColor: colors.border }, columnContent: { padding: spacing.lg }, keyboardHeader: { minHeight: 56, backgroundColor: colors.surface, paddingHorizontal: spacing.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, keyboardTitle: { ...typography.title, color: colors.textSecondary }, hideKeyboard: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.sm }, hideKeyboardText: { ...typography.label, color: colors.brand }, exitBackdrop: { flex: 1, backgroundColor: 'rgba(21,25,34,0.42)', alignItems: 'center', justifyContent: 'center', padding: spacing.xxl }, exitDialog: { width: '100%', maxWidth: 420, borderRadius: 24, backgroundColor: colors.surface, padding: spacing.xxl, gap: spacing.lg, ...elevation }, exitIcon: { width: 48, height: 48, borderRadius: 999, backgroundColor: colors.overdueContainer, alignItems: 'center', justifyContent: 'center' }, exitTitle: { fontFamily: fonts.bold, fontSize: 24, color: colors.textPrimary }, exitBody: { fontFamily: fonts.regular, fontSize: 17, lineHeight: 25, color: colors.textSecondary }, discardButton: { minHeight: 52, backgroundColor: '#C3261E', borderRadius: radii.md, alignItems: 'center', justifyContent: 'center' }, discardText: { ...typography.bodyStrong, color: '#FFFFFF' }, keepButton: { minHeight: 48, alignItems: 'center', justifyContent: 'center' }, keepText: { ...typography.bodyStrong, color: colors.brand }, stateShell: { flex: 1, backgroundColor: colors.canvas }, stateClose: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', margin: spacing.sm }, stateContent: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xxl, gap: spacing.md }, stateTitle: { ...typography.title, color: colors.textPrimary, textAlign: 'center' }, stateText: { ...typography.body, color: colors.textSecondary, textAlign: 'center' }, stateButton: { minHeight: 48, borderRadius: radii.md, backgroundColor: colors.brand, paddingHorizontal: spacing.xl, alignItems: 'center', justifyContent: 'center' }, stateButtonText: { ...typography.label, color: '#FFFFFF' },
});
