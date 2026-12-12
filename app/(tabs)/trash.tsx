import { StyleSheet, Text, View } from 'react-native';

/** Trash (soft-deleted items) screen placeholder. */
export default function TrashScreen() {
  return (
    <View style={styles.container}>
      <Text>Trash</Text>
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
