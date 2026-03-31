import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { AuthService } from './auth';

let lastSyncedToken: string | null = null;

export async function syncPushToken(): Promise<void> {
  try {
    const existing = await Notifications.getPermissionsAsync();
    let permissionStatus = existing.status;
    if (permissionStatus !== 'granted') {
      const requested = await Notifications.requestPermissionsAsync();
      permissionStatus = requested.status;
    }
    if (permissionStatus !== 'granted') {
      return;
    }

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'default',
        importance: Notifications.AndroidImportance.MAX,
      });
    }

    const devicePushToken = await Notifications.getDevicePushTokenAsync();
    const token = typeof devicePushToken.data === 'string' ? devicePushToken.data.trim() : '';
    if (!token || token === lastSyncedToken) {
      return;
    }

    const response = await AuthService.apiRequest('/api/me', {
      method: 'PATCH',
      body: JSON.stringify({ fcmToken: token }),
    });
    if (response.status === 404) {
      // Profile is not created yet; token sync will retry later.
      return;
    }
    if (!response.ok) {
      throw new Error('push token sync failed');
    }

    lastSyncedToken = token;
  } catch (error) {
    console.warn('[Push] token sync failed:', error);
  }
}

export function clearPushTokenCache(): void {
  lastSyncedToken = null;
}
