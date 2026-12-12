import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

/** Register-follow-up screen placeholder. Reads the dynamic `id` route param. */
export default function FollowUpScreen() {
  const { id } = useLocalSearchParams<{ id: string; outcome?: string; mode?: string }>();
  return (
    <View style={styles.container}>
      <Text>Register follow-up for: {id}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
