import Ionicons from '@expo/vector-icons/Ionicons';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { useMigrations } from 'drizzle-orm/expo-sqlite/migrator';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { db, migrations } from '@/infrastructure/db/client';
import { SecureCaptureCoordinator } from '@/infrastructure/secure-capture/secure-capture-coordinator';
import { AgendaProvider } from '@/ui/agenda/agenda-provider';
import { OpportunitiesProvider } from '@/ui/opportunities';
import { colors, fonts } from '@/ui/theme';

/**
 * Root layout.
 *
 * Runs the bundled Drizzle migrations on startup via useMigrations, showing
 * loading/error states until the local SQLite database is ready. Only then is
 * the navigation Stack mounted, so screens can safely query the database.
 *
 * Still TODO (later phases): wire the trash auto-cleanup use case
 * (purgeExpiredTrash) into AppState start/resume.
 */
export default function RootLayout() {
  const { success, error } = useMigrations(db, migrations);
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    ...Ionicons.font,
  });

  if (!fontsLoaded && !fontError) return null;

  if (error) {
    return (
      <SafeAreaProvider>
        <View style={styles.center}>
          <Text style={styles.errorTitle}>Database migration failed</Text>
          <Text style={styles.errorBody}>{error.message}</Text>
        </View>
        <StatusBar style="auto" />
      </SafeAreaProvider>
    );
  }

  if (!success) {
    return (
      <SafeAreaProvider>
        <View style={styles.center}>
          <ActivityIndicator />
          <Text style={styles.loadingText}>Preparing database…</Text>
        </View>
        <StatusBar style="auto" />
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <AgendaProvider>
        <OpportunitiesProvider>
          <Stack screenOptions={{ contentStyle: { backgroundColor: colors.canvas }, headerTitleStyle: { fontFamily: fonts.semibold } }}>
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="opportunity/new" options={{ headerShown: false }} />
            <Stack.Screen name="opportunity/[id]/index" options={{ title: 'Oportunidad' }} />
            <Stack.Screen name="opportunity/[id]/edit" options={{ title: 'Editar oportunidad' }} />
            <Stack.Screen name="opportunity/[id]/follow-up" options={{ headerShown: false, presentation: 'fullScreenModal', gestureEnabled: true }} />
          </Stack>
          <SecureCaptureCoordinator />
        </OpportunitiesProvider>
      </AgendaProvider>
      <StatusBar style="auto" />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: colors.canvas,
  },
  loadingText: {
    marginTop: 12,
    fontFamily: fonts.regular,
  },
  errorTitle: {
    fontSize: 16,
    fontWeight: '600',
    fontFamily: fonts.semibold,
    marginBottom: 8,
  },
  errorBody: {
    textAlign: 'center',
    fontFamily: fonts.regular,
  },
});
