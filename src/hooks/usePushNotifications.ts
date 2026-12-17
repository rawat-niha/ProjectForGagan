import { useCallback, useEffect, useState } from 'react';

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function usePushNotifications(unlocked: boolean) {
  const [supported, setSupported] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission>('default');
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    const isSupported =
      typeof window !== 'undefined' &&
      'serviceWorker' in navigator &&
      'PushManager' in window &&
      'Notification' in window;
    setSupported(isSupported);

    if (!isSupported) return;
    setPermission(Notification.permission);

    if (!unlocked) return;

    navigator.serviceWorker.ready
      .then((reg) => reg.pushManager.getSubscription())
      .then((sub) => {
        setSubscribed(Boolean(sub));
      })
      .catch(() => {
        // Ignore service worker check failures in restricted contexts
      });
  }, [unlocked]);

  const enablePush = useCallback(async () => {
    if (!supported) {
      setFeedback('Push notifications require a modern browser or installed home-screen app.');
      return;
    }

    setBusy(true);
    setFeedback(null);

    try {
      const perm = await Notification.requestPermission();
      setPermission(perm);

      if (perm !== 'granted') {
        setFeedback('Notification permission was declined. You can enable it in browser settings.');
        return;
      }

      const keyResp = await fetch('/api/push/vapid-public-key', { credentials: 'include' });
      const keyData = (await keyResp.json()) as { publicKey?: string };
      if (!keyResp.ok || !keyData.publicKey) {
        throw new Error('Could not retrieve push key.');
      }

      const registration = await navigator.serviceWorker.ready;
      const existing = await registration.pushManager.getSubscription();
      const subscription =
        existing ||
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(keyData.publicKey),
        }));

      const deviceLabel = /iphone|ipad/i.test(navigator.userAgent)
        ? 'iPhone / iPad'
        : /android/i.test(navigator.userAgent)
          ? 'Android'
          : 'Desktop Browser';

      const saveResp = await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ subscription, deviceLabel }),
      });

      if (!saveResp.ok) {
        throw new Error('Could not save push subscription.');
      }

      setSubscribed(true);
      setFeedback('Push alerts enabled on this device.');
    } catch (err: unknown) {
      setFeedback(
        err instanceof Error ? err.message : 'Unable to enable push alerts in this browser.',
      );
    } finally {
      setBusy(false);
    }
  }, [supported]);

  const disablePush = useCallback(async () => {
    if (!supported) return;
    setBusy(true);
    setFeedback(null);
    try {
      const registration = await navigator.serviceWorker.ready;
      const sub = await registration.pushManager.getSubscription();
      if (sub) {
        await fetch('/api/push/subscribe', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ endpoint: sub.endpoint }),
        });
        await sub.unsubscribe();
      }
      setSubscribed(false);
      setFeedback('Push alerts turned off for this device.');
    } catch {
      setFeedback('Could not disable push alerts right now.');
    } finally {
      setBusy(false);
    }
  }, [supported]);

  return {
    supported,
    permission,
    subscribed,
    busy,
    feedback,
    enablePush,
    disablePush,
  };
}
