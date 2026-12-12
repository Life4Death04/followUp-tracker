import { Platform, TextStyle, ViewStyle } from 'react-native';

export const colors = {
  canvas: '#F3F4F6', surface: '#FFFFFF', subtle: '#FAFAFB', border: '#E2E5EA',
  textPrimary: '#151922', textSecondary: '#4B5361', textTertiary: '#5F6673', disabled: '#9AA1AC',
  brand: '#3043C9', brandContainer: '#E8EBFC', onBrandContainer: '#1F2E99', skeleton: '#E6E8EC',
  overdue: '#B3261E', overdueContainer: '#FCE9E7', new: '#0A6C8F', accepted: '#1E7A46',
  warning: '#8A4B00', considering: '#6A3FB5', neutral: '#4B5361', successContainer: '#E2F4E9',
} as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32 } as const;
export const radii = { xs: 4, sm: 8, md: 12, lg: 16, full: 999 } as const;
export const dimensions = {
  bottomBar: 64, landscapeRail: 88, upcomingRow: 60, actionRow: 56,
  portraitFabHeight: 56, landscapeFab: 56, minimumTouchTarget: 48,
  opportunityHeader: 80,
  opportunityViewerDefault: 288,
  opportunityViewerMin: 220,
  opportunityViewerMax: 470,
  opportunityViewerKeyboard: 170,
} as const;

export const fonts = {
  regular: 'Inter_400Regular', medium: 'Inter_500Medium', semibold: 'Inter_600SemiBold', bold: 'Inter_700Bold',
} as const;

export const typography = {
  display: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 34 } satisfies TextStyle,
  title: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 24 } satisfies TextStyle,
  time: { fontFamily: fonts.bold, fontSize: 20, lineHeight: 24, fontVariant: ['tabular-nums'] } satisfies TextStyle,
  bodyStrong: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22 } satisfies TextStyle,
  body: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 } satisfies TextStyle,
  bodyMedium: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20 } satisfies TextStyle,
  label: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20 } satisfies TextStyle,
} as const;

export const elevation = Platform.select<ViewStyle>({
  android: { elevation: 3 },
  default: { shadowColor: '#151922', shadowOpacity: 0.12, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } },
});
