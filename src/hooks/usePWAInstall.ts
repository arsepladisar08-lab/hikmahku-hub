import { useCallback, useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

let deferredPromptGlobal: BeforeInstallPromptEvent | null = null;
const promptListeners = new Set<() => void>();

function notifyPromptListeners() {
  for (const fn of promptListeners) {
    try {
      fn();
    } catch {
      // ignore listener errors
    }
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPromptGlobal = e as BeforeInstallPromptEvent;
    notifyPromptListeners();
  });

  window.addEventListener('appinstalled', () => {
    deferredPromptGlobal = null;
    notifyPromptListeners();
  });
}

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  const mq = window.matchMedia?.('(display-mode: standalone)').matches;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return Boolean(mq || nav.standalone);
}

export function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

export function usePWAInstall() {
  const [hasPrompt, setHasPrompt] = useState<boolean>(() => Boolean(deferredPromptGlobal));
  const [isInstalled, setIsInstalled] = useState<boolean>(() => isStandalonePwa());
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    const sync = () => {
      setHasPrompt(Boolean(deferredPromptGlobal));
      setIsInstalled(isStandalonePwa());
    };
    promptListeners.add(sync);

    const mq = window.matchMedia?.('(display-mode: standalone)');
    const onMqChange = () => setIsInstalled(isStandalonePwa());
    mq?.addEventListener?.('change', onMqChange);

    const onInstalled = () => {
      setHasPrompt(false);
      setIsInstalled(true);
    };
    window.addEventListener('appinstalled', onInstalled);

    return () => {
      promptListeners.delete(sync);
      mq?.removeEventListener?.('change', onMqChange);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const install = useCallback(async (): Promise<'accepted' | 'dismissed' | 'manual'> => {
    if (!deferredPromptGlobal) return 'manual';
    setInstalling(true);
    try {
      await deferredPromptGlobal.prompt();
      const choice = await deferredPromptGlobal.userChoice;
      if (choice.outcome === 'accepted') {
        deferredPromptGlobal = null;
        setHasPrompt(false);
        setIsInstalled(true);
      }
      return choice.outcome;
    } catch {
      return 'manual';
    } finally {
      setInstalling(false);
    }
  }, []);

  return {
    canNativeInstall: hasPrompt && !isInstalled,
    isInstalled,
    isIOS: isIosDevice(),
    installing,
    install
  };
}

export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  return isOnline;
}
