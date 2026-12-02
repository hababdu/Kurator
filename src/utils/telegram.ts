export interface TelegramThemeParams {
  bg_color?: string;
  secondary_bg_color?: string;
  section_bg_color?: string;
  text_color?: string;
  hint_color?: string;
  link_color?: string;
  button_color?: string;
  button_text_color?: string;
  destructive_text_color?: string;
  section_header_text_color?: string;
}

export interface TelegramWebApp {
  initData?: string;
  colorScheme?: 'light' | 'dark';
  themeParams?: TelegramThemeParams;
  ready?: () => void;
  expand?: () => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  HapticFeedback?: {
    impactOccurred: (style: 'light' | 'medium' | 'heavy') => void;
    notificationOccurred: (type: 'error' | 'success' | 'warning') => void;
    selectionChanged: () => void;
  };
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebApp;
    };
  }
}

export function getTelegramWebApp(): TelegramWebApp | undefined {
  return typeof window !== 'undefined' ? window.Telegram?.WebApp : undefined;
}

export function syncTelegramTheme(themeMode: 'light' | 'dark'): void {
  const root = document.documentElement;
  if (themeMode === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }

  const tg = getTelegramWebApp();
  if (tg) {
    tg.ready?.();
    tg.expand?.();

    const params = tg.themeParams;
    if (params && tg.initData) {
      if (params.bg_color) root.style.setProperty('--tg-bg-color', params.bg_color);
      if (params.secondary_bg_color) {
        root.style.setProperty('--tg-secondary-bg-color', params.secondary_bg_color);
      }
      if (params.section_bg_color) {
        root.style.setProperty('--tg-section-bg-color', params.section_bg_color);
      }
      if (params.text_color) root.style.setProperty('--tg-text-color', params.text_color);
      if (params.hint_color) root.style.setProperty('--tg-hint-color', params.hint_color);
      if (params.link_color) root.style.setProperty('--tg-link-color', params.link_color);
      if (params.button_color) root.style.setProperty('--tg-button-color', params.button_color);
      if (params.button_text_color) {
        root.style.setProperty('--tg-button-text-color', params.button_text_color);
      }
      if (params.destructive_text_color) {
        root.style.setProperty('--tg-destructive-text-color', params.destructive_text_color);
      }
    }

    const bgHex = themeMode === 'dark' ? '#17212b' : '#ffffff';
    const secHex = themeMode === 'dark' ? '#0e1621' : '#efeff4';
    try {
      tg.setHeaderColor?.(bgHex);
      tg.setBackgroundColor?.(secHex);
    } catch {
      // Ignore outside Telegram client
    }
  }
}

export function triggerHaptic(kind: 'light' | 'success' | 'warning' = 'light'): void {
  const tg = getTelegramWebApp();
  if (!tg?.HapticFeedback) return;
  try {
    if (kind === 'light') tg.HapticFeedback.impactOccurred('light');
    else tg.HapticFeedback.notificationOccurred(kind);
  } catch {
    // Ignore outside Telegram
  }
}
