import { useWindowDimensions } from 'react-native';

export function useResponsiveLayout() {
  const { width, height } = useWindowDimensions();
  return { width, height, orientation: width > height ? 'landscape' : 'portrait', isLandscape: width > height } as const;
}
