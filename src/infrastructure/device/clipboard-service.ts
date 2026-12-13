import * as Clipboard from 'expo-clipboard';

export interface ClipboardService {
  copyText(value: string): Promise<boolean>;
}

export const clipboardService: ClipboardService = {
  copyText: (value) => Clipboard.setStringAsync(value),
};
