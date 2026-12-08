import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { theme } from '../theme';
import { AppText } from './UI';
import { AppToast, subscribeToAppToasts } from '../services/toast';

type ToastPalette = {
  icon: keyof typeof Ionicons.glyphMap;
  iconColor: string;
  iconBackground: string;
  accent: string;
};

const palettes: Record<AppToast['kind'], ToastPalette> = {
  success: {
    icon: 'checkmark-circle',
    iconColor: '#208B5C',
    iconBackground: '#E7F8EF',
    accent: '#25B978',
  },
  info: {
    icon: 'notifications',
    iconColor: '#238A63',
    iconBackground: '#E8F8F0',
    accent: '#35C58A',
  },
  warning: {
    icon: 'alert-circle',
    iconColor: '#A87512',
    iconBackground: '#FFF5DC',
    accent: '#E6B343',
  },
  error: {
    icon: 'close-circle',
    iconColor: '#C64F55',
    iconBackground: '#FDECEE',
    accent: '#E36B72',
  },
};

export function ToastBannerHost() {
  const insets = useSafeAreaInsets();
  const [queue, setQueue] = useState<AppToast[]>([]);
  const active = queue[0] || null;
  const translateY = useRef(new Animated.Value(-130)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const progress = useRef(new Animated.Value(1)).current;
  const dismissing = useRef(false);

  useEffect(() => subscribeToAppToasts((toast) => {
    setQueue((current) => {
      // Keep the visible toast and at most two waiting to avoid a long queue
      // when multiple updates arrive together (for example, after reconnect).
      const next = [...current, toast];
      return next.length > 3 ? [next[0], next[next.length - 2], next[next.length - 1]] : next;
    });
  }), []);

  const dismiss = useCallback(() => {
    if (dismissing.current) return;
    dismissing.current = true;
    Animated.parallel([
      Animated.timing(translateY, { toValue: -115, duration: 190, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 0, duration: 160, useNativeDriver: true }),
    ]).start(({ finished }) => {
      if (finished) setQueue((current) => current.slice(1));
      dismissing.current = false;
    });
  }, [opacity, translateY]);

  useEffect(() => {
    if (!active) return undefined;
    dismissing.current = false;
    translateY.setValue(-130);
    opacity.setValue(0);
    progress.setValue(1);

    Animated.parallel([
      Animated.spring(translateY, {
        toValue: 0,
        speed: 19,
        bounciness: 5,
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: 190,
        useNativeDriver: true,
      }),
      Animated.timing(progress, {
        toValue: 0,
        duration: active.durationMs,
        useNativeDriver: false,
      }),
    ]).start();

    const timer = setTimeout(dismiss, active.durationMs);
    return () => clearTimeout(timer);
  }, [active?.id, active?.durationMs, dismiss, opacity, progress, translateY]);

  if (!active) return null;
  const palette = palettes[active.kind];

  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      <Animated.View
        pointerEvents="box-none"
        style={[
          styles.position,
          { top: Math.max(insets.top, 8) + 8, opacity, transform: [{ translateY }] },
        ]}
      >
        <Pressable
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          accessibilityLabel={`${active.title}. ${active.message}`}
          onPress={() => {
            active.onPress?.();
            dismiss();
          }}
          style={styles.card}
        >
          <View style={[styles.accent, { backgroundColor: palette.accent }]} />
          <View style={[styles.iconWrap, { backgroundColor: palette.iconBackground }]}>
            <Ionicons name={palette.icon} size={22} color={palette.iconColor} />
          </View>
          <View style={styles.copy}>
            <AppText size={13} weight="800" color={theme.colors.ink} numberOfLines={1}>
              {active.title}
            </AppText>
            <AppText size={12} weight="500" color={theme.colors.inkSoft} numberOfLines={2} style={styles.message}>
              {active.message}
            </AppText>
          </View>
          <Pressable
            onPress={dismiss}
            accessibilityRole="button"
            accessibilityLabel="Dismiss notification"
            hitSlop={10}
            style={styles.close}
          >
            <Ionicons name="close" size={17} color={theme.colors.muted} />
          </Pressable>
          <View style={styles.progressTrack}>
            <Animated.View
              style={[
                styles.progressFill,
                { backgroundColor: palette.accent, transform: [{ scaleX: progress }] },
              ]}
            />
          </View>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  position: {
    position: 'absolute',
    left: 14,
    right: 14,
    alignItems: 'center',
    zIndex: 10000,
    elevation: 10000,
  },
  card: {
    width: '100%',
    maxWidth: 620,
    minHeight: 72,
    paddingVertical: 12,
    paddingLeft: 14,
    paddingRight: 34,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E8EEE9',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    overflow: 'hidden',
    shadowColor: '#1C3528',
    shadowOffset: { width: 0, height: 7 },
    shadowOpacity: 0.15,
    shadowRadius: 17,
    elevation: 12,
  },
  accent: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: 4,
  },
  iconWrap: {
    width: 39,
    height: 39,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  message: { lineHeight: 16 },
  close: {
    position: 'absolute',
    top: 9,
    right: 9,
    width: 21,
    height: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressTrack: {
    position: 'absolute',
    left: 4,
    right: 0,
    bottom: 0,
    height: 2,
    backgroundColor: '#F2F5F3',
  },
  progressFill: { height: 2, width: '100%', transformOrigin: 'left' as any },
});
