import React, { useEffect, useRef } from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  ImageBackground,
  ImageSourcePropType,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { theme } from '../theme';
import type { Property, ScreenName } from '../types';

export const propertyImages: ImageSourcePropType[] = [
  require('../../assets/images/property-main.jpg'),
  require('../../assets/images/property-room.jpg'),
];

export function propertyImageSource(property: Property, index = 0): ImageSourcePropType {
  const uri = property.photos?.[index];
  if (uri) return { uri };
  return propertyImages[property.image] ?? propertyImages[0];
}

export function ScreenShell({
  children,
  scroll = true,
  bottom = false,
  contentStyle,
  background = theme.colors.background,
  showPattern = true,
}: {
  children: React.ReactNode;
  scroll?: boolean;
  bottom?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  background?: string;
  showPattern?: boolean;
}) {
  const { width } = useWindowDimensions();
  const horizontalPadding = width < 370 ? 14 : width > 720 ? 28 : 18;
  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: background }]} edges={['top', 'left', 'right']}>
      {showPattern && (
      <ImageBackground source={require('../../assets/images/background_pattern.png')} resizeMode="cover" style={StyleSheet.absoluteFill} imageStyle={{ opacity: 0.41 }} />
      )}
      {scroll ? (
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[styles.content, { paddingHorizontal: horizontalPadding, width: '100%', maxWidth: 720, alignSelf: 'center' }, bottom && styles.bottomContent, contentStyle]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.flex, styles.content, { paddingHorizontal: horizontalPadding, width: '100%', maxWidth: 720, alignSelf: 'center' }, contentStyle]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

export function AppText({
  children,
  size = 14,
  color = theme.colors.ink,
  weight = '400',
  style,
  numberOfLines,
  center = false,
}: {
  children: React.ReactNode;
  size?: number;
  color?: string;
  weight?: '400' | '500' | '600' | '700' | '800';
  style?: any;
  numberOfLines?: number;
  center?: boolean;
}) {
  return (
    <Text
      numberOfLines={numberOfLines}
      style={[{ color, fontSize: size, fontWeight: weight, textAlign: center ? 'center' : 'left', lineHeight: size * 1.42 }, style]}
    >
      {children}
    </Text>
  );
}

export function TopBar({
  title,
  onBack,
  right,
  titleStyle,
}: {
  title: string;
  onBack?: () => void;
  right?: React.ReactNode;
  titleStyle?: StyleProp<TextStyle>;
}) {
  return (
    <View style={styles.topBar}>
      {onBack ? (
        <Pressable onPress={onBack} hitSlop={10} style={styles.backButton} accessibilityRole="button" accessibilityLabel="Go back">
          <Ionicons name="chevron-back" size={23} color={theme.colors.ink} />
        </Pressable>
      ) : <View style={styles.backButton} />}
      <AppText size={25} weight="700" style={[styles.topBarTitle, titleStyle]}>{title}</AppText>
      <View style={styles.topBarRight}>{right}</View>
    </View>
  );
}

export function PrimaryButton({
  title,
  onPress,
  secondary = false,
  outline = false,
  disabled = false,
  loading = false,
  icon,
  style,
}: {
  title: string;
  onPress: () => void;
  secondary?: boolean;
  outline?: boolean;
  disabled?: boolean;
  loading?: boolean;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const backgroundColor = outline ? 'transparent' : secondary ? theme.colors.primaryPale : theme.colors.primary;
  const color = outline ? theme.colors.primaryDark : secondary ? theme.colors.primaryDark : '#FFFFFF';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      style={({ pressed }) => [styles.button, { backgroundColor, borderColor: outline ? theme.colors.primary : 'transparent', borderWidth: outline ? 1 : 0, opacity: disabled ? 0.48 : pressed ? 0.84 : 1 }, style]}
    >
      {loading ? <ActivityIndicator color={color} /> : <>
        {icon}
        <AppText size={14} weight="700" color={color} style={{ fontFamily: 'CeraPro-Medium' }}>{title}</AppText>
      </>}
    </Pressable>
  );
}

export function InputField({
  label,
  icon,
  right,
  containerStyle,
  ...props
}: TextInputProps & {
  label?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  right?: React.ReactNode;
  containerStyle?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.fieldWrap, containerStyle]}>
      {label ? <AppText size={12} weight="600" color={theme.colors.inkSoft} style={styles.fieldLabel}>{label}</AppText> : null}
      <View style={styles.inputBox}>
        {icon ? <Ionicons name={icon} size={18} color={theme.colors.muted} style={{ marginRight: 10 }} /> : null}
        <TextInput
          placeholderTextColor="#A6AEAA"
          style={styles.input}
          autoCapitalize="none"
          {...props}
        />
        {right}
      </View>
    </View>
  );
}

export function Chip({
  label,
  active = false,
  onPress,
  color,
}: {
  label: string;
  active?: boolean;
  onPress?: () => void;
  color?: string;
}) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, active && styles.chipActive, color ? { borderColor: color, backgroundColor: `${color}15` } : null]}>
      <AppText size={12} weight={active ? '700' : '500'} color={active ? theme.colors.primaryDark : theme.colors.inkSoft} style={active ? styles.chipActiveText : undefined}>{label}</AppText>
    </Pressable>
  );
}

export function SectionHeading({
  title,
  action,
  onAction,
  style,
  titleStyle,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
  style?: StyleProp<ViewStyle>;
  titleStyle?: StyleProp<TextStyle>;
}) {
  return (
    <View style={[styles.sectionHeading, style]}>
      <AppText size={17} weight="700" style={titleStyle}>{title}</AppText>
      {action ? <Pressable onPress={onAction}><AppText size={12} weight="700" color={theme.colors.primaryDark}>{action}</AppText></Pressable> : null}
    </View>
  );
}

export function PropertyCard({
  property,
  onPress,
  horizontal = true,
  saved = false,
  onSave,
}: {
  property: Property;
  onPress: () => void;
  horizontal?: boolean;
  saved?: boolean;
  onSave?: () => void;
}) {
  const { width } = useWindowDimensions();
  const cardWidth = horizontal ? Math.min(width * 0.72, 300) : '100%';
  return (
    <Pressable onPress={onPress} style={[styles.propertyCard, horizontal ? { width: cardWidth as number } : styles.fullCard]}>
      <View style={styles.propertyImageWrap}>
        <Image source={property.photos?.[0] ? { uri: property.photos[0] } : propertyImageSource(property)} style={styles.propertyImage} resizeMode="cover" />
        {property.featured ? <View style={styles.popularTag}><AppText size={10} weight="700" color="#FFFFFF">Popular</AppText></View> : null}
        <Pressable onPress={(event) => { event.stopPropagation(); onSave?.(); }} style={styles.saveButton} hitSlop={6} accessibilityLabel={saved ? 'Remove bookmark' : 'Save property'}>
          <Ionicons name={saved ? 'bookmark' : 'bookmark-outline'} size={18} color={saved ? theme.colors.primaryDark : theme.colors.ink} />
        </Pressable>
      </View>
      <View style={styles.propertyInfo}>
        <View style={styles.propertyTitleLine}>
          <AppText size={14} weight="700" numberOfLines={1} style={{ flex: 1 }}>{property.name}</AppText>
          <AppText size={14} weight="800" color={theme.colors.primaryDark}>From ₵{(property.roomTypes?.[0]?.price ?? property.price).toLocaleString()}<AppText size={10} color={theme.colors.muted} weight="500">/{property.roomTypes?.[0]?.pricePeriod === 'year' ? 'year' : 'day'}</AppText></AppText>
        </View>
        <AppText size={11} color={theme.colors.muted}>{property.area}</AppText>
        <View style={styles.propertyMetaRow}>
          <View style={styles.metaItem}><Ionicons name="star" size={12} color={theme.colors.yellow} /><AppText size={10} weight="600">{property.rating} ({property.reviews})</AppText></View>
          <View style={styles.metaItem}><Ionicons name="bed-outline" size={12} color={theme.colors.primaryDark} /><AppText size={10}>{property.rooms} rooms</AppText></View>
          <View style={styles.metaItem}><Ionicons name="water-outline" size={12} color={theme.colors.primaryDark} /><AppText size={10}>{property.baths} baths</AppText></View>
        </View>
      </View>
    </Pressable>
  );
}

function SkeletonBlock({ style }: { style?: StyleProp<ViewStyle> }) {
  const opacity = useRef(new Animated.Value(0.48)).current;
  useEffect(() => {
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(opacity, { toValue: 0.86, duration: 760, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 0.48, duration: 760, useNativeDriver: true }),
    ]));
    animation.start();
    return () => animation.stop();
  }, [opacity]);
  return <Animated.View style={[{ backgroundColor: '#E7EEEA', opacity, borderRadius: 8 }, style]} />;
}

export function PropertyCardSkeleton({ horizontal = true }: { horizontal?: boolean }) {
  return (
    <View style={[styles.propertyCard, horizontal ? { width: 270 } : styles.fullCard, { padding: 8 }]} accessibilityLabel="Loading property">
      <SkeletonBlock style={{ height: 142, width: '100%', borderRadius: 13 }} />
      <View style={{ paddingHorizontal: 5, paddingTop: 10, gap: 9 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
          <SkeletonBlock style={{ height: 14, flex: 1 }} />
          <SkeletonBlock style={{ height: 14, width: 76 }} />
        </View>
        <SkeletonBlock style={{ height: 10, width: '42%' }} />
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <SkeletonBlock style={{ height: 9, width: 52 }} />
          <SkeletonBlock style={{ height: 9, width: 55 }} />
          <SkeletonBlock style={{ height: 9, width: 48 }} />
        </View>
      </View>
    </View>
  );
}

export function MessageRowSkeleton() {
  return (
    <View style={{ minHeight: 66, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: '#FFFFFF', borderRadius: 14, marginBottom: 9 }} accessibilityLabel="Loading conversation">
      <SkeletonBlock style={{ width: 44, height: 44, borderRadius: 22 }} />
      <View style={{ flex: 1, gap: 8 }}>
        <SkeletonBlock style={{ height: 12, width: '45%' }} />
        <SkeletonBlock style={{ height: 10, width: '78%' }} />
      </View>
      <SkeletonBlock style={{ height: 9, width: 35 }} />
    </View>
  );
}

export function BottomTabs({
  active,
  navigate,
}: {
  active: 'home' | 'bookmarks' | 'bookings' | 'profile' | 'dashboard';
  navigate: (screen: ScreenName) => void;
}) {
  const insets = useSafeAreaInsets();
  const tabs: { key: typeof active; label: string; icon: keyof typeof Ionicons.glyphMap; screen: ScreenName }[] = [
    { key: 'home', label: 'Home', icon: 'home-outline', screen: 'home' },
    { key: 'bookmarks', label: 'Saved', icon: 'bookmark-outline', screen: 'bookmarks' },
    { key: 'bookings', label: 'Bookings', icon: 'calendar-outline', screen: 'guestBookings' },
    { key: 'profile', label: 'Profile', icon: 'person-outline', screen: 'profile' },
  ];
  return (
    <View style={[styles.bottomTabs, { height: 68 + insets.bottom, paddingBottom: Math.max(5, insets.bottom) }]}>
      {tabs.map((tab) => {
        const selected = active === tab.key;
        return (
          <Pressable key={tab.key} onPress={() => navigate(tab.screen)} style={styles.tabItem}>
            <Ionicons name={tab.icon} size={21} color={selected ? theme.colors.primaryDark : theme.colors.muted} />
            <AppText size={10} weight={selected ? '700' : '500'} color={selected ? theme.colors.primaryDark : theme.colors.muted}>{tab.label}</AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

export function SurfaceCard({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.surfaceCard, style]}>{children}</View>;
}

export function Divider() {
  return <View style={styles.divider} />;
}

export function StatCard({ label, value, icon, change }: { label: string; value: string; icon: keyof typeof MaterialCommunityIcons.glyphMap; change?: string }) {
  return (
    <View style={styles.statCard}>
      <View style={styles.statIcon}><MaterialCommunityIcons name={icon} size={18} color={theme.colors.primaryDark} /></View>
      <AppText size={11} color={theme.colors.muted}>{label}</AppText>
      <AppText size={22} weight="800">{value}</AppText>
      {change ? <AppText size={10} color={theme.colors.primaryDark} weight="600">{change}</AppText> : null}
    </View>
  );
}

export function PageFooterSpace() {
  return <View style={{ height: 100 }} />;
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  content: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 24 },
  bottomContent: { paddingBottom: 108 },
  topBar: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 },
  backButton: { width: 38, height: 38, alignItems: 'flex-start', justifyContent: 'center' },
  topBarTitle: { flex: 1, textAlign: 'left', marginLeft: 10, },
  topBarRight: { width: 38, alignItems: 'flex-end', justifyContent: 'center' },
  button: { minHeight: 48, borderRadius: 13, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 18 },
  fieldWrap: { gap: 7, marginBottom: 14 },
  fieldLabel: { marginLeft: 2 },
  inputBox: { minHeight: 58, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: theme.colors.border, borderRadius: 12, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center' },
  input: { flex: 1, color: theme.colors.ink, fontSize: 14, paddingVertical: 11, minWidth: 0 },
  chip: { borderRadius: 15, paddingHorizontal: 14, paddingVertical: 9, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: '#FFFFFF' },
  chipActive: { backgroundColor: "#EE7881", },
  chipActiveText: { color: '#FFFFFF' },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 20, marginBottom: 12 },
  propertyCard: { backgroundColor: '#FFFFFF', borderRadius: 18, padding: 8, marginRight: 12, ...theme.shadow },
  fullCard: { width: '100%', marginRight: 0, marginBottom: 12 },
  propertyImageWrap: { height: 142, borderRadius: 13, overflow: 'hidden', position: 'relative' },
  propertyImage: { width: '100%', height: '100%' },
  popularTag: { position: 'absolute', top: 9, right: 9, backgroundColor: theme.colors.primaryDark, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 7 },
  saveButton: { position: 'absolute', bottom: 9, right: 9, backgroundColor: 'rgba(255,255,255,0.94)', width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  propertyInfo: { paddingHorizontal: 5, paddingTop: 10, paddingBottom: 4, gap: 5 },
  propertyTitleLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  propertyMetaRow: { flexDirection: 'row', gap: 10, flexWrap: 'wrap', marginTop: 3 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  bottomTabs: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 68, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: theme.colors.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingBottom: 5 },
  tabItem: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4 },
  surfaceCard: { backgroundColor: '#FFFFFF', borderRadius: 17, padding: 15, borderWidth: 1, borderColor: '#EFF2F0', ...theme.shadow },
  divider: { height: 1, backgroundColor: theme.colors.border, marginVertical: 12 },
  statCard: { flex: 1, backgroundColor: '#FFFFFF', borderRadius: 16, padding: 13, minWidth: 130, gap: 5, ...theme.shadow },
  statIcon: { backgroundColor: theme.colors.primaryPale, width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
});
