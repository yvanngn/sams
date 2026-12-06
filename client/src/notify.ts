// Version 5.5 : notifications locales (« Votre sim rentre du travail »)
// Le temps s'arrête quand le jeu est fermé : les notifications arrivent quand le jeu tourne en arrière-plan.
const KEY = 'sams.notify';

export const notify = {
  get supported() {
    return typeof window !== 'undefined' && 'Notification' in window;
  },
  get enabled() {
    try {
      return this.supported && Notification.permission === 'granted' && localStorage.getItem(KEY) === '1';
    } catch {
      return false;
    }
  },
  async enable(): Promise<boolean> {
    if (!this.supported) return false;
    const p = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    try {
      localStorage.setItem(KEY, p === 'granted' ? '1' : '0');
    } catch {
      /* ignoré */
    }
    return p === 'granted';
  },
  disable() {
    try {
      localStorage.setItem(KEY, '0');
    } catch {
      /* ignoré */
    }
  },
  /** n'affiche une notification que si le jeu n'est pas à l'écran */
  async send(title: string, body: string, tag?: string) {
    if (!this.enabled || document.visibilityState === 'visible') return;
    const opts = { body, tag, icon: './icon-192.png', badge: './icon-192.png' };
    try {
      const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
      if (reg) await reg.showNotification(title, opts);
      else new Notification(title, opts);
    } catch {
      /* ignoré */
    }
  },
};
