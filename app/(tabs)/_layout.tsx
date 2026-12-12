import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Tabs } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { colors, dimensions, fonts, useResponsiveLayout } from '@/ui/theme';
import { AgendaFab } from '@/ui/agenda/components';

/**
 * Bottom tab navigator for the three primary sections of the app.
 * Icons will be added in a later UI phase.
 */
export default function TabsLayout() {
  const { isLandscape } = useResponsiveLayout();
  return (
    <Tabs screenOptions={{
      headerShown: false,
      tabBarPosition: isLandscape ? 'left' : 'bottom',
      tabBarVariant: isLandscape ? 'material' : 'uikit',
      tabBarLabelPosition: 'below-icon',
      tabBarActiveTintColor: colors.onBrandContainer,
      tabBarInactiveTintColor: colors.textSecondary,
      tabBarStyle: isLandscape ? styles.rail : styles.bottomBar,
      tabBarBackground: isLandscape ? () => <RailBackground /> : undefined,
      tabBarLabelStyle: styles.label,
      tabBarItemStyle: styles.item,
    }}>
      <Tabs.Screen name="index" options={{ title: 'Agenda', tabBarAccessibilityLabel: 'Agenda', tabBarIcon: (props) => <TabIcon {...props} name="calendar-outline" /> }} />
      <Tabs.Screen name="opportunities" options={{ title: 'Oportunidades', tabBarAccessibilityLabel: 'Oportunidades', tabBarIcon: (props) => <TabIcon {...props} name="layers-outline" /> }} />
      <Tabs.Screen name="trash" options={{ title: 'Papelera', tabBarAccessibilityLabel: 'Papelera', tabBarIcon: (props) => <TabIcon {...props} name="trash-outline" /> }} />
    </Tabs>
  );
}

function TabIcon({ name, focused }: { name: keyof typeof Ionicons.glyphMap; focused: boolean }) {
  return <View style={[styles.iconPill, focused && styles.iconPillActive]}><Ionicons name={name} size={25} color={focused ? colors.onBrandContainer : colors.textSecondary} /></View>;
}

function RailBackground() {
  return <View style={styles.railBackground}><AgendaFab compact onPress={() => router.push('/opportunity/new')} /></View>;
}

const styles = StyleSheet.create({
  bottomBar: { height: dimensions.bottomBar, backgroundColor: colors.surface, borderTopColor: colors.border },
  rail: { width: dimensions.landscapeRail, paddingTop: 96, backgroundColor: colors.surface, borderRightColor: colors.border },
  railBackground: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', paddingTop: 16 },
  item: { minHeight: 56 },
  label: { fontFamily: fonts.medium, fontSize: 11 },
  iconPill: { minWidth: 48, height: 32, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  iconPillActive: { backgroundColor: colors.brandContainer },
});
