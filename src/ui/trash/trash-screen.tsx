import Ionicons from '@expo/vector-icons/Ionicons';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { router, usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { OpportunityStatus } from '@/domain/opportunity';
import { colors, dimensions, elevation, fonts, radii, spacing, typography, useResponsiveLayout } from '@/ui/theme';
import { TrashUiItem, useTrashServices } from './trash-provider';

type ScreenState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; items: TrashUiItem[] };

type Confirmation = { kind: 'delete'; item: TrashUiItem } | { kind: 'empty' } | null;
type Snackbar = { message: string; restoredId?: string } | null;
type RetryAction =
  | { kind: 'delete'; item: TrashUiItem }
  | { kind: 'empty' }
  | { kind: 'restore'; item: TrashUiItem; nextFollowUpAt: number }
  | null;
const DAY_MS = 86_400_000;

export function TrashScreen() {
  const services = useTrashServices();
  const pathname = usePathname();
  const { isLandscape } = useResponsiveLayout();
  const [state, setState] = useState<ScreenState>({ status: 'loading' });
  const [restoreItem, setRestoreItem] = useState<TrashUiItem | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation>(null);
  const [busy, setBusy] = useState(false);
  const [retryAction, setRetryAction] = useState<RetryAction>(null);
  const [snackbar, setSnackbar] = useState<Snackbar>(null);

  const load = async (showLoading = false) => {
    if (showLoading) setState({ status: 'loading' });
    try {
      setState({ status: 'ready', items: await services.load() });
    } catch {
      setState({ status: 'error' });
    }
  };

  useEffect(() => {
    let active = true;
    if (pathname.endsWith('/trash')) {
      void services.load().then(
        (items) => { if (active) setState({ status: 'ready', items }); },
        () => { if (active) setState({ status: 'error' }); },
      );
    }
    return () => { active = false; };
  }, [pathname, services]);

  useEffect(() => {
    if (!snackbar) return;
    const timer = setTimeout(() => setSnackbar(null), 4500);
    return () => clearTimeout(timer);
  }, [snackbar]);

  const deleteOne = async (item: TrashUiItem) => {
    setBusy(true);
    const result = await services.deletePermanently(item.opportunity.id);
    setBusy(false);
    setConfirmation(null);
    await load();
    if (result.recordDeleted) {
      setRetryAction(null);
      setSnackbar({ message: 'Oportunidad eliminada definitivamente.' });
    } else {
      setRetryAction({ kind: 'delete', item });
    }
  };

  const empty = async () => {
    setBusy(true);
    const result = await services.empty();
    setBusy(false);
    setConfirmation(null);
    await load();
    setRetryAction(result.failedIds.length > 0 ? { kind: 'empty' } : null);
    if (result.failedIds.length === 0) setSnackbar({ message: 'Papelera vaciada correctamente.' });
  };

  const restore = async (item: TrashUiItem, nextFollowUpAt: number) => {
    setBusy(true);
    try {
      await services.restore(item.opportunity.id, nextFollowUpAt);
      setRestoreItem(null);
      setRetryAction(null);
      await load();
      setSnackbar({ message: 'Oportunidad restaurada correctamente.', restoredId: item.opportunity.id });
    } catch {
      setRetryAction({ kind: 'restore', item, nextFollowUpAt });
      await load();
    } finally {
      setBusy(false);
    }
  };

  if (state.status === 'loading') {
    return <SafeAreaView edges={['top']} style={styles.screen}><ScrollView contentContainerStyle={styles.content}><Header /><RetentionPanel compact={isLandscape} /><Skeleton /></ScrollView></SafeAreaView>;
  }
  if (state.status === 'error') {
    return <SafeAreaView edges={['top']} style={styles.screen}><View style={styles.content}><Header /><RetentionPanel compact={isLandscape} /><PersistentError onRetry={() => void load(true)} /></View></SafeAreaView>;
  }

  const items = state.items;
  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.content, isLandscape && styles.landscapeContent]}>
        <View style={isLandscape ? styles.landscapeHeaderRow : undefined}>
          <Header />
          {isLandscape && <Toolbar count={items.length} disabled={busy || services.isCleaning} onEmpty={() => setConfirmation({ kind: 'empty' })} />}
        </View>
        <RetentionPanel compact={isLandscape} />
        {!isLandscape && items.length > 0 && <Toolbar count={items.length} disabled={busy || services.isCleaning} onEmpty={() => setConfirmation({ kind: 'empty' })} />}
        {retryAction && <PersistentError onRetry={() => {
          const action = retryAction;
          setRetryAction(null);
          if (action.kind === 'empty') void empty();
          else if (action.kind === 'delete') void deleteOne(action.item);
          else void restore(action.item, action.nextFollowUpAt);
        }} />}
        {services.isCleaning && <CleaningPanel />}
        {items.length === 0 ? <EmptyState /> : (
          <View style={[styles.grid, isLandscape && styles.landscapeGrid]}>
            {items.map((item) => (
              <View key={item.opportunity.id} style={isLandscape ? styles.landscapeCell : undefined}>
                <TrashCard
                  item={item}
                  disabled={busy || services.isCleaning}
                  onRestore={() => setRestoreItem(item)}
                  onDelete={() => setConfirmation({ kind: 'delete', item })}
                />
              </View>
            ))}
          </View>
        )}
      </ScrollView>
      <RestoreDialog visibleItem={restoreItem} landscape={isLandscape} busy={busy} onClose={() => setRestoreItem(null)} onRestore={restore} />
      <ConfirmationDialog confirmation={confirmation} count={items.length} busy={busy} onClose={() => setConfirmation(null)} onDelete={deleteOne} onEmpty={empty} />
      {snackbar && <SnackbarView snackbar={snackbar} onClose={() => setSnackbar(null)} />}
    </SafeAreaView>
  );
}

function Header() {
  return <View style={styles.header}><Text style={styles.title}>Papelera</Text><View style={styles.subtitleRow}><Ionicons name="trash-outline" size={18} color={colors.textSecondary} /><Text style={styles.subtitle}>Gestiona las oportunidades descartadas.</Text></View></View>;
}

function RetentionPanel({ compact }: { compact: boolean }) {
  return <View style={[styles.retention, compact && styles.retentionCompact]}><Ionicons name="information-circle-outline" size={24} color={colors.brand} /><Text style={styles.retentionText}>{compact ? 'Se conservan 7 días y se eliminan en la siguiente limpieza de la aplicación.' : 'Las oportunidades descartadas permanecen en la papelera durante 7 días antes de eliminarse definitivamente en la siguiente limpieza de la aplicación.'}</Text></View>;
}

function Toolbar({ count, disabled, onEmpty }: { count: number; disabled: boolean; onEmpty: () => void }) {
  return <View style={styles.toolbar}><Text style={styles.toolbarTitle}>{count} {count === 1 ? 'oportunidad descartada' : 'oportunidades descartadas'}</Text><Pressable accessibilityRole="button" accessibilityLabel={`Vaciar papelera con ${count} oportunidades`} accessibilityState={{ disabled }} disabled={disabled} onPress={onEmpty} style={styles.toolbarButton}><Ionicons name="trash-outline" size={21} color={disabled ? colors.disabled : colors.overdue} /><Text style={[styles.toolbarAction, disabled && styles.disabledText]}>Vaciar papelera</Text></Pressable></View>;
}

function TrashCard({ item, disabled, onRestore, onDelete }: { item: TrashUiItem; disabled: boolean; onRestore: () => void; onDelete: () => void }) {
  const opportunity = item.opportunity;
  const urgent = item.remainingMs < DAY_MS;
  const warning = item.remainingMs <= 3 * DAY_MS;
  const blocked = opportunity.doNotContactAt !== null;
  const name = opportunity.customerName ?? opportunity.phoneNumber;
  return <View style={[styles.card, urgent && styles.cardUrgent]}>
    <View style={styles.cardBody}>
      <OpportunityPhoto uri={item.photoUri} name={name} />
      <View style={styles.cardDetails}>
        <View style={styles.cardTop}><View style={styles.identity}><Text style={styles.name} numberOfLines={1}>{name}</Text>{opportunity.customerName && <Text style={styles.phone}>{opportunity.phoneNumber}</Text>}</View><Expiration item={item} /></View>
        <View style={styles.reasonRow}><Ionicons name={item.discardReason === 'REJECTED' ? 'close-circle-outline' : 'archive-outline'} size={18} color={colors.textSecondary} /><Text style={styles.reason}>{item.discardReason === 'REJECTED' ? 'Oferta rechazada' : 'Descartada manualmente'}</Text></View>
        {blocked && <View style={styles.badge}><Ionicons name="ban-outline" size={14} color={colors.surface} /><Text style={styles.badgeText}>No contactar</Text></View>}
      </View>
    </View>
    <Text style={styles.metadata}>Descartada el {formatShortDate(opportunity.deletedAt!)} · Antes: {statusLabel(opportunity.statusBeforeDiscard)}</Text>
    <View style={styles.progressTrack}><View style={[styles.progress, { width: `${Math.max(2, Math.min(100, item.remainingMs / (7 * DAY_MS) * 100))}%` }, urgent ? styles.progressUrgent : warning ? styles.progressWarning : undefined]} /></View>
    {urgent && <View style={styles.urgentPanel}><Ionicons name="alert-circle-outline" size={18} color={colors.overdue} /><Text style={styles.urgentText}>Menos de 24 horas para su eliminación definitiva. Restáurala ahora si la necesitas.</Text></View>}
    {blocked && <View style={styles.blockedPanel}><Ionicons name="information-circle-outline" size={17} color={colors.textSecondary} /><Text style={styles.blockedText}>El cliente ha solicitado no recibir más contactos. No se puede restaurar mientras la restricción siga vigente.</Text></View>}
    <View style={styles.actions}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Restaurar oportunidad de ${name}`} accessibilityState={{ disabled: disabled || !item.canRestore }} disabled={disabled || !item.canRestore} onPress={onRestore} style={[styles.actionButton, styles.restoreButton, !item.canRestore && styles.disabledButton]}><Ionicons name={item.canRestore ? 'arrow-undo-outline' : 'lock-closed-outline'} size={23} color={item.canRestore ? colors.onBrandContainer : colors.disabled} /><Text style={[styles.restoreText, !item.canRestore && styles.disabledText]}>Restaurar</Text></Pressable>
      <View style={styles.actionDivider} />
      <Pressable accessibilityRole="button" accessibilityLabel={`Eliminar definitivamente la oportunidad de ${name}`} accessibilityState={{ disabled }} disabled={disabled} onPress={onDelete} style={styles.actionButton}><Ionicons name="trash-outline" size={22} color={colors.overdue} /><Text style={styles.deleteText}>Eliminar</Text></Pressable>
    </View>
  </View>;
}

function OpportunityPhoto({ uri, name }: { uri: string | null; name: string }) {
  if (uri) return <Image source={{ uri }} accessibilityLabel={`Fotografía de ${name}`} style={styles.photo} />;
  return <View style={styles.photoPlaceholder}><Ionicons name="image-outline" size={22} color={colors.textTertiary} /><Text style={styles.placeholderText}>Sin foto</Text></View>;
}

function Expiration({ item }: { item: TrashUiItem }) {
  const urgent = item.remainingMs < DAY_MS;
  const warning = item.remainingMs <= 3 * DAY_MS;
  const color = urgent ? colors.overdue : warning ? colors.warning : colors.textSecondary;
  const value = urgent ? `${Math.max(1, Math.ceil(item.remainingMs / 3_600_000))} h` : `${item.daysLeft} ${item.daysLeft === 1 ? 'día' : 'días'}`;
  return <View style={styles.expiration}><View style={styles.expirationLine}><Ionicons name="time-outline" size={19} color={color} /><Text style={[styles.expirationValue, { color }]}>{value}</Text></View><Text style={styles.remaining}>restante{item.daysLeft === 1 ? '' : 's'}</Text></View>;
}

function RestoreDialog(props: { visibleItem: TrashUiItem | null; landscape: boolean; busy: boolean; onClose: () => void; onRestore: (item: TrashUiItem, date: number) => Promise<void> }) {
  if (!props.visibleItem) return null;
  return <RestoreDialogContent key={props.visibleItem.opportunity.id} visibleItem={props.visibleItem} landscape={props.landscape} busy={props.busy} onClose={props.onClose} onRestore={props.onRestore} />;
}

function RestoreDialogContent({ visibleItem, landscape, busy, onClose, onRestore }: { visibleItem: TrashUiItem; landscape: boolean; busy: boolean; onClose: () => void; onRestore: (item: TrashUiItem, date: number) => Promise<void> }) {
  const insets = useSafeAreaInsets();
  const [openedAt] = useState(() => Date.now());
  const [selected, setSelected] = useState(() => defaultFollowUpDate(1, openedAt));
  const [picker, setPicker] = useState<'date' | 'time' | null>(null);
  const opportunity = visibleItem.opportunity;
  const chooseOffset = (days: number) => { const date = defaultFollowUpDate(days, openedAt); setSelected(date); };
  const pickerChanged = (_event: DateTimePickerEvent, value?: Date) => {
    if (Platform.OS === 'android') setPicker(null);
    if (!value) return;
    const next = new Date(selected);
    if (picker === 'date') next.setFullYear(value.getFullYear(), value.getMonth(), value.getDate());
    else next.setHours(value.getHours(), value.getMinutes(), 0, 0);
    setSelected(next.getTime());
  };
  return <Modal visible transparent animationType={landscape ? 'fade' : 'slide'} onRequestClose={onClose}>
    <View style={[styles.modalBackdrop, landscape ? styles.modalCentered : styles.modalBottom]}>
      <View accessibilityViewIsModal style={[styles.restoreDialog, landscape ? styles.restoreLandscape : { paddingBottom: Math.max(insets.bottom, spacing.xl) }]}>
        <ScrollView contentContainerStyle={[styles.restoreContent, landscape && styles.restoreContentLandscape]}>
          <View style={styles.restoreIntro}><Text style={styles.dialogTitle}>Restaurar oportunidad</Text><Text style={styles.dialogBody}>Esta oportunidad volverá a estar activa. Selecciona una nueva fecha para continuar con su seguimiento.</Text><View style={styles.restoreIdentity}><OpportunityPhoto uri={visibleItem.photoUri} name={opportunity.customerName ?? opportunity.phoneNumber} /><View style={styles.cardDetails}><Text style={styles.name}>{opportunity.customerName ?? opportunity.phoneNumber}</Text>{opportunity.customerName && <Text style={styles.phone}>{opportunity.phoneNumber}</Text>}<Text style={styles.statusReturn}>Volverá a {statusLabel(opportunity.statusBeforeDiscard)}</Text></View></View></View>
          <View style={styles.dateSection}><Text style={styles.sectionLabel}>PRÓXIMO SEGUIMIENTO</Text><View style={styles.quickDates}>{[0, 1, 3, 7].map((days) => { const active = sameLocalDay(selected, defaultFollowUpDate(days, openedAt)); const label = days === 0 ? 'Hoy' : days === 1 ? 'Mañana' : `En ${days} días`; return <Pressable key={days} accessibilityRole="button" accessibilityLabel={`Seleccionar próximo seguimiento: ${label}`} accessibilityState={{ selected: active, disabled: busy }} disabled={busy} onPress={() => chooseOffset(days)} style={[styles.quickButton, active && styles.quickActive]}><Text style={[styles.quickText, active && styles.quickActiveText]}>{label}</Text></Pressable>; })}<Pressable accessibilityRole="button" accessibilityLabel="Elegir otra fecha para el próximo seguimiento" accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => setPicker('date')} style={styles.quickButton}><Ionicons name="calendar-outline" size={19} color={colors.textPrimary} /><Text style={styles.quickText}>Elegir fecha</Text></Pressable></View>
            <View style={styles.dateFields}><Pressable accessibilityRole="button" accessibilityLabel={`Cambiar fecha del próximo seguimiento. Fecha seleccionada: ${formatLongDate(selected)}`} accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => setPicker('date')} style={styles.dateField}><Ionicons name="calendar-outline" size={25} color={colors.textSecondary} /><View><Text style={styles.fieldLabel}>Fecha</Text><Text style={styles.fieldValue}>{formatLongDate(selected)}</Text></View></Pressable><Pressable accessibilityRole="button" accessibilityLabel={`Cambiar hora del próximo seguimiento. Hora seleccionada: ${formatTime(selected)}`} accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => setPicker('time')} style={styles.dateField}><Ionicons name="time-outline" size={27} color={colors.textSecondary} /><View><Text style={styles.fieldLabel}>Hora</Text><Text style={styles.fieldValue}>{formatTime(selected)}</Text></View></Pressable></View>
            <Text style={styles.explanation}>Aparecerá en Agenda › Próximos. No se registra ningún contacto.</Text>
          </View>
        </ScrollView>
        {picker && <DateTimePicker value={new Date(selected)} mode={picker} minimumDate={picker === 'date' ? new Date(openedAt) : undefined} onChange={pickerChanged} />}
        <View style={styles.dialogActions}><Pressable accessibilityRole="button" accessibilityLabel="Cancelar restauración" accessibilityState={{ disabled: busy }} disabled={busy} onPress={onClose} style={styles.cancelButton}><Text style={styles.cancelText}>Cancelar</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Restaurar oportunidad con el próximo seguimiento seleccionado" accessibilityState={{ disabled: busy || selected <= openedAt, busy }} disabled={busy || selected <= openedAt} onPress={() => void onRestore(visibleItem, selected)} style={[styles.primaryButton, (busy || selected <= openedAt) && styles.disabledButton]}>{busy ? <ActivityIndicator color={colors.surface} /> : <><Ionicons name="arrow-undo-outline" size={23} color={colors.surface} /><Text style={styles.primaryText}>Restaurar oportunidad</Text></>}</Pressable></View>
      </View>
    </View>
  </Modal>;
}

function ConfirmationDialog({ confirmation, count, busy, onClose, onDelete, onEmpty }: { confirmation: Confirmation; count: number; busy: boolean; onClose: () => void; onDelete: (item: TrashUiItem) => Promise<void>; onEmpty: () => Promise<void> }) {
  if (!confirmation) return null;
  const empty = confirmation.kind === 'empty';
  const item = confirmation.kind === 'delete' ? confirmation.item : null;
  const identity = item ? `${item.opportunity.customerName ?? item.opportunity.phoneNumber}${item.opportunity.customerName ? `\n${item.opportunity.phoneNumber}` : ''}` : `${count} oportunidades descartadas`;
  return <Modal visible transparent animationType="fade" onRequestClose={onClose}><View style={[styles.modalBackdrop, styles.modalCentered]}><View accessibilityViewIsModal accessibilityRole="alert" style={styles.confirmDialog}><View style={styles.dangerIcon}><Ionicons name="trash-outline" size={27} color={colors.overdue} /></View><Text style={styles.confirmTitle}>{empty ? '¿Vaciar la papelera?' : '¿Eliminar definitivamente?'}</Text><Text style={styles.identityBox}>{identity}</Text><Text style={styles.dialogBody}>Se eliminarán permanentemente {empty ? `las ${count} oportunidades descartadas, incluyendo sus fotografías e historiales de seguimiento` : 'esta oportunidad, su fotografía y su historial de seguimientos'}. Esta acción no se puede deshacer.</Text><Pressable accessibilityRole="button" accessibilityLabel={empty ? `Vaciar papelera y eliminar definitivamente ${count} oportunidades` : `Eliminar definitivamente la oportunidad de ${item!.opportunity.customerName ?? item!.opportunity.phoneNumber}`} accessibilityState={{ disabled: busy, busy }} disabled={busy} onPress={() => void (empty ? onEmpty() : onDelete(item!))} style={styles.dangerButton}>{busy ? <ActivityIndicator color={colors.surface} /> : <Text style={styles.dangerButtonText}>{empty ? `Vaciar papelera (${count})` : 'Eliminar definitivamente'}</Text>}</Pressable><Pressable accessibilityRole="button" accessibilityLabel={empty ? 'Cancelar vaciado de la papelera' : 'Cancelar eliminación definitiva'} accessibilityState={{ disabled: busy }} disabled={busy} onPress={onClose} style={styles.cancelLink}><Text style={styles.cancelText}>Cancelar</Text></Pressable></View></View></Modal>;
}

function EmptyState() {
  return <View style={styles.empty}><View style={styles.emptyIcon}><Ionicons name="trash-outline" size={38} color={colors.textSecondary} /></View><Text style={styles.emptyTitle}>La papelera está vacía</Text><Text style={styles.emptyBody}>Las oportunidades que descartes aparecerán aquí temporalmente.</Text></View>;
}

function CleaningPanel() {
  return <View style={styles.cleaning}><ActivityIndicator color={colors.brand} /><View style={styles.cardDetails}><Text style={styles.cleaningTitle}>Limpieza en curso…</Text><Text style={styles.cleaningBody}>Eliminando oportunidades cuyo plazo de 7 días ya se cumplió.</Text></View></View>;
}

function PersistentError({ onRetry }: { onRetry: () => void }) {
  return <View accessibilityRole="alert" style={styles.errorPanel}><Ionicons name="alert-circle-outline" size={24} color={colors.overdue} /><View style={styles.cardDetails}><Text style={styles.errorTitle}>No se pudo completar la operación. Inténtalo de nuevo.</Text><Text style={styles.errorBody}>La lista muestra las oportunidades que siguen en la papelera.</Text><Pressable accessibilityRole="button" accessibilityLabel="Reintentar la operación de la papelera" onPress={onRetry} style={styles.retryButton}><Ionicons name="refresh-outline" size={21} color={colors.overdue} /><Text style={styles.retryText}>Reintentar</Text></Pressable></View></View>;
}

function Skeleton() {
  return <View style={styles.grid}>{[0, 1, 2].map((key) => <View key={key} style={styles.skeletonCard}><View style={styles.skeletonPhoto} /><View style={styles.skeletonLines}><View style={styles.skeletonWide} /><View style={styles.skeletonShort} /><View style={styles.skeletonWide} /></View></View>)}</View>;
}

function SnackbarView({ snackbar, onClose }: { snackbar: Snackbar & {}; onClose: () => void }) {
  return <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.snackbar}><Ionicons name="checkmark-circle-outline" size={24} color="#7FE0A7" /><Text style={styles.snackbarText}>{snackbar.message}</Text>{snackbar.restoredId && <Pressable accessibilityRole="button" accessibilityLabel="Ver la oportunidad restaurada" onPress={() => { onClose(); router.push(`/opportunity/${snackbar.restoredId}`); }} style={styles.snackbarAction}><Text style={styles.snackbarActionText}>Ver</Text></Pressable>}</View>;
}

function defaultFollowUpDate(dayOffset = 1, from = Date.now()): number { const date = new Date(from); date.setDate(date.getDate() + dayOffset); date.setHours(16, 0, 0, 0); if (dayOffset === 0 && date.getTime() <= from) { date.setTime(from); date.setHours(date.getHours() + 1, 0, 0, 0); } return date.getTime(); }
function sameLocalDay(a: number, b: number): boolean { const left = new Date(a); const right = new Date(b); return left.getFullYear() === right.getFullYear() && left.getMonth() === right.getMonth() && left.getDate() === right.getDate(); }
function formatShortDate(value: number): string { return new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' }).format(value).replace('.', ''); }
function formatLongDate(value: number): string { const text = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'short' }).format(value).replace('.', ''); return text.charAt(0).toUpperCase() + text.slice(1); }
function formatTime(value: number): string { return new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit', hour12: false }).format(value); }
function statusLabel(status: OpportunityStatus | null): string { if (status === OpportunityStatus.IN_PROGRESS) return 'En seguimiento'; if (status === OpportunityStatus.CONVERTED) return 'Convertida'; return 'Nueva'; }

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { padding: spacing.lg, paddingBottom: 96, gap: spacing.xl },
  landscapeContent: { paddingHorizontal: spacing.xl, paddingVertical: spacing.md, gap: spacing.md },
  landscapeHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.xl },
  header: { gap: spacing.xs }, title: { ...typography.display, fontSize: 30, color: colors.textPrimary },
  subtitleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm }, subtitle: { ...typography.body, fontSize: 15, color: colors.textSecondary, flexShrink: 1 },
  retention: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, borderWidth: 1, borderColor: colors.border, borderRadius: radii.md, backgroundColor: colors.surface, padding: spacing.lg },
  retentionCompact: { paddingVertical: spacing.md }, retentionText: { ...typography.body, color: colors.textSecondary, flex: 1 },
  toolbar: { minHeight: dimensions.minimumTouchTarget, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.md }, toolbarTitle: { ...typography.bodyStrong, color: colors.textPrimary }, toolbarButton: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.sm }, toolbarAction: { ...typography.bodyStrong, color: colors.overdue },
  grid: { gap: spacing.md }, landscapeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }, landscapeCell: { width: '49%' },
  card: { backgroundColor: colors.surface, borderRadius: radii.md, borderWidth: 1, borderColor: colors.border, overflow: 'hidden', ...elevation }, cardUrgent: { borderColor: '#F3B9B5' }, cardBody: { flexDirection: 'row', gap: spacing.md, padding: spacing.md, paddingBottom: spacing.sm },
  photo: { width: 48, height: 64, borderRadius: radii.sm, backgroundColor: colors.skeleton }, photoPlaceholder: { width: 48, height: 64, borderRadius: radii.sm, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.disabled, alignItems: 'center', justifyContent: 'center' }, placeholderText: { fontFamily: fonts.semibold, fontSize: 9, color: colors.textSecondary },
  cardDetails: { flex: 1, minWidth: 0 }, cardTop: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm }, identity: { flex: 1, minWidth: 0 }, name: { ...typography.title, color: colors.textPrimary }, phone: { ...typography.body, fontSize: 15, color: colors.textSecondary }, reasonRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: spacing.sm }, reason: { ...typography.body, color: colors.textSecondary },
  expiration: { alignItems: 'flex-end' }, expirationLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs }, expirationValue: { ...typography.bodyStrong }, remaining: { fontFamily: fonts.medium, fontSize: 12, color: colors.textSecondary },
  badge: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 3, borderRadius: radii.full, backgroundColor: '#303641', paddingHorizontal: spacing.sm, paddingVertical: 3, marginTop: spacing.sm }, badgeText: { fontFamily: fonts.semibold, fontSize: 11, color: colors.surface },
  metadata: { ...typography.body, fontSize: 12, color: colors.textTertiary, paddingHorizontal: spacing.md }, progressTrack: { height: 4, marginHorizontal: spacing.md, marginTop: spacing.sm, backgroundColor: '#ECEEF1', borderRadius: radii.full, overflow: 'hidden' }, progress: { height: 4, backgroundColor: colors.disabled, borderRadius: radii.full }, progressWarning: { backgroundColor: '#D18B18' }, progressUrgent: { backgroundColor: colors.overdue },
  urgentPanel: { flexDirection: 'row', gap: spacing.sm, margin: spacing.md, padding: spacing.md, borderRadius: radii.sm, backgroundColor: colors.overdueContainer }, urgentText: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 17, color: '#8F1D17', flex: 1 }, blockedPanel: { flexDirection: 'row', gap: spacing.sm, margin: spacing.md, padding: spacing.sm, borderRadius: radii.sm, backgroundColor: colors.canvas }, blockedText: { fontFamily: fonts.regular, fontSize: 11, lineHeight: 16, color: colors.textSecondary, flex: 1 },
  actions: { minHeight: 56, flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.subtle, padding: spacing.xs }, actionButton: { flex: 1, minHeight: 48, borderRadius: radii.sm, flexDirection: 'row', gap: spacing.sm, alignItems: 'center', justifyContent: 'center' }, restoreButton: { backgroundColor: colors.brandContainer }, restoreText: { ...typography.bodyStrong, color: colors.onBrandContainer }, deleteText: { ...typography.bodyStrong, color: colors.overdue }, actionDivider: { width: 1, height: 32, backgroundColor: colors.border, marginHorizontal: spacing.xs }, disabledButton: { backgroundColor: colors.canvas, opacity: 0.75 }, disabledText: { color: colors.disabled },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(21,25,34,0.44)' }, modalCentered: { justifyContent: 'center', alignItems: 'center', padding: spacing.lg }, modalBottom: { justifyContent: 'flex-end' }, restoreDialog: { width: '100%', maxHeight: '94%', backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24 }, restoreLandscape: { maxWidth: 640, maxHeight: '92%', borderRadius: 22 }, restoreContent: { padding: spacing.lg, gap: spacing.xl }, restoreContentLandscape: { flexDirection: 'row' }, restoreIntro: { flex: 1, gap: spacing.md }, dateSection: { flex: 1.15, gap: spacing.md }, dialogTitle: { ...typography.display, fontSize: 24, color: colors.textPrimary }, dialogBody: { ...typography.body, fontSize: 15, lineHeight: 22, color: colors.textSecondary }, restoreIdentity: { flexDirection: 'row', gap: spacing.md, backgroundColor: colors.canvas, padding: spacing.md, borderRadius: radii.md }, statusReturn: { ...typography.body, color: colors.brand, marginTop: spacing.xs }, sectionLabel: { ...typography.label, color: colors.textSecondary }, quickDates: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }, quickButton: { minHeight: 48, borderWidth: 1, borderColor: '#D2D6DE', borderRadius: radii.sm, paddingHorizontal: spacing.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs }, quickActive: { borderColor: colors.brand, backgroundColor: colors.brandContainer }, quickText: { ...typography.bodyStrong, color: colors.textPrimary }, quickActiveText: { color: colors.onBrandContainer }, dateFields: { flexDirection: 'row', gap: spacing.sm }, dateField: { flex: 1, minHeight: 64, borderWidth: 1, borderColor: '#D2D6DE', borderRadius: radii.md, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md }, fieldLabel: { ...typography.body, fontSize: 12, color: colors.textSecondary }, fieldValue: { ...typography.bodyStrong, color: colors.textPrimary }, explanation: { ...typography.body, fontSize: 12, color: colors.textSecondary }, dialogActions: { flexDirection: 'row', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.lg }, cancelButton: { minHeight: 52, paddingHorizontal: spacing.xl, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#C8D0FA', borderRadius: radii.md }, cancelText: { ...typography.bodyStrong, color: colors.brand }, primaryButton: { flex: 1, minHeight: 52, borderRadius: radii.md, backgroundColor: colors.brand, flexDirection: 'row', gap: spacing.sm, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md }, primaryText: { ...typography.bodyStrong, color: colors.surface },
  confirmDialog: { width: '100%', maxWidth: 380, maxHeight: '92%', borderRadius: 22, backgroundColor: colors.surface, padding: spacing.xxl, gap: spacing.lg }, dangerIcon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.overdueContainer }, confirmTitle: { ...typography.display, fontSize: 23, color: colors.textPrimary }, identityBox: { ...typography.bodyStrong, color: colors.textPrimary, backgroundColor: colors.canvas, borderRadius: radii.sm, padding: spacing.md }, dangerButton: { minHeight: 52, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.overdue, paddingHorizontal: spacing.md }, dangerButtonText: { ...typography.bodyStrong, color: colors.surface }, cancelLink: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  empty: { minHeight: 360, alignItems: 'center', justifyContent: 'center', padding: spacing.xxl, gap: spacing.md }, emptyIcon: { width: 72, height: 72, borderRadius: 36, backgroundColor: '#E5E7EB', alignItems: 'center', justifyContent: 'center' }, emptyTitle: { ...typography.display, fontSize: 22, textAlign: 'center', color: colors.textPrimary }, emptyBody: { ...typography.body, fontSize: 16, lineHeight: 23, textAlign: 'center', color: colors.textSecondary, maxWidth: 330 },
  cleaning: { flexDirection: 'row', gap: spacing.md, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.disabled, borderRadius: radii.md, padding: spacing.lg, alignItems: 'center' }, cleaningTitle: { ...typography.bodyStrong, color: colors.textPrimary }, cleaningBody: { ...typography.body, color: colors.textSecondary }, errorPanel: { flexDirection: 'row', gap: spacing.md, borderWidth: 1, borderColor: '#F3B9B5', backgroundColor: colors.overdueContainer, borderRadius: radii.md, padding: spacing.lg }, errorTitle: { ...typography.bodyStrong, color: '#8F1D17' }, errorBody: { ...typography.body, color: '#74241F', marginTop: spacing.xs }, retryButton: { alignSelf: 'flex-start', minHeight: 48, marginTop: spacing.sm, paddingHorizontal: spacing.md, borderWidth: 1, borderColor: '#F0B3AE', borderRadius: radii.sm, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: colors.surface }, retryText: { ...typography.bodyStrong, color: '#8F1D17' },
  skeletonCard: { minHeight: 136, flexDirection: 'row', gap: spacing.md, padding: spacing.md, borderRadius: radii.md, backgroundColor: colors.surface }, skeletonPhoto: { width: 48, height: 64, borderRadius: radii.sm, backgroundColor: colors.skeleton }, skeletonLines: { flex: 1, gap: spacing.md, paddingTop: spacing.xs }, skeletonWide: { height: 14, width: '85%', borderRadius: radii.full, backgroundColor: colors.skeleton }, skeletonShort: { height: 14, width: '55%', borderRadius: radii.full, backgroundColor: colors.skeleton },
  snackbar: { position: 'absolute', left: spacing.lg, right: spacing.lg, bottom: spacing.lg, minHeight: 56, borderRadius: radii.md, backgroundColor: '#2F3540', flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, ...elevation }, snackbarText: { ...typography.bodyStrong, color: colors.surface, flex: 1 }, snackbarAction: { minHeight: 48, minWidth: 48, alignItems: 'center', justifyContent: 'center' }, snackbarActionText: { ...typography.bodyStrong, color: '#B9C2FF' },
});
