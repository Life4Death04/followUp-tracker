import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, LayoutChangeEvent, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { ScrollViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AgendaFab, AgendaInfoPanel, AgendaSectionHeader, AgendaSummary, OpportunityCard } from './components';
import { AgendaUiItem, AgendaUiModel, useAgendaServices } from './agenda-provider';
import { AgendaEmpty, AgendaError, AgendaLoading } from './states';
import { formatAgendaDate, formatOverdue, formatRelativeToday, formatSchedule, formatTime, formatUpcomingGroup, isTomorrow, localDateKey } from './formatters';
import { colors, spacing, typography, useResponsiveLayout } from '@/ui/theme';
import { postSaveNotice } from '@/ui/follow-up/formatters';
import type { PostSaveKind } from '@/ui/follow-up/follow-up-form-state';

type LoadState = { status: 'loading' } | { status: 'error' } | { status: 'ready'; data: AgendaUiModel };
type SectionKey = 'overdue' | 'today' | 'upcoming';
const INITIAL_NOW = Date.now();

export function AgendaScreen() {
  const feedbackParams = useLocalSearchParams<{ feedback?: string | string[]; feedbackOpportunityId?: string | string[]; feedbackNextAt?: string | string[] }>();
  const services = useAgendaServices();
  const { isLandscape } = useResponsiveLayout();
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [now, setNow] = useState(INITIAL_NOW);
  const [notice, setNotice] = useState<{ kind: PostSaveKind; opportunityId: string; nextAt: number | null } | null>(null);
  const consumedFeedback = useRef<string | null>(null);
  const portraitScroll = useRef<ScrollViewInstance>(null);
  const leftScroll = useRef<ScrollViewInstance>(null);
  const rightScroll = useRef<ScrollViewInstance>(null);
  const positions = useRef<Record<SectionKey, number>>({ overdue: 0, today: 0, upcoming: 0 });

  const load = useCallback(async () => {
    try { setState({ status: 'ready', data: await services.loadAgenda() }); }
    catch { setState({ status: 'error' }); }
  }, [services]);

  useFocusEffect(useCallback(() => { setNow(Date.now()); void load(); }, [load]));
  useEffect(() => {
    const timer = setInterval(() => setNow((previous) => {
      const current = Date.now();
      if (localDateKey(previous) !== localDateKey(current)) void load();
      return current;
    }), 60_000);
    return () => clearInterval(timer);
  }, [load]);

  useEffect(() => {
    const kind = firstParam(feedbackParams.feedback);
    const opportunityId = firstParam(feedbackParams.feedbackOpportunityId);
    const key = `${kind ?? ''}:${opportunityId ?? ''}:${firstParam(feedbackParams.feedbackNextAt) ?? ''}`;
    if (!opportunityId || !['registered', 'converted', 'discarded'].includes(kind ?? '') || consumedFeedback.current === key) return;
    consumedFeedback.current = key;
    const parsedNext = Number(firstParam(feedbackParams.feedbackNextAt));
    setNotice({ kind: kind as PostSaveKind, opportunityId, nextAt: Number.isFinite(parsedNext) && parsedNext > 0 ? parsedNext : null });
    router.setParams({ feedback: '', feedbackOpportunityId: '', feedbackNextAt: '' });
  }, [feedbackParams.feedback, feedbackParams.feedbackNextAt, feedbackParams.feedbackOpportunityId]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 6_000);
    return () => clearTimeout(timer);
  }, [notice]);

  const create = () => router.push('/opportunity/new');
  const open = (id: string) => router.push(`/opportunity/${id}`);
  const register = (id: string) => router.push(`/opportunity/${id}/follow-up`);
  const launch = async (action: 'call' | 'whatsapp', phone: string) => {
    const result = action === 'call' ? await services.openDialer(phone) : await services.openWhatsApp(phone);
    if (!result.ok) Alert.alert('No se pudo abrir la aplicación', 'Comprueba que la aplicación necesaria esté disponible e inténtalo de nuevo.');
  };
  const setPosition = (key: SectionKey) => (event: LayoutChangeEvent) => { positions.current[key] = event.nativeEvent.layout.y; };
  const jump = (key: SectionKey) => {
    if (!isLandscape) portraitScroll.current?.scrollTo({ y: positions.current[key], animated: true });
    else if (key === 'upcoming') rightScroll.current?.scrollTo({ y: positions.current.upcoming, animated: true });
    else leftScroll.current?.scrollTo({ y: positions.current[key], animated: true });
  };

  const header = <AgendaHeader now={now} />;
  const snackbar = notice && <FeedbackSnackbar notice={notice} now={now} onDismiss={() => setNotice(null)} />;
  if (state.status === 'loading') return <SafeAreaView edges={['top']} style={styles.screen}><View style={styles.staticContent}>{header}<AgendaLoading /></View>{snackbar}</SafeAreaView>;
  if (state.status === 'error') return <SafeAreaView edges={['top']} style={styles.screen}><View style={styles.stateShell}>{header}<AgendaError onRetry={() => { setState({ status: 'loading' }); void load(); }} /></View>{snackbar}</SafeAreaView>;
  if (state.data.nonDeletedOpportunityCount === 0) return <SafeAreaView edges={['top']} style={styles.screen}><View style={styles.stateShell}>{header}<AgendaEmpty onCreate={create} /></View>{snackbar}</SafeAreaView>;

  const data = state.data;
  const summary = <AgendaSummary overdue={data.overdue.length} today={data.today.length} upcoming={data.upcoming.length} onJump={jump} />;
  const next = data.upcoming[0];
  const showInfo = data.overdue.length === 0 && data.today.length === 0;
  const tomorrowPanel = !!next?.opportunity.nextFollowUpAt && isTomorrow(next.opportunity.nextFollowUpAt, now);

  if (isLandscape) {
    return <SafeAreaView edges={['top']} style={styles.screen}>
      <View style={styles.landscapeTop}>{header}<View style={styles.landscapeSummary}>{summary}</View></View>
      <View style={styles.columns}>
        <ScrollView ref={leftScroll} style={styles.column} contentContainerStyle={styles.columnContent}>
          {showInfo && <AgendaInfoPanel tomorrow={tomorrowPanel} name={displayName(next)} time={next?.opportunity.nextFollowUpAt ? formatTime(next.opportunity.nextFollowUpAt) : undefined} />}
          <MainSections data={data} now={now} setPosition={setPosition} open={open} register={register} launch={launch} />
        </ScrollView>
        <ScrollView ref={rightScroll} style={styles.column} contentContainerStyle={styles.columnContent}>
          <UpcomingSection items={data.upcoming} now={now} onLayout={setPosition('upcoming')} open={open} />
        </ScrollView>
      </View>{snackbar}
    </SafeAreaView>;
  }

  return <SafeAreaView edges={['top']} style={styles.screen}>
    <ScrollView ref={portraitScroll} contentContainerStyle={styles.portraitContent}>
      {header}{summary}
      {showInfo && <AgendaInfoPanel tomorrow={tomorrowPanel} name={displayName(next)} time={next?.opportunity.nextFollowUpAt ? formatTime(next.opportunity.nextFollowUpAt) : undefined} />}
      <MainSections data={data} now={now} setPosition={setPosition} open={open} register={register} launch={launch} />
      <UpcomingSection items={data.upcoming} now={now} onLayout={setPosition('upcoming')} open={open} />
    </ScrollView>
    <AgendaFab compact={false} onPress={create} />{snackbar}
  </SafeAreaView>;
}

function AgendaHeader({ now }: { now: number }) {
  return <View style={styles.header}><View style={styles.dateRow}><Ionicons name="calendar-outline" size={18} color={colors.textSecondary} /><Text style={styles.date}>{formatAgendaDate(now)}</Text></View><Text style={styles.heading}>Agenda</Text></View>;
}

function MainSections({ data, now, setPosition, open, register, launch }: { data: AgendaUiModel; now: number; setPosition: (key: SectionKey) => (event: LayoutChangeEvent) => void; open: (id: string) => void; register: (id: string) => void; launch: (action: 'call' | 'whatsapp', phone: string) => Promise<void> }) {
  return <>
    {data.overdue.length > 0 && <View onLayout={setPosition('overdue')} style={styles.section}><AgendaSectionHeader icon="alert-circle-outline" title="Atrasados" count={data.overdue.length} trailing="Más antiguos primero" />{data.overdue.map((item) => <OpportunityCard key={item.opportunity.id} item={item} variant="overdue" timeLabel={formatTime(item.opportunity.nextFollowUpAt!)} overdueLabel={formatOverdue(item.opportunity.nextFollowUpAt!, now)} secondaryTimeLabel={formatSchedule(item.opportunity.nextFollowUpAt!)} {...actions(item, open, register, launch)} />)}</View>}
    {data.today.length > 0 && <View onLayout={setPosition('today')} style={styles.section}><AgendaSectionHeader icon="time-outline" title="Hoy" count={data.today.length} trailing={`Ahora ${formatTime(now)}`} />{data.today.map((item) => <OpportunityCard key={item.opportunity.id} item={item} variant="today" timeLabel={formatTime(item.opportunity.nextFollowUpAt!)} secondaryTimeLabel={formatRelativeToday(item.opportunity.nextFollowUpAt!, now)} {...actions(item, open, register, launch)} />)}</View>}
  </>;
}

function UpcomingSection({ items, now, onLayout, open }: { items: AgendaUiItem[]; now: number; onLayout: (event: LayoutChangeEvent) => void; open: (id: string) => void }) {
  if (!items.length) return null;
  const groups = new Map<string, AgendaUiItem[]>();
  for (const item of items) { const key = localDateKey(item.opportunity.nextFollowUpAt!); groups.set(key, [...(groups.get(key) ?? []), item]); }
  return <View onLayout={onLayout} style={styles.section}><AgendaSectionHeader icon="calendar-outline" title="Próximos" count={items.length} />{[...groups.values()].map((group) => <View key={localDateKey(group[0].opportunity.nextFollowUpAt!)}><Text style={styles.groupTitle}>{formatUpcomingGroup(group[0].opportunity.nextFollowUpAt!, now)}</Text><View style={styles.compactGroup}>{group.map((item) => <OpportunityCard key={item.opportunity.id} item={item} variant="upcoming" timeLabel={formatTime(item.opportunity.nextFollowUpAt!)} onOpen={() => open(item.opportunity.id)} onRegister={() => {}} onCall={() => {}} onWhatsApp={() => {}} />)}</View></View>)}</View>;
}

function actions(item: AgendaUiItem, open: (id: string) => void, register: (id: string) => void, launch: (action: 'call' | 'whatsapp', phone: string) => Promise<void>) {
  return { onOpen: () => open(item.opportunity.id), onRegister: () => register(item.opportunity.id), onCall: () => void launch('call', item.opportunity.phoneNumber), onWhatsApp: () => void launch('whatsapp', item.opportunity.phoneNumber) };
}
function displayName(item?: AgendaUiItem): string | undefined { return item ? item.opportunity.customerName ?? item.opportunity.phoneNumber : undefined; }
function firstParam(value?: string | string[]): string | undefined { return Array.isArray(value) ? value[0] : value; }

function FeedbackSnackbar({ notice, now, onDismiss }: { notice: { kind: PostSaveKind; opportunityId: string; nextAt: number | null }; now: number; onDismiss(): void }) {
  const content = postSaveNotice(notice.kind, notice.nextAt, now);
  const open = () => {
    onDismiss();
    if (notice.kind === 'discarded') router.push('/trash');
    else router.push({ pathname: '/opportunity/[id]', params: { id: notice.opportunityId } });
  };
  return <View style={styles.snackbar} accessibilityLiveRegion="polite"><Ionicons name="checkmark-circle-outline" size={25} color="#73D9A0" /><Text style={styles.snackbarText}>{content.message}</Text><Pressable accessibilityRole="button" accessibilityLabel={content.action} onPress={open} style={styles.snackbarAction}><Text style={styles.snackbarActionText}>{content.action}</Text></Pressable></View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas }, staticContent: { flex: 1, padding: spacing.lg, gap: spacing.xl }, stateShell: { flex: 1, paddingHorizontal: spacing.lg }, header: { gap: 2 }, dateRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm }, date: { ...typography.bodyMedium, color: colors.textSecondary }, heading: { ...typography.display, color: colors.textPrimary }, portraitContent: { padding: spacing.lg, gap: spacing.xl, paddingBottom: 104 }, section: { gap: spacing.sm }, groupTitle: { ...typography.label, color: colors.textSecondary, marginTop: spacing.sm, marginBottom: spacing.sm }, compactGroup: { borderWidth: 1, borderColor: colors.border, borderRadius: 12, overflow: 'hidden' }, landscapeTop: { paddingHorizontal: spacing.xl, paddingVertical: spacing.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.xl }, landscapeSummary: { width: '52%' }, columns: { flex: 1, flexDirection: 'row', paddingHorizontal: spacing.xl, gap: spacing.xl }, column: { flex: 1 }, columnContent: { gap: spacing.lg, paddingBottom: 80 }, snackbar: { position: 'absolute', left: spacing.lg, right: spacing.lg, bottom: spacing.md, minHeight: 64, borderRadius: 12, backgroundColor: '#292F3A', paddingHorizontal: spacing.lg, flexDirection: 'row', alignItems: 'center', gap: spacing.md, shadowColor: '#151922', shadowOpacity: 0.22, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 8 }, snackbarText: { ...typography.body, color: '#FFFFFF', flex: 1 }, snackbarAction: { minHeight: 48, minWidth: 48, alignItems: 'center', justifyContent: 'center' }, snackbarActionText: { ...typography.label, color: '#BFC7FF' },
});
