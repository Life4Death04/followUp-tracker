import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, AppState, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { PhotoSource } from '@/application/photo-acquisition';
import { DomainError } from '@/domain/errors';
import { FollowUpOutcome } from '@/domain/follow-up';
import { photoAcquisitionBoundary } from '@/infrastructure/gallery/photo-gallery-export';
import { clearPendingPickerSource, readPendingPickerSource, rememberPendingPickerSource } from '@/infrastructure/gallery/pending-picker-source';
import { PhotoSourceSheet } from '@/ui/opportunity-create/photo-source-sheet';
import { colors, spacing, useResponsiveLayout } from '@/ui/theme';
import {
  ActionSheet,
  ContactActions,
  DetailHeader,
  FollowUpCta,
  FullscreenPhoto,
  Identity,
  NotesAndTimeline,
  PhotoStage,
  RescheduleModal,
  ScheduleCard,
  ScreenState,
  Snackbar,
  TrashBanner,
} from './components';
import { OpportunityDetailProvider, OpportunityDetailUiModel, useOpportunityDetailServices } from './opportunity-detail-provider';

const GALLERY_EXPORT_WARNING = 'La foto se puede usar, pero no se pudo guardar una copia en la galería.';

type LoadState =
  | { readonly status: 'loading' }
  | { readonly status: 'error' }
  | { readonly status: 'not-found' }
  | { readonly status: 'ready'; readonly model: OpportunityDetailUiModel };

export function OpportunityDetailScreen() {
  return <OpportunityDetailProvider><OpportunityDetailContent /></OpportunityDetailProvider>;
}

function OpportunityDetailContent() {
  const { id, created } = useLocalSearchParams<{ id: string; created?: string }>();
  const services = useOpportunityDetailServices();
  const { isLandscape } = useResponsiveLayout();
  const insets = useSafeAreaInsets();
  const creationConsumed = useRef(false);
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [menuVisible, setMenuVisible] = useState(false);
  const [photoSourceVisible, setPhotoSourceVisible] = useState(false);
  const [photoVisible, setPhotoVisible] = useState(false);
  const [rescheduleVisible, setRescheduleVisible] = useState(false);
  const [rescheduleValue, setRescheduleValue] = useState(defaultScheduleDate);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [snackbar, setSnackbar] = useState<{ message: string; action?: string } | null>(
    created === '1' ? { message: 'Oportunidad registrada correctamente.' } : null,
  );

  const showSnackbar = (message: string, action?: string) => {
    setSnackbar({ message, action });
  };

  const load = async (showLoading = false) => {
    if (!id) { setState({ status: 'not-found' }); return; }
    if (showLoading) setState({ status: 'loading' });
    try {
      setState({ status: 'ready', model: await services.load(id) });
    } catch (error) {
      setState({ status: error instanceof DomainError && error.code === 'NOT_FOUND' ? 'not-found' : 'error' });
    }
  };

  useEffect(() => {
    if (!id) return;
    let active = true;
    void services.load(id).then(
      (model) => { if (active) setState({ status: 'ready', model }); },
      (error: unknown) => {
        if (active) setState({ status: error instanceof DomainError && error.code === 'NOT_FOUND' ? 'not-found' : 'error' });
      },
    );
    return () => { active = false; };
  }, [id, services]);

  useEffect(() => {
    if (created !== '1' || creationConsumed.current) return;
    creationConsumed.current = true;
    router.setParams({ created: undefined });
  }, [created]);

  useEffect(() => {
    if (!snackbar) return;
    const timer = setTimeout(() => setSnackbar(null), 5000);
    return () => clearTimeout(timer);
  }, [snackbar]);

  useEffect(() => {
    if (!id) return;
    const owner = `opportunity-detail:${id}`;
    const recoverPending = async () => {
      const source = await readPendingPickerSource(owner);
      if (!source) return;
      const result = await ImagePicker.getPendingResultAsync();
      if (!result) return;
      await clearPendingPickerSource(owner);
      if (!('canceled' in result) || result.canceled || !result.assets[0]?.uri) return;
      const acquisition = await photoAcquisitionBoundary.handle({ uri: result.assets[0].uri, source });
      if (!acquisition.accepted) return;
      try {
        await services.replacePhoto(id, result.assets[0].uri);
        setState({ status: 'ready', model: await services.load(id) });
      } catch {
        Alert.alert('No se pudo cambiar la foto', 'La foto actual se mantiene. Inténtalo de nuevo.');
      }
      if (acquisition.galleryExportWarning) setSnackbar({ message: GALLERY_EXPORT_WARNING });
    };
    void recoverPending();
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') void recoverPending();
    });
    return () => subscription.remove();
  }, [id, services]);

  if (state.status !== 'ready') {
    return <SafeAreaView edges={isLandscape ? ['top', 'left', 'right', 'bottom'] : ['top']} style={styles.screen}><ScreenState type={state.status} onBack={() => router.back()} onRetry={() => void load(true)} /></SafeAreaView>;
  }

  const model = state.model;
  const copy = async () => {
    try { await services.copyNumber(id); setCopied(true); showSnackbar('Número copiado.'); }
    catch { showSnackbar('No se pudo copiar el número.'); }
  };
  const launch = async (action: 'call' | 'whatsapp') => {
    try {
      const result = action === 'call' ? await services.dial(id) : await services.openWhatsApp(id);
      if (!result.ok) {
        if (action === 'whatsapp') showSnackbar('No se pudo abrir WhatsApp. Comprueba que está instalado.', 'Copiar número');
        else showSnackbar('No se pudo abrir la aplicación de llamadas.');
      }
    } catch { showSnackbar('Esta acción de contacto no está permitida.'); }
  };
  const reloadAfter = async (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try { await work(); await load(); }
    catch { Alert.alert('No se pudo guardar el cambio', 'Vuelve a intentarlo.'); }
    finally { setBusy(false); }
  };
  const confirmCrm = () => Alert.alert('¿Confirmar registro en CRM?', 'Esta aplicación solo guarda tu confirmación local; no envía datos al CRM.', [{ text: 'Cancelar', style: 'cancel' }, { text: 'Sí, está registrada', onPress: () => void reloadAfter(() => services.confirmCrm(id)) }]);
  const block = () => Alert.alert('¿Bloquear contacto?', 'Se desactivarán las llamadas y WhatsApp para esta oportunidad.', [{ text: 'Cancelar', style: 'cancel' }, { text: 'Bloquear', style: 'destructive', onPress: () => void reloadAfter(() => services.block(id)) }]);
  const discard = () => Alert.alert('¿Descartar oportunidad?', 'Pasará a la Papelera y podrás restaurarla durante 7 días.', [{ text: 'Cancelar', style: 'cancel' }, { text: 'Descartar', style: 'destructive', onPress: () => void reloadAfter(() => services.discard(id)) }]);
  const openReschedule = () => {
    const candidate = model.opportunity.nextFollowUpAt ? new Date(model.opportunity.nextFollowUpAt) : defaultScheduleDate();
    setRescheduleValue(candidate.getTime() > Date.now() ? candidate : defaultScheduleDate());
    setMenuVisible(false);
    setRescheduleVisible(true);
  };
  const saveReschedule = async () => {
    if (rescheduleValue.getTime() <= Date.now()) {
      Alert.alert('Fecha no válida', 'El próximo seguimiento debe programarse en el futuro.');
      return;
    }
    await reloadAfter(() => services.reschedule(id, rescheduleValue.getTime()));
    setRescheduleVisible(false);
  };
  const pickPhoto = async (source: PhotoSource) => {
    setPhotoSourceVisible(false);
    const owner = `opportunity-detail:${id}`;
    try {
      if (source === 'camera') {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          Alert.alert('Permiso de cámara necesario', 'Activa el permiso de cámara para tomar una foto.');
          return;
        }
      }
      await rememberPendingPickerSource(owner, source);
      const result = source === 'camera'
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], allowsMultipleSelection: false, quality: 1 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: false, quality: 1 });
      await clearPendingPickerSource(owner);
      const temporaryUri = result.canceled ? null : result.assets[0]?.uri;
      if (temporaryUri) {
        const acquisition = await photoAcquisitionBoundary.handle({ uri: temporaryUri, source });
        if (!acquisition.accepted) return;
        await reloadAfter(() => services.replacePhoto(id, temporaryUri));
        if (acquisition.galleryExportWarning) showSnackbar(GALLERY_EXPORT_WARNING);
      }
    } catch {
      await clearPendingPickerSource(owner);
      Alert.alert('No se pudo cambiar la foto', 'La foto actual se mantiene. Inténtalo de nuevo.');
    }
  };
  const menuAction = (action: 'edit' | 'reschedule' | 'convert' | 'block' | 'discard') => {
    setMenuVisible(false);
    if (action === 'edit') router.push({ pathname: '/opportunity/[id]/edit', params: { id } });
    else if (action === 'reschedule') openReschedule();
    else if (action === 'convert') router.push({ pathname: '/opportunity/[id]/follow-up', params: { id, outcome: FollowUpOutcome.CONTRACTED, mode: 'convert' } });
    else if (action === 'block') block();
    else discard();
  };
  const followUp = () => router.push({ pathname: '/opportunity/[id]/follow-up', params: { id } });

  const detailContent = <DetailContent model={model} includePhoto={!isLandscape} onCopy={() => void copy()} copied={copied} onCall={() => void launch('call')} onWhatsApp={() => void launch('whatsapp')} onViewPhoto={() => setPhotoVisible(true)} onChangePhoto={() => setPhotoSourceVisible(true)} onReschedule={openReschedule} onConfirmCrm={confirmCrm} />;

  return <SafeAreaView edges={isLandscape ? ['top', 'left', 'right', 'bottom'] : ['top']} style={styles.screen}>
    <DetailHeader editable={model.isEditable} onBack={() => router.back()} onMenu={() => setMenuVisible(true)} />
    <TrashBanner model={model} busy={busy} onRestore={() => router.push('/trash')} />
    {isLandscape ? <View style={styles.landscape}>
      <View style={styles.photoPane}><PhotoStage compact model={model} onView={() => setPhotoVisible(true)} onChange={() => setPhotoSourceVisible(true)} /></View>
      <View style={styles.detailPane}><ScrollView contentContainerStyle={[styles.landscapeScroll, model.isOpen && { paddingBottom: 100 }]}>{detailContent}</ScrollView>{model.isOpen && <FollowUpCta safeBottom={false} onPress={followUp} />}</View>
    </View> : <View style={styles.portrait}><ScrollView contentContainerStyle={[styles.portraitScroll, model.isOpen && { paddingBottom: 104 + insets.bottom }]}>{detailContent}</ScrollView>{model.isOpen && <FollowUpCta onPress={followUp} />}</View>}
    <ActionSheet visible={menuVisible} model={model} onClose={() => setMenuVisible(false)} onAction={menuAction} />
    <PhotoSourceSheet visible={photoSourceVisible} isChange={!!model.photoUri} onCamera={() => void pickPhoto('camera')} onLibrary={() => void pickPhoto('library')} onClose={() => setPhotoSourceVisible(false)} />
    <FullscreenPhoto uri={model.photoUri} visible={photoVisible} onClose={() => setPhotoVisible(false)} />
    <RescheduleModal visible={rescheduleVisible} value={rescheduleValue} busy={busy} onChange={setRescheduleValue} onClose={() => setRescheduleVisible(false)} onSave={() => void saveReschedule()} />
    <Snackbar visible={snackbar !== null} message={snackbar?.message ?? ''} action={snackbar?.action} onAction={snackbar?.action ? () => void copy() : undefined} />
  </SafeAreaView>;
}

function DetailContent({ model, includePhoto, copied, onCopy, onCall, onWhatsApp, onViewPhoto, onChangePhoto, onReschedule, onConfirmCrm }: { model: OpportunityDetailUiModel; includePhoto: boolean; copied: boolean; onCopy: () => void; onCall: () => void; onWhatsApp: () => void; onViewPhoto: () => void; onChangePhoto: () => void; onReschedule: () => void; onConfirmCrm: () => void }) {
  return <><Identity model={model} copied={copied} onCopy={onCopy} />{model.isOpen && <ContactActions model={model} onCall={onCall} onWhatsApp={onWhatsApp} />}{includePhoto && <PhotoStage model={model} onView={onViewPhoto} onChange={onChangePhoto} />}<ScheduleCard model={model} onReschedule={onReschedule} onConfirmCrm={onConfirmCrm} /><NotesAndTimeline model={model} /></>;
}

function defaultScheduleDate(): Date {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  date.setHours(16, 0, 0, 0);
  return date;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas }, portrait: { flex: 1 }, portraitScroll: { flexGrow: 1 }, landscape: { flex: 1, flexDirection: 'row' }, photoPane: { width: '44%', justifyContent: 'center', backgroundColor: colors.canvas }, detailPane: { flex: 1, borderLeftWidth: 1, borderLeftColor: colors.border }, landscapeScroll: { flexGrow: 1, paddingBottom: spacing.xl },
});
