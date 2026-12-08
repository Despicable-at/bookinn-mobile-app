import { Platform } from 'react-native';
import * as Device from 'expo-device';
import * as SecureStore from 'expo-secure-store';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { bookinnApi, isBackendMode } from './api';

const EXPO_PUSH_TOKEN_KEY = 'bookinn.expo-push-token';
let registeredExpoPushToken: string | null = null;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    // Foreground notifications are rendered by BookInn's branded top toast.
    // Background/terminated notifications continue to use native OS banners.
    shouldShowAlert: false,
    shouldPlaySound: false,
    shouldSetBadge: true,
    shouldShowBanner: false,
    shouldShowList: false,
  }),
});

async function prepareAndroidChannels(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('bookinn-messages', {
    name: 'Messages',
    description: 'New messages from guests and property hosts',
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 170, 90, 170],
    lightColor: '#25B978',
    sound: 'default',
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
  });
  await Notifications.setNotificationChannelAsync('bookinn-updates', {
    name: 'Booking updates',
    description: 'Booking confirmations, payment and stay updates',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 130, 70, 130],
    lightColor: '#25B978',
    sound: 'default',
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
  });
}

export async function registerForBookInnPush(): Promise<string | null> {
  if (process.env.EXPO_PUBLIC_ENABLE_PUSH !== 'true' || !isBackendMode() || !Device.isDevice) return null;

  await prepareAndroidChannels();
  const currentPermissions = await Notifications.getPermissionsAsync();
  let permissionStatus = currentPermissions.status;
  if (permissionStatus !== 'granted') {
    permissionStatus = (await Notifications.requestPermissionsAsync()).status;
  }
  if (permissionStatus !== 'granted') return null;

  const projectId = Constants.easConfig?.projectId || Constants.expoConfig?.extra?.eas?.projectId;
  if (!projectId) {
    if (__DEV__) console.warn('[BookInn] EAS projectId is not configured; push registration skipped.');
    return null;
  }

  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  await bookinnApi.account.registerPushDevice({
    expoPushToken: token,
    platform: Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web',
    deviceName: Device.deviceName || undefined,
  });
  await SecureStore.setItemAsync(EXPO_PUSH_TOKEN_KEY, token);
  registeredExpoPushToken = token;
  return token;
}

export async function unregisterBookInnPush(): Promise<void> {
  const token = registeredExpoPushToken || await SecureStore.getItemAsync(EXPO_PUSH_TOKEN_KEY);
  if (!token || !isBackendMode()) return;
  // Only remove the local token after the API confirms deactivation. If the
  // device is offline, retain it so a later sign-out can retry.
  await bookinnApi.account.unregisterPushDevice(token);
  registeredExpoPushToken = null;
  await SecureStore.deleteItemAsync(EXPO_PUSH_TOKEN_KEY);
}

export function addBookInnNotificationResponseListener(
  listener: (data: Record<string, unknown>) => void,
): Notifications.EventSubscription {
  return Notifications.addNotificationResponseReceivedListener((response) => {
    const data = response.notification.request.content.data;
    listener(data && typeof data === 'object' ? data as Record<string, unknown> : {});
  });
}

export async function getLastBookInnNotificationResponse(): Promise<Record<string, unknown> | null> {
  const response = await Notifications.getLastNotificationResponseAsync();
  if (!response) return null;
  try { await Notifications.clearLastNotificationResponseAsync(); } catch { /* Older native clients may not implement the clear method. */ }
  const data = response.notification.request.content.data;
  return data && typeof data === 'object' ? data as Record<string, unknown> : {};
}


export type BookInnForegroundNotification = {
  title: string | null;
  body: string | null;
  data: Record<string, unknown>;
};

/** Listen for a push received while the app is active. */
export function addBookInnForegroundNotificationListener(
  listener: (notification: BookInnForegroundNotification) => void,
): Notifications.EventSubscription {
  return Notifications.addNotificationReceivedListener((notification) => {
    const content = notification.request.content;
    const data = content.data;
    listener({
      title: content.title ?? null,
      body: content.body ?? null,
      data: data && typeof data === 'object' ? data as Record<string, unknown> : {},
    });
  });
}
