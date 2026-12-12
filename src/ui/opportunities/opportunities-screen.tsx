import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, FlatList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  CrmRegistrationFilter,
  CrmRegistrationFilterValue,
  OpportunityOrder,
  OpportunityOrderValue,
  OpportunityScope,
  OpportunityScopeValue,
} from '@/application';
import { FollowUpOutcome } from '@/domain/follow-up';
import { colors, spacing, useResponsiveLayout } from '@/ui/theme';
import {
  ActiveFilters,
  ConfirmationDialog,
  CrmSegments,
  FilterSheet,
  ManagementSheet,
  OpportunityCard,
  OpportunitiesFab,
  OpportunitiesHeader,
  OrderSheet,
  ResultsToolbar,
  ScopeChips,
  scopeLabels,
  SearchBar,
} from './components';
import { OpportunityUiItem, OpportunitiesUiModel, useOpportunitiesServices } from './opportunities-provider';
import { NoFilterResults, NoSearchResults, OpportunitiesEmpty, OpportunitiesError, OpportunitiesLoading } from './states';

type LoadState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; data: OpportunitiesUiModel };

type DialogState =
  | { type: 'discard' | 'block' | 'crm'; item: OpportunityUiItem }
  | null;

export function OpportunitiesScreen() {
  const services = useOpportunitiesServices();
  const { isLandscape } = useResponsiveLayout();
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [scope, setScope] = useState<OpportunityScopeValue>(OpportunityScope.ACTIVE);
  const [search, setSearch] = useState('');
  const [order, setOrder] = useState<OpportunityOrderValue>(OpportunityOrder.CAPTURED_DESC);
  const [outcomes, setOutcomes] = useState<readonly (FollowUpOutcome | null)[]>([]);
  const [crm, setCrm] = useState<CrmRegistrationFilterValue>(CrmRegistrationFilter.ALL);
  const [filtersVisible, setFiltersVisible] = useState(false);
  const [orderVisible, setOrderVisible] = useState(false);
  const [managed, setManaged] = useState<OpportunityUiItem | null>(null);
  const [dialog, setDialog] = useState<DialogState>(null);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async () => {
    try {
      const data = await services.load({ scope, search, order, outcomes, crmRegistration: crm });
      setState({ status: 'ready', data });
    } catch {
      setState({ status: 'error' });
    }
  }, [crm, order, outcomes, scope, search, services]);

  useFocusEffect(useCallback(() => {
    setNow(Date.now());
    void load();
  }, [load]));

  const create = () => router.push('/opportunity/new');
  const open = (id: string) => router.push({ pathname: '/opportunity/[id]', params: { id } });
  const edit = (id: string) => router.push({ pathname: '/opportunity/[id]/edit', params: { id } });
  const followUp = (id: string, outcome?: FollowUpOutcome, mode?: string) => router.push({ pathname: '/opportunity/[id]/follow-up', params: { id, ...(outcome ? { outcome } : {}), ...(mode ? { mode } : {}) } });

  const launch = async (action: 'call' | 'whatsapp', phoneNumber: string) => {
    const result = action === 'call'
      ? await services.openDialer(phoneNumber)
      : await services.openWhatsApp(phoneNumber);
    if (!result.ok) Alert.alert('No se pudo abrir la aplicación', 'Comprueba que la aplicación necesaria esté disponible e inténtalo de nuevo.');
  };

  const selectScope = (value: OpportunityScopeValue) => {
    setScope(value);
    if (value !== OpportunityScope.CONVERTED) setCrm(CrmRegistrationFilter.ALL);
    setOutcomes([]);
  };
  const resetFilters = () => {
    setOutcomes([]);
    setCrm(CrmRegistrationFilter.ALL);
    setOrder(OpportunityOrder.CAPTURED_DESC);
  };
  const handleManagement = (action: 'detail' | 'edit' | 'reschedule' | 'register' | 'convert' | 'block' | 'discard') => {
    if (!managed) return;
    const item = managed;
    setManaged(null);
    if (action === 'detail') open(item.opportunity.id);
    else if (action === 'edit') edit(item.opportunity.id);
    else if (action === 'register') followUp(item.opportunity.id);
    else if (action === 'reschedule') followUp(item.opportunity.id, FollowUpOutcome.RESCHEDULE_REQUESTED, 'reschedule');
    else if (action === 'convert') followUp(item.opportunity.id, FollowUpOutcome.CONTRACTED);
    else setDialog({ type: action, item });
  };
  const confirm = async () => {
    if (!dialog) return;
    const current = dialog;
    setDialog(null);
    try {
      if (current.type === 'discard') await services.discard(current.item.opportunity.id);
      else if (current.type === 'block') await services.blockContact(current.item.opportunity.id);
      else await services.markCrmRegistered(current.item.opportunity.id);
      await load();
    } catch {
      Alert.alert('No se pudo guardar el cambio', 'Vuelve a intentarlo.');
    }
  };

  if (state.status === 'loading') {
    return <SafeAreaView edges={['top']} style={styles.screen}><View style={styles.page}><OpportunitiesHeader total={0} /><OpportunitiesLoading /></View></SafeAreaView>;
  }
  if (state.status === 'error') {
    return <SafeAreaView edges={['top']} style={styles.screen}><View style={styles.page}><OpportunitiesHeader total={0} /><OpportunitiesError onRetry={() => { setState({ status: 'loading' }); void load(); }} /></View></SafeAreaView>;
  }

  const data = state.data;
  if (data.counts.all === 0) {
    return <SafeAreaView edges={['top']} style={styles.screen}><View style={styles.page}><OpportunitiesHeader total={0} /><OpportunitiesEmpty onCreate={create} /></View></SafeAreaView>;
  }

  const filterCount = outcomes.length + (crm === CrmRegistrationFilter.ALL ? 0 : 1);
  const listHeader = <View style={styles.listHeader}><View style={[styles.top, isLandscape && styles.topLandscape]}><OpportunitiesHeader total={data.counts.all} /><SearchBar value={search} onChange={setSearch} /></View><ScopeChips scope={scope} counts={data.counts} onChange={selectScope} /><ResultsToolbar count={data.items.length} search={search} order={order} filterCount={filterCount} onOrder={() => setOrderVisible(true)} onFilters={() => setFiltersVisible(true)} /><ActiveFilters outcomes={outcomes} onRemove={(value) => setOutcomes(outcomes.filter((entry) => entry !== value))} />{scope === OpportunityScope.CONVERTED && <CrmSegments value={crm} counts={{ all: data.counts.converted, pending: data.crmCounts.pending, registered: data.crmCounts.registered }} onChange={setCrm} />}</View>;
  const empty = search ? <NoSearchResults scopeLabel={scopeLabels[scope]} onClear={() => setSearch('')} /> : filterCount > 0 ? <NoFilterResults onReset={resetFilters} /> : <NoFilterResults onReset={() => selectScope(OpportunityScope.ALL)} />;

  return <SafeAreaView edges={['top']} style={styles.screen}>
    <FlatList key={isLandscape ? 'landscape' : 'portrait'} data={data.items} keyExtractor={(item) => item.opportunity.id} numColumns={isLandscape ? 2 : 1} ListHeaderComponent={listHeader} ListEmptyComponent={empty} contentContainerStyle={[styles.list, isLandscape && styles.listLandscape]} columnWrapperStyle={isLandscape ? styles.columns : undefined} keyboardShouldPersistTaps="handled" renderItem={({ item }) => <View style={styles.cardShell}><OpportunityCard item={item} now={now} onOpen={() => open(item.opportunity.id)} onMenu={() => setManaged(item)} onCall={() => void launch('call', item.opportunity.phoneNumber)} onWhatsApp={() => void launch('whatsapp', item.opportunity.phoneNumber)} onRegister={() => followUp(item.opportunity.id)} onConfirmCrm={() => setDialog({ type: 'crm', item })} /></View>} />
    <OpportunitiesFab landscape={isLandscape} onPress={create} />
    <FilterSheet visible={filtersVisible} converted={scope === OpportunityScope.CONVERTED} order={order} outcomes={outcomes} crm={crm} resultCount={data.items.length} onClose={() => setFiltersVisible(false)} onApply={(value) => { setOrder(value.order); setOutcomes(value.outcomes); setCrm(value.crm); }} onReset={resetFilters} />
    <OrderSheet visible={orderVisible} value={order} converted={scope === OpportunityScope.CONVERTED} onClose={() => setOrderVisible(false)} onChange={setOrder} />
    <ManagementSheet item={managed} visible={managed !== null} now={now} onClose={() => setManaged(null)} onAction={handleManagement} />
    <Dialog dialog={dialog} onCancel={() => setDialog(null)} onConfirm={() => void confirm()} />
  </SafeAreaView>;
}

function Dialog({ dialog, onCancel, onConfirm }: { dialog: DialogState; onCancel: () => void; onConfirm: () => void }) {
  if (!dialog) return null;
  const opportunity = dialog.item.opportunity;
  const name = opportunity.customerName ?? opportunity.phoneNumber;
  if (dialog.type === 'crm') return <ConfirmationDialog visible icon="checkmark" title="¿Confirmar registro en CRM?" body={`Confirma que la venta de ${name} ya está registrada en el CRM oficial de la empresa.`} detail="Esta aplicación no envía datos al CRM: solo guarda tu confirmación." confirmLabel="Sí, está registrada" onCancel={onCancel} onConfirm={onConfirm} />;
  if (dialog.type === 'block') return <ConfirmationDialog visible icon="ban-outline" title="¿Bloquear contacto?" body={`No podrás llamar ni escribir por WhatsApp a ${name} desde la aplicación.`} confirmLabel="Bloquear" danger onCancel={onCancel} onConfirm={onConfirm} />;
  const schedule = opportunity.nextFollowUpAt ? ` y se cancelará su seguimiento del ${new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(opportunity.nextFollowUpAt).replace('.', '')}` : '';
  return <ConfirmationDialog visible icon="trash-outline" title="¿Descartar oportunidad?" body={`${name} pasará a la Papelera${schedule}.`} detail="Podrás restaurarla durante 7 días. Después se eliminará definitivamente." confirmLabel="Descartar" danger onCancel={onCancel} onConfirm={onConfirm} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas }, page: { flex: 1, padding: spacing.lg, gap: spacing.lg }, list: { padding: spacing.lg, paddingBottom: 104, flexGrow: 1 }, listLandscape: { paddingHorizontal: spacing.xl }, listHeader: { gap: spacing.md, marginBottom: spacing.sm }, top: { gap: spacing.lg }, topLandscape: { flexDirection: 'row', alignItems: 'center' }, cardShell: { flex: 1, minWidth: 0, paddingVertical: spacing.sm }, columns: { gap: spacing.lg },
});
