import { Platform } from 'react-native';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { bookinnApi, isBackendMode } from './api';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export async function registerForBookInnPush(): Promise<void> {
  if (process.env.EXPO_PUBLIC_ENABLE_PUSH !== 'true' || !isBackendMode() || !Device.isDevice) return;
  const current = await Notifications.getPermissionsAsync();
  let status = current.status;
  if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== 'granted') return;
  const projectId = Constants.easConfig?.projectId || Constants.expoConfig?.extra?.eas?.projectId;
  if (!projectId) {
    console.warn('[BookInn] EAS projectId is not configured; push registration skipped.');
    return;
  }
  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  await bookinnApi.account.registerPushDevice({
    expoPushToken: token,
    platform: Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web',
    deviceName: Device.deviceName || undefined,
  });
}
