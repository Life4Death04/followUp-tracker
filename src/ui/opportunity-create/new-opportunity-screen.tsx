import Ionicons from '@expo/vector-icons/Ionicons';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Alert,
  AppState,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { PhotoSource } from '@/application/photo-acquisition';
import { photoAcquisitionBoundary } from '@/infrastructure/gallery/photo-gallery-export';
import { clearPendingPickerSource, readPendingPickerSource, rememberPendingPickerSource } from '@/infrastructure/gallery/pending-picker-source';
import { CreateOpportunityFormValues, CreateOpportunityValues } from '@/lib/validation';
import { consumePendingCaptureAsync } from '../../../modules/secure-capture';
import { parseSecureCaptureSignal } from '@/infrastructure/secure-capture/secure-capture-route';
import { colors, dimensions, elevation, fonts, radii, spacing, typography, useResponsiveLayout } from '@/ui/theme';
import { ComparisonImageViewer } from './comparison-image-viewer';
import { NewOpportunityProvider, useNewOpportunityServices } from './new-opportunity-provider';
import { OpportunityForm, OpportunityFormHandle } from './opportunity-form';
import { defaultFirstFollowUp } from './opportunity-form-state';
import { PhotoSourceSheet } from './photo-source-sheet';

const PICKER_OWNER = 'opportunity-create';
const GALLERY_EXPORT_WARNING = 'La foto se puede usar, pero no se pudo guardar una copia en la galería.';

export function NewOpportunityScreen() {
  return <NewOpportunityProvider><NewOpportunityContent /></NewOpportunityProvider>;
}

function NewOpportunityContent() {
  const { secureCapture } = useLocalSearchParams<{ secureCapture?: string | string[] }>();
  const secureCaptureSignal = parseSecureCaptureSignal(secureCapture);
  const services = useNewOpportunityServices();
  const { isLandscape } = useResponsiveLayout();
  const insets = useSafeAreaInsets();
  const formRef = useRef<OpportunityFormHandle>(null);
  const savingLock = useRef(false);
  const pendingRemoval = useRef<(() => void) | null>(null);
  const attemptedSecureCapture = useRef<string | null>(null);
  const [initialCapturedAt] = useState(() => Date.now());
  const [initialNextFollowUpAt] = useState(defaultFirstFollowUp);
  const [draft, setDraft] = useState<CreateOpportunityFormValues>({
    phoneNumber: '',
    customerName: '',
    initialNotes: '',
    comparisonImageTempUri: '',
    capturedAt: initialCapturedAt,
    nextFollowUpAt: initialNextFollowUpAt,
    isPhoneContactAllowed: false,
    isWhatsAppContactAllowed: false,
  });
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [sheetVisible, setSheetVisible] = useState(false);
  const [viewerHeight, setViewerHeight] = useState<number>(dimensions.opportunityViewerDefault);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [validationCount, setValidationCount] = useState(0);
  const [exitVisible, setExitVisible] = useState(false);

  const disablePrevention = usePreventRemove(dirty && !saving, ({ repeat }) => {
    pendingRemoval.current = repeat;
    setExitVisible(true);
  });

  useEffect(() => {
    if (!secureCaptureSignal || attemptedSecureCapture.current === secureCaptureSignal) return;
    attemptedSecureCapture.current = secureCaptureSignal;

    const consumeCapture = async () => {
      const uri = await consumePendingCaptureAsync(secureCaptureSignal);
      if (!uri) return;
      const result = await photoAcquisitionBoundary.handle({
        uri,
        source: 'camera',
        captureKey: secureCaptureSignal,
      });
      if (!result.accepted) return;
      setPhotoUri(uri);
      if (result.galleryExportWarning) Alert.alert('No se guardó en la galería', GALLERY_EXPORT_WARNING);
    };
    void consumeCapture();
  }, [secureCaptureSignal]);

  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setKeyboardVisible(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboardVisible(false));
    return () => { show.remove(); hide.remove(); };
  }, []);

  useEffect(() => {
    const recoverPending = async () => {
      const source = await readPendingPickerSource(PICKER_OWNER);
      if (!source) return;
      const result = await ImagePicker.getPendingResultAsync();
      if (!result) return;
      await clearPendingPickerSource(PICKER_OWNER);
      if (!('canceled' in result) || result.canceled || !result.assets[0]?.uri) return;
      const acquisition = await photoAcquisitionBoundary.handle({ uri: result.assets[0].uri, source });
      if (!acquisition.accepted) return;
      setPhotoUri(result.assets[0].uri);
      if (acquisition.galleryExportWarning) Alert.alert('No se guardó en la galería', GALLERY_EXPORT_WARNING);
    };
    void recoverPending();
    const subscription = AppState.addEventListener('change', (state) => { if (state === 'active') void recoverPending(); });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (validationCount > 0) void AccessibilityInfo.announceForAccessibility(`Revisa ${validationCount} ${validationCount === 1 ? 'campo' : 'campos'} para registrar la oportunidad.`);
  }, [validationCount]);

  const pickPhoto = async (source: PhotoSource) => {
    setSheetVisible(false);
    try {
      if (source === 'camera') {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          Alert.alert('Permiso de cámara necesario', 'Activa el permiso de cámara para poder tomar la foto de la comparativa.');
          return;
        }
      }
      await rememberPendingPickerSource(PICKER_OWNER, source);
      const result = source === 'camera'
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], allowsMultipleSelection: false, quality: 1 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: false, quality: 1 });
      await clearPendingPickerSource(PICKER_OWNER);
      if (!result.canceled && result.assets[0]?.uri) {
        const acquisition = await photoAcquisitionBoundary.handle({ uri: result.assets[0].uri, source });
        if (!acquisition.accepted) return;
        setPhotoUri(result.assets[0].uri);
        if (acquisition.galleryExportWarning) Alert.alert('No se guardó en la galería', GALLERY_EXPORT_WARNING);
      }
    } catch {
      await clearPendingPickerSource(PICKER_OWNER);
      Alert.alert('No se pudo abrir la foto', 'Inténtalo de nuevo o elige otra fuente.');
    }
  };

  const submit = async (values: CreateOpportunityValues) => {
    if (savingLock.current) return;
    savingLock.current = true;
    setSaving(true);
    setSaveError(false);
    try {
      const opportunity = await services.createOpportunity(values);
      setDirty(false);
      disablePrevention();
      router.replace({ pathname: '/opportunity/[id]', params: { id: opportunity.id, created: '1' } });
    } catch {
      setSaveError(true);
      void AccessibilityInfo.announceForAccessibility('No se pudo guardar la oportunidad. La foto y los datos siguen aquí. Inténtalo de nuevo.');
    } finally {
      savingLock.current = false;
      setSaving(false);
    }
  };

  const form = <OpportunityForm ref={formRef} photoUri={photoUri} initialValues={draft} initialCapturedAt={initialCapturedAt} initialNextFollowUpAt={initialNextFollowUpAt} onSubmit={(values) => void submit(values)} onDirtyChange={setDirty} onValidationCountChange={setValidationCount} onDraftChange={(values) => setDraft((current) => sameDraft(current, values) ? current : values)} />;
  const viewer = <ComparisonImageViewer uri={photoUri} height={viewerHeight} hasError={!photoUri && validationCount > 0} onChooseSource={(source) => source ? void pickPhoto(source) : setSheetVisible(true)} onHeightChange={setViewerHeight} />;

  const content = isLandscape ? (
    <View style={styles.landscapeScreen}>
      {!keyboardVisible && <ScreenHeader onBack={() => router.back()} />}
      <View style={styles.landscapeColumns}>
        <View style={styles.leftPane}>{viewer}</View>
        <KeyboardAvoidingView style={styles.rightPane} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {keyboardVisible && <CompactKeyboardHeader onHide={() => Keyboard.dismiss()} />}
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.formScroll, !keyboardVisible && { paddingBottom: 112 }]}>{form}</ScrollView>
          {!keyboardVisible && <SaveBar saving={saving} error={saveError} validationCount={validationCount} onSave={() => formRef.current?.submit()} compact />}
        </KeyboardAvoidingView>
      </View>
    </View>
  ) : (
    <KeyboardAvoidingView style={styles.portraitScreen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScreenHeader onBack={() => router.back()} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.portraitScroll, { paddingBottom: 128 + insets.bottom }]}>{viewer}{form}</ScrollView>
      <SaveBar saving={saving} error={saveError} validationCount={validationCount} onSave={() => formRef.current?.submit()} bottomInset={insets.bottom} />
    </KeyboardAvoidingView>
  );

  return <SafeAreaView edges={['top']} style={styles.safeArea}>{content}<PhotoSourceSheet visible={sheetVisible} isChange={!!photoUri} onCamera={() => void pickPhoto('camera')} onLibrary={() => void pickPhoto('library')} onClose={() => setSheetVisible(false)} /><ExitConfirmationModal visible={exitVisible} onKeepEditing={() => { pendingRemoval.current = null; setExitVisible(false); }} onExit={() => { const repeat = pendingRemoval.current; pendingRemoval.current = null; setDirty(false); setExitVisible(false); repeat?.(); }} /></SafeAreaView>;
}

function ScreenHeader({ onBack }: { onBack: () => void }) {
  return <View style={styles.header}><Pressable accessibilityRole="button" accessibilityLabel="Volver" onPress={onBack} style={styles.headerButton}><Ionicons name="arrow-back" size={29} color={colors.textPrimary} /></Pressable><Text style={styles.headerTitle}>Nueva oportunidad</Text></View>;
}

function CompactKeyboardHeader({ onHide }: { onHide: () => void }) {
  return <View style={styles.compactHeader}><Text style={styles.compactTitle}>Nueva oportunidad</Text><Pressable accessibilityRole="button" accessibilityLabel="Ocultar teclado" onPress={onHide} style={styles.hideKeyboard}><Ionicons name="keypad-outline" size={22} color={colors.brand} /><Text style={styles.hideKeyboardText}>Ocultar teclado</Text></Pressable></View>;
}

function SaveBar({ saving, error, validationCount, onSave, bottomInset = 0, compact = false }: { saving: boolean; error: boolean; validationCount: number; onSave: () => void; bottomInset?: number; compact?: boolean }) {
  return <View style={[styles.saveBar, compact && styles.compactSaveBar, { paddingBottom: Math.max(bottomInset, spacing.md) }]}>
    {error && <View style={styles.saveError}><Ionicons name="alert-circle-outline" size={23} color={colors.overdue} /><Text style={styles.saveErrorText}><Text style={styles.saveErrorStrong}>No se pudo guardar la oportunidad.</Text> La foto y los datos siguen aquí. Inténtalo de nuevo.</Text></View>}
    {validationCount > 0 && !error && <Text accessibilityLiveRegion="polite" style={styles.validationSummary}>ⓘ  Revisa {validationCount} {validationCount === 1 ? 'campo' : 'campos'} para registrar la oportunidad.</Text>}
    <Pressable accessibilityRole="button" accessibilityLabel={saving ? 'Registrando oportunidad' : 'Registrar oportunidad'} accessibilityState={{ busy: saving, disabled: saving }} disabled={saving} onPress={onSave} style={({ pressed }) => [styles.saveButton, saving && styles.saveButtonSaving, pressed && styles.pressed]}><Ionicons name={saving ? 'sync-outline' : 'checkmark'} size={saving ? 24 : 27} color="#FFFFFF" /><Text style={styles.saveText}>{saving ? 'Registrando…' : 'Registrar oportunidad'}</Text></Pressable>
  </View>;
}

function ExitConfirmationModal({ visible, onKeepEditing, onExit }: { visible: boolean; onKeepEditing: () => void; onExit: () => void }) {
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onKeepEditing}>
    <View style={styles.exitBackdrop}>
      <View style={styles.exitDialog} accessibilityViewIsModal>
        <View style={styles.exitIcon}><Ionicons name="trash-outline" size={30} color={colors.overdue} /></View>
        <Text style={styles.exitTitle}>¿Salir sin registrar?</Text>
        <Text style={styles.exitBody}>Se perderán la foto y los datos que has introducido en esta oportunidad.</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Salir sin guardar la oportunidad" onPress={onExit} style={({ pressed }) => [styles.exitButton, pressed && styles.pressed]}><Text style={styles.exitButtonText}>Salir sin guardar</Text></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Seguir editando la oportunidad" onPress={onKeepEditing} style={({ pressed }) => [styles.keepEditing, pressed && styles.pressed]}><Text style={styles.keepEditingText}>Seguir editando</Text></Pressable>
      </View>
    </View>
  </Modal>;
}

function sameDraft(a: CreateOpportunityFormValues, b: CreateOpportunityFormValues) {
  return a.phoneNumber === b.phoneNumber &&
    a.customerName === b.customerName &&
    a.initialNotes === b.initialNotes &&
    a.comparisonImageTempUri === b.comparisonImageTempUri &&
    a.capturedAt === b.capturedAt &&
    a.nextFollowUpAt === b.nextFollowUpAt &&
    a.isPhoneContactAllowed === b.isPhoneContactAllowed &&
    a.isWhatsAppContactAllowed === b.isWhatsAppContactAllowed;
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.canvas }, portraitScreen: { flex: 1 }, portraitScroll: { gap: spacing.sm }, header: { height: dimensions.opportunityHeader, backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border, paddingHorizontal: spacing.lg, flexDirection: 'row', alignItems: 'center', gap: spacing.md }, headerButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', marginLeft: -spacing.md }, headerTitle: { fontFamily: fonts.bold, fontSize: 24, lineHeight: 31, color: colors.textPrimary }, saveBar: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border, paddingHorizontal: spacing.lg, paddingTop: spacing.md, gap: spacing.sm, ...elevation }, saveButton: { minHeight: 52, borderRadius: radii.md, backgroundColor: colors.brand, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm }, saveButtonSaving: { opacity: 0.76 }, saveText: { fontFamily: fonts.semibold, fontSize: 18, color: '#FFFFFF' }, saveError: { borderWidth: 1, borderColor: '#F2B9B5', borderRadius: radii.md, backgroundColor: colors.overdueContainer, padding: spacing.md, flexDirection: 'row', gap: spacing.sm }, saveErrorText: { ...typography.body, color: '#7A201B', flex: 1 }, saveErrorStrong: { fontFamily: fonts.bold }, validationSummary: { ...typography.label, color: colors.overdue }, pressed: { opacity: 0.72 }, landscapeScreen: { flex: 1 }, landscapeColumns: { flex: 1, flexDirection: 'row' }, leftPane: { width: '46%', paddingVertical: spacing.md }, rightPane: { flex: 1, backgroundColor: colors.canvas, borderLeftWidth: 1, borderLeftColor: colors.border }, formScroll: { paddingTop: spacing.md }, compactHeader: { minHeight: 56, paddingHorizontal: spacing.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, compactTitle: { ...typography.title, color: colors.textSecondary }, hideKeyboard: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.sm }, hideKeyboardText: { ...typography.bodyStrong, color: colors.brand }, compactSaveBar: { left: 0 }, exitBackdrop: { flex: 1, backgroundColor: 'rgba(21,25,34,0.46)', alignItems: 'center', justifyContent: 'center', padding: spacing.xxxl }, exitDialog: { width: '100%', maxWidth: 420, borderRadius: 24, backgroundColor: colors.surface, padding: spacing.xxl, gap: spacing.lg, ...elevation }, exitIcon: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.overdueContainer, alignItems: 'center', justifyContent: 'center' }, exitTitle: { fontFamily: fonts.bold, fontSize: 24, lineHeight: 31, color: colors.textPrimary }, exitBody: { fontFamily: fonts.regular, fontSize: 17, lineHeight: 25, color: colors.textSecondary }, exitButton: { minHeight: 52, borderRadius: radii.md, backgroundColor: '#BD241C', alignItems: 'center', justifyContent: 'center' }, exitButtonText: { fontFamily: fonts.semibold, fontSize: 17, color: '#FFFFFF' }, keepEditing: { minHeight: 48, alignItems: 'center', justifyContent: 'center' }, keepEditingText: { ...typography.bodyStrong, color: colors.brand },
});
