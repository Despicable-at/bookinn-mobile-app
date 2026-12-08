import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Image,
  Modal,
  Pressable,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { theme } from '../theme';
import { properties } from '../data';
import type { HostApplication, HostApplicationStatus, Property, RoomPricePeriod, RoomType, ScreenName, UserRole } from '../types';
import { ApiClientError, bookinnApi, isBackendMode } from '../services/api';
import { userFacingError } from '../errorMessages';
import { showAppToast } from '../services/toast';
import {
  AppText,
  Chip,
  MessageRowSkeleton,
  Divider,
  InputField,
  PageFooterSpace,
  PrimaryButton,
  ScreenShell,
  SectionHeading,
  StatCard,
  SurfaceCard,
  TopBar,
  propertyImages,
  propertyImageSource,
} from '../components/UI';

export type HostProps = {
  navigate: (screen: ScreenName) => void;
  goBack: () => void;
  currentRole: UserRole;
  currentUserId?: string;
  userName: string;
  userEmail?: string;
  onSetRole?: (role: UserRole) => void;
  availableProperties?: Property[];
  hostAvailableProperties?: Property[];
  remoteBookings?: Array<Record<string, unknown>>;
  remoteNotifications?: Array<Record<string, unknown>>;
  onCreateListing?: (property: Property) => void | Promise<void>;
  onUpdateListing?: (property: Property) => void | Promise<void>;
  editingProperty?: Property | null;
  onEditListing?: (property: Property) => void;
  onNewListing?: () => void;
  onSignOut?: () => void | Promise<void>;
  hostApplications?: HostApplication[];
  onResolveHostApplication?: (id: string, status: HostApplicationStatus) => void;
  initialConversationId?: string | null;
  onInitialConversationHandled?: () => void;
};

export function HostDashboardScreen({ navigate, currentRole, userName, hostApplications, availableProperties, onNewListing }: HostProps) {
  const isAdmin = currentRole === 'admin';
  const [period, setPeriod] = useState('Monthly');
  const [hostOverview, setHostOverview] = useState<any>(null);
  useEffect(() => { if (!isAdmin && isBackendMode()) void bookinnApi.host.overview(period === 'Weekly' ? 'week' : 'month').then((result: any) => setHostOverview(result.overview)).catch((error) => { showAppToast({ title: 'Dashboard update unavailable', message: userFacingError(error, 'We could not refresh your dashboard. Please try again.'), kind: 'error' }); if (__DEV__) console.warn('[BookInn] Host overview unavailable:', error); }); }, [isAdmin, period]);
  const timeline = hostOverview?.timeline || [];
  const timelineMax = Math.max(1, ...timeline.map((item: any) => Number(item.gross_revenue || 0)));
  const chartBars = timeline.length ? timeline.map((item: any) => Math.max(7, Math.round(Number(item.gross_revenue || 0) / timelineMax * 100))) : isBackendMode() ? [0, 0, 0, 0, 0, 0] : [38, 56, 43, 72, 54, 85, 68, 96, 77, 89, 72, 100];
  const activityItems = hostOverview
    ? (hostOverview.recentBookings || []).slice(0, 4).map((row: any) => ({
        title: row.status === 'confirmed' ? 'Booking confirmed' : row.status === 'cancelled' ? 'Booking cancelled' : row.status === 'completed' ? 'Stay completed' : 'New booking',
        detail: `${row.guest_name} · ${new Date(row.created_at).toLocaleString()}`,
        status: String(row.status).replaceAll('_', ' '),
        tint: row.status === 'cancelled' ? '#FDEBEC' : theme.colors.primaryPale,
        property: row.property_name,
      }))
    : (isBackendMode() ? [] : [
        { title: 'Aoidana Listing', detail: '12:33pm', status: 'New Listing', tint: theme.colors.primaryPale, property: 'Zolindia Vine' },
        { title: 'Payment Received', detail: '11:20am', status: 'Booking', tint: '#FFF2D2', property: 'Zolindia Vine' },
      ]);
  const [menuOpen, setMenuOpen] = useState(false);
  const { width } = useWindowDimensions();
  const drawerWidth = Math.min(width * 0.70, 285);
  const drawerX = useRef(new Animated.Value(-drawerWidth)).current;
  useEffect(() => {
    Animated.timing(drawerX, { toValue: menuOpen ? 0 : -drawerWidth, duration: 250, useNativeDriver: true }).start();
  }, [menuOpen, drawerWidth, drawerX]);
  const drawerItems: { label: string; icon: keyof typeof Ionicons.glyphMap; screen: ScreenName }[] = [
    { label: 'Dashboard', icon: 'grid-outline', screen: 'hostDashboard' },
    { label: 'Insights', icon: 'bulb-outline', screen: 'hostInsights' },
    { label: 'My listings', icon: 'home-outline', screen: 'hostListings' },
    { label: 'Messages', icon: 'mail-outline', screen: 'messages' },
  ];
  if (isAdmin) return <AdminPlatformDashboardScreen navigate={navigate} userName={userName} hostApplications={hostApplications} availableProperties={availableProperties} />;
  const openDrawerItem = (destination: ScreenName) => { setMenuOpen(false); navigate(destination); };
  return (
    <ScreenShell bottom>
      <View style={styles.dashHeader}>
        <Pressable style={styles.menuBtn} onPress={() => setMenuOpen(true)} accessibilityRole="button" accessibilityLabel="Open navigation menu"><Ionicons name="menu-outline" size={24} color={theme.colors.ink} /></Pressable>
        <View style={{ flex: 1}}><AppText size={17} weight="800" style={{ fontFamily: 'CeraPro-Medium' }}>Dashboard</AppText></View>
        <Pressable style={styles.notificationButton} onPress={() => navigate('messages')} accessibilityLabel="Messages"><Ionicons name="notifications-outline" size={20} />{Number(hostOverview?.unreadMessages || 0) > 0 ? <View style={styles.notificationBadge}><AppText size={8} weight="800" color="#FFFFFF">{Number(hostOverview.unreadMessages) > 99 ? '99+' : hostOverview.unreadMessages}</AppText></View> : null}</Pressable>
      </View>
      <View style={styles.welcomeLine}><View><AppText size={24} color={theme.colors.ink} style={{ fontFamily: 'CeraPro-Medium' }}>Welcome {userName}!</AppText></View><View style={styles.hostAvatar}><AppText size={13} weight="800" color="#FFFFFF">{userName.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase()}</AppText></View></View>
      <View style={styles.statsGrid}>
        <StatCard label="Units" value={hostOverview ? String(hostOverview.properties?.units_available || 0) : (isBackendMode() ? '0' : '10')} icon="home-city-outline" change={hostOverview ? `${hostOverview.properties?.published || 0} published listings` : "Total units available"} />
        <StatCard label="Booking" value={hostOverview ? String(hostOverview.bookings?.total || 0) : (isBackendMode() ? '0' : '3')} icon="calendar-check-outline" change={hostOverview ? `${hostOverview.bookings?.upcoming || 0} upcoming` : "This month"} />
      </View>
      <SurfaceCard style={{ marginTop: 14 }}>
        <View style={styles.chartHeading}><View><AppText size={15} weight="700" style={{fontFamily: 'CeraPro-Medium'}}>Revenue Overview</AppText><AppText size={10} color={theme.colors.muted} style={{fontFamily: 'CeraPro-Medium'}}>Your earnings at a glance</AppText></View><Pressable style={styles.monthSelect} onPress={() => setPeriod(period === 'Monthly' ? 'Weekly' : 'Monthly')}><Ionicons name="calendar-outline" size={13} color={theme.colors.muted} /><AppText size={10} weight="600" style={{fontFamily: 'CeraPro-Medium'}}>{period}</AppText><Ionicons name="chevron-down" size={13} /></Pressable></View>
        <View style={styles.revenueRow}><AppText size={24} weight="800" color={theme.colors.primaryDark} style={{fontFamily: 'CeraPro-Medium'}}>₵{Number(hostOverview?.revenue?.net_revenue ?? (isBackendMode() ? 0 : 120400)).toLocaleString()}</AppText><AppText size={9} color={theme.colors.muted} style={{fontFamily: 'CeraPro-Medium'}}>host earnings after platform fees</AppText></View>
        <View style={styles.chartArea}>{chartBars.map((height: number, index: number) => <View key={`${period}-${index}`} style={styles.barGroup}><View style={[styles.bar, { height: `${height}%` }]} /><View style={[styles.barPale, { height: `${height * 0.62}%` }]} /></View>)}</View>
        <View style={styles.chartLegend}><View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: '#35413B' }]} /><AppText size={9} color={theme.colors.muted} style={{fontFamily: 'CeraPro-Medium'}}>Expenses</AppText></View><View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: theme.colors.primary }]} /><AppText size={9} color={theme.colors.muted} style={{fontFamily: 'CeraPro-Medium'}}>Income</AppText></View></View>
      </SurfaceCard>
      <SectionHeading title="Activities" action="View all" onAction={() => navigate('hostInsights')} titleStyle={{fontFamily: 'CeraPro-Medium'}}/>
      <View style={styles.activitiesFilter}><AppText size={10} color={theme.colors.muted} style={{fontFamily: 'CeraPro-Medium'}}>Recent property and booking events</AppText><Chip label="May" active /></View>
      {activityItems.map((item: any, index: number) => <SurfaceCard key={`${item.title}-${index}`} style={{ marginBottom: 10, padding: 12 }}><View style={styles.activityTitle}><View style={{ flex: 1 }}><AppText size={11} weight="700" style={{fontFamily: 'CeraPro-Medium'}}>{item.title}</AppText><AppText size={9} color={theme.colors.muted} style={{fontFamily: 'CeraPro-Medium'}} numberOfLines={1}>{item.detail}</AppText></View><View style={[styles.activityBadge, { backgroundColor: item.tint }]}><AppText size={9} weight="700" style={{fontFamily: 'CeraPro-Medium'}}>{item.status}</AppText></View></View><View style={[styles.activityProperty, { backgroundColor: item.tint }]}><AppText size={9} color={theme.colors.muted} style={{fontFamily: 'CeraPro-Medium'}}>Property</AppText><AppText size={10} weight="700" style={{fontFamily: 'CeraPro-Medium'}}>{item.property}</AppText></View></SurfaceCard>)}
      {hostOverview && !activityItems.length ? <AppText size={10} color={theme.colors.muted}>No recent bookings or activity yet.</AppText> : null}
      <PrimaryButton title="New Listing" icon={<Ionicons name="add" size={19} color="#FFFFFF" />} onPress={() => onNewListing ? onNewListing() : navigate('createListing')} style={{ marginTop: 8 }} />
      <PageFooterSpace />
      <Modal visible={menuOpen} transparent animationType="none" onRequestClose={() => setMenuOpen(false)}>
        <View style={styles.drawerModalRoot}>
          <Pressable style={styles.drawerScrim} onPress={() => setMenuOpen(false)} />
          <Animated.View style={[styles.drawerPanel, { width: drawerWidth, transform: [{ translateX: drawerX }] }]}>
            <View style={styles.drawerBrandRow}><Image source={require('../../assets/images/bookinn-logo.png')} style={styles.drawerLogo} resizeMode="contain" /><Pressable onPress={() => setMenuOpen(false)} hitSlop={12}><Ionicons name="close" size={24} color={theme.colors.ink} /></Pressable></View>
            <View style={styles.drawerPrimaryItems}>
              {drawerItems.map((item) => {
                const active = item.screen === 'hostDashboard';
                return <Pressable key={item.screen} onPress={() => openDrawerItem(item.screen)} style={[styles.drawerNavItem, active && styles.drawerNavItemActive]}><Ionicons name={item.icon} size={20} color={active ? '#FFFFFF' : theme.colors.primaryDark} /><AppText size={13} weight={active ? '700' : '600'} color={active ? '#FFFFFF' : theme.colors.inkSoft}>{item.label}</AppText></Pressable>;
              })}
            </View>
            <View style={styles.drawerBottomItems}>
              <Pressable onPress={() => openDrawerItem('help')} style={styles.drawerBottomItem}><Ionicons name="help-circle-outline" size={20} color="#9AA39E" /><AppText size={13} color="#87918B" weight="600">Help</AppText></Pressable>
              <Pressable onPress={() => openDrawerItem('hostProfile')} style={styles.drawerBottomItem}><Ionicons name="settings-outline" size={20} color="#9AA39E" /><AppText size={13} color="#87918B" weight="600">Settings</AppText></Pressable>
            </View>
          </Animated.View>
        </View>
      </Modal>
    </ScreenShell>
  );
}

export function AdminPlatformDashboardScreen({ navigate, userName, hostApplications = [], availableProperties = properties }: { navigate: (screen: ScreenName) => void; userName: string; hostApplications?: HostApplication[]; availableProperties?: Property[] }) {
  const [platformOverview, setPlatformOverview] = useState<any>(null);
  useEffect(() => { if (isBackendMode()) void bookinnApi.admin.overview().then((result: any) => setPlatformOverview(result.overview)).catch((error) => { showAppToast({ title: 'Admin overview unavailable', message: userFacingError(error, 'We could not refresh the administrator overview.'), kind: 'error' }); if (__DEV__) console.warn('[BookInn] Platform overview unavailable:', error); }); }, []);
  const metrics = platformOverview;
  const monthlyRows = metrics?.monthly || [];
  const latestMonth = monthlyRows[monthlyRows.length - 1];
  const monthlyRevenue = monthlyRows.map((item: any) => Number(item.platform_revenue || 0));
  const maxMonthlyRevenue = Math.max(1, ...monthlyRevenue);
  const platformBars = monthlyRows.length ? monthlyRevenue.map((value: number) => Math.max(5, Math.round(value / maxMonthlyRevenue * 100))) : isBackendMode() ? Array(12).fill(0) : [32, 46, 41, 63, 55, 74, 68, 85, 76, 92, 88, 100];
  return (
    <ScreenShell bottom>
      <View style={styles.dashHeader}><View style={{ flex: 1 }}><AppText size={17} weight="800" style={{fontFamily: 'CeraPro-Medium'}}>Platform dashboard</AppText><AppText size={10} color={theme.colors.muted} style={{fontFamily: 'CeraPro-Medium'}}>BookInn administration</AppText></View><View style={styles.hostAvatar}><AppText size={13} weight="800" color="#FFFFFF" style={{fontFamily: 'CeraPro-Medium'}}>{userName.slice(0, 1).toUpperCase()}</AppText></View></View>
      <View style={styles.welcomeLine}><View><AppText size={12} color={theme.colors.muted} style={{fontFamily: 'CeraPro-Medium'}}>Welcome back,</AppText><AppText size={20} weight="800" style={{fontFamily: 'CeraPro-Medium'}}>BookInn Admin</AppText></View><View style={styles.applicationCount}><AppText size={10} color={theme.colors.primaryDark} weight="800" style={{fontFamily: 'CeraPro-Medium'}}>Platform-wide</AppText></View></View>
      <View style={styles.statsGrid}>
        <StatCard label="Registered users" value={String(metrics?.users?.total ?? (isBackendMode() ? 0 : "1,240"))} icon="account-group-outline" change="Across the platform" />
        <StatCard label="Approved hosts" value={String(metrics?.users?.approved_hosts ?? (isBackendMode() ? 0 : 85 + hostApplications.filter((item) => item.status === 'Approved').length))} icon="account-check-outline" change="Operating businesses" />
        <StatCard label="Total bookings" value={String(metrics?.bookings?.total ?? (isBackendMode() ? 0 : "386"))} icon="calendar-check-outline" change="All properties" />
        <StatCard label="Active properties" value={String(metrics?.properties?.published ?? (isBackendMode() ? 0 : availableProperties.filter((item) => item.status !== 'Draft').length))} icon="home-city-outline" change="Across all hosts" />
      </View>
      <SurfaceCard style={{ marginTop: 14, padding: 13 }}>
        <View style={styles.chartHeading}><View><AppText size={14} weight="700" style={{fontFamily: 'CeraPro-Medium'}}>Platform revenue</AppText><AppText size={9} color={theme.colors.muted} style={{fontFamily: 'CeraPro-Medium'}}>Total BookInn service revenue</AppText></View><View style={styles.statusPill}><AppText size={9} color={theme.colors.primaryDark} weight="700" style={{fontFamily: 'CeraPro-Medium'}}>This month</AppText></View></View>
        <View style={styles.revenueRow}><AppText size={24} weight="800" color={theme.colors.primaryDark} style={{fontFamily: 'CeraPro-Medium'}}>₵{Number(latestMonth?.platform_revenue ?? metrics?.revenue?.platform_fees ?? (isBackendMode() ? 0 : 84200)).toLocaleString()}</AppText><AppText size={9} color={theme.colors.muted} style={{fontFamily: 'CeraPro-Medium'}}>current month platform fees</AppText></View>
        <View style={styles.chartArea}>{platformBars.map((height: number, index: number) => <View key={`platform-${index}`} style={styles.barGroup}><View style={[styles.bar, { height: `${height}%`, width: '78%' }]} /></View>)}</View>
      </SurfaceCard>
      <SectionHeading title="Administration" titleStyle={{fontFamily: 'CeraPro-Medium'}}/>
      <View style={styles.adminActions}>
        {[
          ['Host applications', 'adminApprovals', 'person-add-outline'],
          ['User accounts', 'adminUsers', 'people-outline'],
          ['All bookings', 'adminBookings', 'calendar-outline'],
        ].map(([label, route, icon]) => <Pressable key={route} style={styles.adminAction} onPress={() => navigate(route as ScreenName)}><Ionicons name={icon as keyof typeof Ionicons.glyphMap} size={20} color={theme.colors.primaryDark} /><AppText size={10} weight="700" center>{label}</AppText></Pressable>)}
      </View>
      <SurfaceCard style={{ marginTop: 14, padding: 13 }}><AppText size={13} weight="700" style={{fontFamily: 'CeraPro-Medium'}}>Host approval queue</AppText><AppText size={10} color={theme.colors.muted} style={{ marginTop: 4, fontFamily: 'CeraPro-Medium' }}>Review applications submitted on the BookInn website before an applicant is granted host access.</AppText><PrimaryButton title={`Review ${hostApplications.filter((item) => item.status === 'Pending').length} pending applications`} onPress={() => navigate('adminApprovals')} style={{ marginTop: 12 }} /></SurfaceCard>
      <PageFooterSpace />
    </ScreenShell>
  );
}

export function HostListingsScreen({ navigate, goBack, availableProperties, hostAvailableProperties, currentUserId, onEditListing, onNewListing }: HostProps) {
  const [filter, setFilter] = useState('All');
  const source = (hostAvailableProperties ?? availableProperties ?? properties).filter((property) => !currentUserId || property.hostId === currentUserId);
  const listings = source.map((property, index) => ({
    ...property,
    status: property.status ?? (index === 2 ? 'Draft' : 'Published'),
  })).filter((property) => filter === 'All' || property.status === filter);
  return (
    <ScreenShell bottom>
      <TopBar title="My listings" titleStyle={{ fontFamily: 'CeraPro-Medium'}} onBack={goBack} right={<Pressable onPress={() => onNewListing ? onNewListing() : navigate('createListing')}><Ionicons name="add-circle-outline" size={24} color={theme.colors.primaryDark} /></Pressable>} />
      <View style={styles.filterRow}>{['All', 'Published', 'Draft'].map((f) => <Chip key={f} label={f} active={filter === f} onPress={() => setFilter(f)} />)}</View>
      {listings.map((p) => <SurfaceCard key={p.id} style={{ padding: 10, marginBottom: 12 }}>
        <Image source={propertyImageSource(p)} style={styles.listingImage} />
        <View style={styles.listingLine}><View style={{ flex: 1 }}><AppText size={14} weight="700" style={{fontFamily: 'CeraPro-Medium'}}>{p.name}</AppText><AppText size={10} color={theme.colors.muted} style={{fontFamily: 'CeraPro-Medium'}}>{p.area}</AppText></View><View style={[styles.statusPill, { backgroundColor: p.status === 'Draft' ? '#FFF2D2' : theme.colors.primaryPale }]}><AppText size={10} weight="700" color={p.status === 'Draft' ? '#A97815' : theme.colors.primaryDark} style={{fontFamily: 'CeraPro-Medium'}}>{p.status}</AppText></View></View>
        <View style={styles.listingMeta}><AppText size={11} color={theme.colors.muted} style={{fontFamily: 'CeraPro-Medium'}}>From ₵{p.price.toLocaleString()}</AppText><AppText size={11} color={theme.colors.muted} style={{fontFamily: 'CeraPro-Medium'}}>· {p.roomTypes?.length ?? 0} room types</AppText><AppText size={11} color={theme.colors.muted} style={{fontFamily: 'CeraPro-Medium'}}>· {p.rooms} units</AppText></View>
        {p.roomTypes?.slice(0, 2).map((room: RoomType) => <View key={room.id} style={styles.roomMiniRow}><AppText size={10} weight="600" style={{ flex: 1, fontFamily: 'CeraPro-Medium' }}>{room.name}</AppText><AppText size={10} color={theme.colors.primaryDark} weight="700" style={{fontFamily: 'CeraPro-Medium'}}>₵{room.price.toLocaleString()} / {room.pricePeriod === 'year' ? 'year' : 'night'} · {room.availableUnits} units</AppText></View>)}
        <Divider />
        <View style={{ flexDirection: 'row', gap: 9 }}><PrimaryButton title="Edit listing" secondary onPress={() => onEditListing ? onEditListing(p) : navigate('createListing')} style={{ flex: 1, minHeight: 40 }} /><PrimaryButton title="View bookings" onPress={() => navigate('hostInsights')} style={{ flex: 1, minHeight: 40 }} /></View>
      </SurfaceCard>)}
      {!listings.length ? <SurfaceCard style={{ padding: 18 }}><AppText size={12} color={theme.colors.muted} style={{fontFamily: 'CeraPro-Medium'}}>There are no listings in this category yet.</AppText></SurfaceCard> : null}
      <PrimaryButton title="Add a property" onPress={() => onNewListing ? onNewListing() : navigate('createListing')} style={{ marginTop: 4 }} />
      <PageFooterSpace />
    </ScreenShell>
  );
}

type RoomDraft = {
  name: string;
  description: string;
  capacity: string;
  price: string;
  pricePeriod: RoomPricePeriod;
  availableUnits: string;
  amenities: string[];
  photos: string[];
};

const emptyRoomDraft = (): RoomDraft => ({ name: '', description: '', capacity: '', price: '', pricePeriod: 'night', availableUnits: '1', amenities: [], photos: [] });
const roomAmenityOptions = ['Air conditioning', 'Wi-Fi', 'Private bathroom', 'TV', 'Kitchenette', 'Study desk', 'Wardrobe', 'Breakfast', 'Balcony', 'Laundry', 'Power backup', 'Security'];

export function CreateListingScreen({ navigate, goBack, onCreateListing, onUpdateListing, currentUserId, editingProperty }: HostProps) {
  const [kind, setKind] = useState(editingProperty?.kind ?? 'Apartment');
  const [name, setName] = useState(editingProperty?.name ?? '');
  const [location, setLocation] = useState(editingProperty?.area ?? '');
  const [mapSuggestions, setMapSuggestions] = useState<any[]>([]);
  const [coordinates, setCoordinates] = useState<{ latitude: number; longitude: number } | null>(editingProperty?.latitude != null && editingProperty?.longitude != null ? { latitude: editingProperty.latitude, longitude: editingProperty.longitude } : null);
  const [searchingMap, setSearchingMap] = useState(false);
  const [baths, setBaths] = useState(String(editingProperty?.baths ?? 1));
  const [mapAddress, setMapAddress] = useState(editingProperty?.location ?? '');
  const [area, setArea] = useState(String(editingProperty?.sqft ?? ''));
  const [description, setDescription] = useState(editingProperty?.description ?? '');
  const [imageUris, setImageUris] = useState<string[]>(editingProperty?.photos ?? []);
  const [amenities, setAmenities] = useState<string[]>(editingProperty?.amenities ?? ['High speed internet']);
  const [roomTypes, setRoomTypes] = useState<RoomType[]>(editingProperty?.roomTypes ?? []);
  const [roomDraft, setRoomDraft] = useState<RoomDraft>(emptyRoomDraft);
  const [editingRoomId, setEditingRoomId] = useState<string | null>(null);
  const [created, setCreated] = useState(false);
  const [saving, setSaving] = useState(false);
  const amenityOptions = ['High speed internet', 'Air conditioning', 'Security', 'Kitchen', 'Power backup'];
  const searchMapLocations = async () => {
    if (location.trim().length < 3) { showAppToast({ title: 'Enter a location', message: 'Enter at least three characters before searching.', kind: 'warning' }); return; }
    if (!isBackendMode()) { showAppToast({ title: 'Location search unavailable', message: 'OpenStreetMap location search is available when BookInn is connected to the backend. You can still enter the address manually.', kind: 'info' }); return; }
    setSearchingMap(true);
    try {
      const result = await bookinnApi.integrations.mapSearch(location.trim());
      setMapSuggestions(result.results || []);
      if (!(result.results || []).length) showAppToast({ title: 'No location found', message: 'Try a nearby town, community, landmark or street name.', kind: 'info' });
    } catch (error) {
      showAppToast({ title: 'Location search unavailable', message: userFacingError(error, 'We could not search that location. Please try again later.'), kind: 'error' });
    } finally { setSearchingMap(false); }
  };
  const chooseMapSuggestion = (suggestion: any) => {
    setLocation(suggestion.displayName || location);
    setMapAddress(suggestion.displayAddress || suggestion.displayName || '');
    if (Number.isFinite(Number(suggestion.latitude)) && Number.isFinite(Number(suggestion.longitude))) {
      setCoordinates({ latitude: Number(suggestion.latitude), longitude: Number(suggestion.longitude) });
    }
    setMapSuggestions([]);
  };
  const toggleAmenity = (value: string) => setAmenities((old) => old.includes(value) ? old.filter((v) => v !== value) : [...old, value]);
  const toggleRoomAmenity = (value: string) => setRoomDraft((old) => ({ ...old, amenities: old.amenities.includes(value) ? old.amenities.filter((v) => v !== value) : [...old.amenities, value] }));
  const choosePhotos = async (target: 'property' | 'room') => {
    const remaining = target === 'property' ? 8 - imageUris.length : 6 - roomDraft.photos.length;
    if (remaining <= 0) { showAppToast({ title: 'Photo limit reached', message: target === 'property' ? 'A property can have up to 8 general photos.' : 'Each room type can have up to 6 photos.', kind: 'warning' }); return; }
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) { showAppToast({ title: 'Photo permission needed', message: 'Allow BookInn to access photos so you can add property images.', kind: 'warning' }); return; }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: remaining, quality: 0.8 });
    if (result.canceled) return;
    const selected = result.assets.map((asset) => asset.uri);
    if (target === 'property') setImageUris((old) => [...old, ...selected].slice(0, 8));
    else setRoomDraft((old) => ({ ...old, photos: [...old.photos, ...selected].slice(0, 6) }));
  };
  const addRoomType = () => {
    const price = Number(roomDraft.price);
    const units = Number(roomDraft.availableUnits);
    const capacity = roomDraft.capacity.trim() ? Number(roomDraft.capacity) : undefined;
    if (!roomDraft.name.trim() || !Number.isFinite(price) || price <= 0 || !Number.isInteger(units) || units < 1 || (capacity !== undefined && (!Number.isInteger(capacity) || capacity < 1))) {
      showAppToast({ title: 'Complete room details', message: 'Enter a room name, a valid price, at least one available unit and a valid occupancy limit (or leave occupancy blank).', kind: 'warning' });
      return;
    }
    const newRoom: RoomType = {
      id: editingRoomId || `ROOM-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      name: roomDraft.name.trim(), description: roomDraft.description.trim(), capacity,
      price, pricePeriod: roomDraft.pricePeriod, availableUnits: units,
      amenities: roomDraft.amenities, photos: roomDraft.photos,
    };
    setRoomTypes((old) => editingRoomId
      ? old.map((room) => room.id === editingRoomId ? newRoom : room)
      : [...old, newRoom]);
    setRoomDraft(emptyRoomDraft());
    setEditingRoomId(null);
  };
  const submitListing = async () => {
    if (!name.trim() || !location.trim()) { showAppToast({ title: 'Property details required', message: 'Enter the property name and location before creating the listing.', kind: 'warning' }); return; }
    if (!roomTypes.length) { showAppToast({ title: 'Add a room or unit type', message: 'Add at least one room type with its own price and available quantity before creating the property.', kind: 'warning' }); return; }
    if (!editingProperty && imageUris.length === 0) { showAppToast({ title: 'Add property photos', message: 'Add at least one general property photo. Room-specific photos do not replace the overall property cover image.', kind: 'warning' }); return; }
    const nextProperty: Property = {
      id: editingProperty?.id ?? `BK-${Date.now()}`, name: name.trim(), area: location.trim(), location: mapAddress.trim() || location.trim(),
      price: roomTypes[0].price, rating: 0, reviews: 0,
      rooms: roomTypes.reduce((sum, room) => sum + room.availableUnits, 0), baths: Number(baths) || 0,
      sqft: Number(area) || 0, kind, image: 0, description: description.trim(), amenities,
      photos: imageUris, roomTypes, hostId: currentUserId ?? 'demo-host-001', status: 'Published',
      latitude: coordinates?.latitude ?? null, longitude: coordinates?.longitude ?? null, googlePlaceId: null,
    };
    setSaving(true);
    try {
      if (editingProperty) await onUpdateListing?.(nextProperty);
      else await onCreateListing?.(nextProperty);
      setCreated(true);
      showAppToast({ title: editingProperty ? 'Listing updated' : 'Listing created', message: `${nextProperty.name} ${editingProperty ? 'has been updated' : 'has been added'} with ${roomTypes.length} room type${roomTypes.length === 1 ? '' : 's'}. Tap to view your listings.`, kind: 'success', durationMs: 5200, onPress: () => navigate('hostListings') });
    } catch (error) {
      showAppToast({ title: 'Unable to save listing', message: userFacingError(error, 'We could not save your listing. Please check the information and try again.'), kind: 'error' });
    } finally { setSaving(false); }
  };
  return (
    <ScreenShell>
      <TopBar title={editingProperty ? 'Edit listing' : 'Create new listing'} onBack={goBack} titleStyle={{fontFamily: 'CeraPro-Medium'}}/>
      <AppText size={12} weight="700" style={{ marginBottom: 10, fontFamily: "CeraPro-Medium" }}>Property type</AppText>
      <View style={styles.filterRow}>{['Apartment', 'Guest house', 'Hostel', 'Hotel'].map((k) => <Chip key={k} label={k} active={kind === k} onPress={() => { if (!editingProperty) setKind(k); }} />)}</View>{editingProperty ? <AppText size={9} color={theme.colors.muted} style={{ marginTop: -8, marginBottom: 8 }}>Property category is fixed after publication. Contact BookInn support if it must be corrected.</AppText> : null}
      <SectionHeading title="Basic information" style={{ marginTop: 13 }} titleStyle={{fontFamily: 'CeraPro-Medium'}}/>
      <InputField label="Property name" icon="home-outline" value={name} onChangeText={setName} placeholder="Property name" style={{fontFamily: 'CeraPro-Medium'}}/>
      <InputField label="Property location" icon="location-outline" value={location} onChangeText={(value) => { setLocation(value); setCoordinates(null); setMapSuggestions([]); }} placeholder="Community, town or landmark" style={{fontFamily: 'CeraPro-Medium'}}/>
      <Pressable onPress={() => void searchMapLocations()} disabled={searchingMap} style={{ flexDirection: 'row', alignItems: 'center', gap: 7, alignSelf: 'flex-start', paddingVertical: 8, paddingHorizontal: 11, borderRadius: 9, backgroundColor: theme.colors.primaryPale, marginTop: -5, marginBottom: 10 }}>
        <Ionicons name={searchingMap ? 'hourglass-outline' : 'map-outline'} size={15} color={theme.colors.primaryDark}/>
        <AppText size={10} weight="700" color={theme.colors.primaryDark}>{searchingMap ? 'Searching OpenStreetMap…' : 'Find this location on map'}</AppText>
      </Pressable>
      {mapSuggestions.length ? <SurfaceCard style={{ padding: 5, marginTop: -5, marginBottom: 10 }}>{mapSuggestions.slice(0, 6).map((suggestion, index) => <Pressable key={suggestion.placeId || index} onPress={() => chooseMapSuggestion(suggestion)} style={{ paddingHorizontal: 10, paddingVertical: 10, borderBottomWidth: index === mapSuggestions.length - 1 ? 0 : 1, borderBottomColor: theme.colors.border, flexDirection: 'row', alignItems: 'center', gap: 8 }}><Ionicons name="location-outline" size={16} color={theme.colors.primaryDark}/><View style={{ flex: 1 }}><AppText size={11} weight="700">{suggestion.displayName || 'Location'}</AppText><AppText size={9} color={theme.colors.muted}>{suggestion.displayAddress || ''}</AppText></View></Pressable>)}</SurfaceCard> : null}
      <InputField label="Full address / nearest landmark" icon="map-outline" value={mapAddress} onChangeText={setMapAddress} placeholder="Selected address or type it manually" style={{fontFamily: 'CeraPro-Medium'}}/>
      <AppText size={9} color={theme.colors.muted} style={{ marginTop: -5, marginBottom: 8 }}>Map search powered by OpenStreetMap contributors.</AppText>
      {coordinates ? <AppText size={9} color={theme.colors.primaryDark} style={{ marginTop: -6, marginBottom: 9 }}> <Ionicons name="checkmark-circle" size={10}/> Exact map pin attached to listing</AppText> : null}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <InputField label="Property area (sqft)" value={area} onChangeText={setArea} placeholder="0" keyboardType="numeric" containerStyle={{ flex: 1 }} style={{fontFamily: 'CeraPro-Medium'}}/>
        <InputField label="Bathrooms (general)" value={baths} onChangeText={setBaths} placeholder="0" keyboardType="numeric" containerStyle={{ flex: 1 }} style={{fontFamily: 'CeraPro-Medium'}}/>
      </View>
      <SectionHeading title="Property images" />
      <AppText size={10} color={theme.colors.muted} style={{ marginBottom: 9, fontFamily: 'CeraPro-Medium' }}>These are general photos for the overall property. Room photos are added separately below.</AppText>
      <Pressable style={styles.uploadBox} disabled={!!editingProperty} onPress={() => choosePhotos('property')}><Ionicons name="cloud-upload-outline" size={29} color={theme.colors.primaryDark} /><AppText size={12} weight="700" style={{ marginTop: 7, fontFamily: 'CeraPro-Medium' }}>{editingProperty ? 'Existing property photos are preserved' : 'Tap to add property images'}</AppText><AppText size={10} color={theme.colors.muted} style={{fontFamily: 'CeraPro-Medium'}}>{editingProperty ? 'General photo replacement is not available in this edit form.' : 'Choose up to 8 photos from your device'}</AppText></Pressable>
      {imageUris.length ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginTop: 10 }}>{imageUris.map((uri, index) => <View key={`${uri}${index}`}><Image source={{ uri }} style={{ width: 86, height: 78, borderRadius: 10 }} />{!editingProperty ? <Pressable onPress={() => setImageUris((old) => old.filter((_, i) => i !== index))} style={styles.removeImage}><Ionicons name="close" size={12} color="#FFFFFF" /></Pressable> : null}</View>)}</ScrollView> : null}
      <SectionHeading title="Description" titleStyle={{fontFamily: 'CeraPro-Medium'}}/>
      <View style={styles.descriptionBox}><TextInput value={description} onChangeText={setDescription} placeholder="Describe the property and its surroundings..." placeholderTextColor={theme.colors.muted} multiline textAlignVertical="top" style={{ minHeight: 100, fontSize: 13, color: theme.colors.ink, fontFamily: 'CeraPro-Medium' }} /></View>
      <SectionHeading title="Property amenities" titleStyle={{fontFamily: 'CeraPro-Medium'}}/>
      <View style={styles.filterRow}>{amenityOptions.map((a) => <Chip key={a} label={a} active={amenities.includes(a)} onPress={() => toggleAmenity(a)} />)}</View>

      <View style={styles.roomSectionHeading}><View style={{ flex: 1 }}><AppText size={16} weight="800" style={{fontFamily: 'CeraPro-Medium'}}>Room types / units</AppText><AppText size={10} color={theme.colors.muted} style={{fontFamily: 'CeraPro-Medium'}}>Create each bookable room, suite or unit with its own price and quantity.</AppText></View><View style={styles.roomCountPill}><AppText size={10} weight="800" color={theme.colors.primaryDark} style={{fontFamily: 'CeraPro-Medium'}}>{roomTypes.length} added</AppText></View></View>
      <SurfaceCard style={{ padding: 12, marginBottom: 12 }}>
        <AppText size={13} weight="700" style={{fontFamily: 'CeraPro-Medium'}}>{editingRoomId ? 'Edit room or unit type' : 'Add a room or unit type'}</AppText>
        <InputField label="Room / unit type name" icon="bed-outline" value={roomDraft.name} onChangeText={(value) => setRoomDraft((old) => ({ ...old, name: value }))} placeholder="e.g. 2-in-1 shared room, Deluxe suite" style={{fontFamily: 'CeraPro-Medium'}}/>
        <View style={styles.roomFieldRow}>
          <View style={{ flex: 1 }}><InputField label="Maximum occupants" value={roomDraft.capacity} onChangeText={(value) => setRoomDraft((old) => ({ ...old, capacity: value }))} placeholder="Leave blank if not applicable" keyboardType="number-pad" style={{fontFamily: 'CeraPro-Medium'}}/></View>
          <View style={{ flex: 1 }}><InputField label="Available units" value={roomDraft.availableUnits} onChangeText={(value) => setRoomDraft((old) => ({ ...old, availableUnits: value }))} placeholder="e.g. 3" keyboardType="number-pad" style={{fontFamily: 'CeraPro-Medium'}}/></View>
        </View>
        <InputField label="Price (₵)" icon="cash-outline" value={roomDraft.price} onChangeText={(value) => setRoomDraft((old) => ({ ...old, price: value }))} placeholder="Enter this room type's price" keyboardType="numeric" style={{fontFamily: 'CeraPro-Medium'}} />
        <AppText size={10} weight="700" style={{ marginBottom: 7, fontFamily:'CeraPro-Medium' }}>How is this room charged?</AppText>
        <View style={styles.pricePeriodRow}>
          {([{ key: 'night', label: 'Per day / night', icon: 'moon-outline' }, { key: 'year', label: 'Per year', icon: 'calendar-outline' }] as const).map((option) => <Pressable key={option.key} onPress={() => setRoomDraft((old) => ({ ...old, pricePeriod: option.key }))} style={[styles.pricePeriodOption, roomDraft.pricePeriod === option.key && styles.pricePeriodOptionActive]}><Ionicons name={option.icon} size={15} color={roomDraft.pricePeriod === option.key ? theme.colors.primaryDark : theme.colors.muted} /><AppText size={10} weight="700" color={roomDraft.pricePeriod === option.key ? theme.colors.primaryDark : theme.colors.inkSoft} style={{fontFamily: 'CeraPro-Medium'}}>{option.label}</AppText></Pressable>)}
        </View>
        {roomDraft.pricePeriod === 'year' ? <AppText size={9} color={theme.colors.muted} style={{ marginBottom: 10, fontFamily: 'CeraPro-Medium' }}>Annual room rates are reserved in full 12-month periods.</AppText> : null}
        <InputField label="Room description" value={roomDraft.description} onChangeText={(value) => setRoomDraft((old) => ({ ...old, description: value }))} placeholder="Describe beds, layout and included services" style={{fontFamily: 'CeraPro-Medium'}}/>
        <AppText size={10} weight="700" style={{ marginBottom: 8, fontFamily: 'CeraPro-Medium' }}>Room-specific amenities</AppText>
        <View style={styles.filterRow}>{roomAmenityOptions.map((item) => <Chip key={item} label={item} active={roomDraft.amenities.includes(item)} onPress={() => toggleRoomAmenity(item)} />)}</View>
        <AppText size={10} weight="700" style={{ marginBottom: 8, fontFamily: 'CeraPro-Medium' }}>Room images</AppText>
        <Pressable style={styles.roomPhotoButton} onPress={() => choosePhotos('room')}><Ionicons name="images-outline" size={19} color={theme.colors.primaryDark} /><AppText size={11} weight="700" color={theme.colors.primaryDark} style={{fontFamily: 'CeraPro-Medium'}}>Add photos for this room type</AppText></Pressable>
        {roomDraft.photos.length ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginTop: 9 }}>{roomDraft.photos.map((uri, index) => <View key={`${uri}-${index}`}><Image source={{ uri }} style={{ width: 76, height: 68, borderRadius: 9 }} /><Pressable onPress={() => setRoomDraft((old) => ({ ...old, photos: old.photos.filter((_, i) => i !== index) }))} style={styles.removeImage}><Ionicons name="close" size={12} color="#FFFFFF" /></Pressable></View>)}</ScrollView> : <AppText size={9} color={theme.colors.muted} style={{ marginTop: 5, fontFamily: 'CeraPro-Medim' }}>Room images are optional, but they help guests compare the available options.</AppText>}
        <PrimaryButton title={editingRoomId ? 'Update room type' : 'Add room type'} icon={<Ionicons name={editingRoomId ? 'checkmark' : 'add'} size={17} color="#FFFFFF" />} onPress={addRoomType} style={{ marginTop: 15 }} />
        {editingRoomId ? <PrimaryButton title="Cancel room edit" secondary onPress={() => { setRoomDraft(emptyRoomDraft()); setEditingRoomId(null); }} style={{ marginTop: 8 }} /> : null}
      </SurfaceCard>
      {roomTypes.map((room) => <SurfaceCard key={room.id} style={{ padding: 11, marginBottom: 9 }}>
        <View style={styles.roomSavedHeader}><View style={{ flex: 1 }}><AppText size={12} weight="800" style={{fontFamily: 'CeraPro-Medium'}}>{room.name}</AppText><AppText size={9} color={theme.colors.muted}>{room.capacity ? `Up to ${room.capacity} guests` : 'Occupancy not specified'} · {room.availableUnits} available</AppText></View><Pressable onPress={() => { setRoomDraft({ name: room.name, description: room.description, capacity: room.capacity ? String(room.capacity) : '', price: String(room.price), pricePeriod: room.pricePeriod, availableUnits: String(room.availableUnits), amenities: [...room.amenities], photos: [...room.photos] }); setEditingRoomId(room.id); }} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Edit ${room.name}`} style={{ padding: 5 }}><Ionicons name="create-outline" size={18} color={theme.colors.primaryDark} /></Pressable><Pressable onPress={() => { if (editingRoomId === room.id) { setRoomDraft(emptyRoomDraft()); setEditingRoomId(null); } setRoomTypes((old) => old.filter((item) => item.id !== room.id)); }} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Remove ${room.name}`} style={{ padding: 5 }}><Ionicons name="trash-outline" size={18} color={theme.colors.danger} /></Pressable></View>
        <AppText size={13} weight="800" color={theme.colors.primaryDark} style={{ marginTop: 7, fontFamily: 'CeraPro-Medium' }}>₵{room.price.toLocaleString()} / {room.pricePeriod === 'year' ? 'year' : 'night'}</AppText>
        <AppText size={10} color={theme.colors.muted} style={{ marginTop: 3, fontFamily: 'CeraPro-Medium' }}>{room.amenities.length ? room.amenities.join(' · ') : 'No room amenities selected'}</AppText>
        {room.photos.length ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7, marginTop: 9 }}>{room.photos.map((uri, index) => <Image key={`${uri}-${index}`} source={{ uri }} style={{ width: 72, height: 60, borderRadius: 8 }} />)}</ScrollView> : null}
      </SurfaceCard>)}
      {created ? <AppText size={12} color={theme.colors.primaryDark} style={{ marginVertical: 10, fontFamily: 'CeraPro-Medium' }}>Listing saved locally for this demo.</AppText> : null}
      <PrimaryButton title={saving ? 'Saving...' : editingProperty ? 'Save listing changes' : 'Create new listing'} loading={saving} onPress={submitListing} style={{ marginTop: 12, marginBottom: 25 }} />
    </ScreenShell>
  );
}

type RemoteChatMessage = {
  id: string;
  sender_id: string;
  body: string;
  created_at?: string;
  pending?: boolean;
};

function AnimatedChatBubble({ item, mine }: { item: RemoteChatMessage; mine: boolean }) {
  const entrance = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(entrance, { toValue: 1, speed: 20, bounciness: 4, useNativeDriver: true }).start();
    return () => entrance.stopAnimation();
  }, [entrance]);
  const timestamp = item.created_at
    ? new Date(item.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : '';
  return (
    <Animated.View style={{
      alignSelf: mine ? 'flex-end' : 'flex-start',
      maxWidth: '84%',
      opacity: entrance,
      transform: [
        { translateY: entrance.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) },
        { scale: entrance.interpolate({ inputRange: [0, 1], outputRange: [0.975, 1] }) },
      ],
    }}>
      <View style={[styles.chatBubble, mine ? styles.chatBubbleMine : styles.chatBubbleIncoming]}>
        <AppText size={13} color={theme.colors.ink} style={{ lineHeight: 19 }}>{item.body}</AppText>
        <View style={styles.chatBubbleMeta}>
          <AppText size={9} color={mine ? '#477D61' : theme.colors.muted}>{timestamp}</AppText>
          {mine ? <Ionicons name={item.pending ? 'time-outline' : 'checkmark-done'} size={13} color={item.pending ? theme.colors.muted : '#477D61'} /> : null}
        </View>
      </View>
    </Animated.View>
  );
}

export function MessagesScreen({ navigate, goBack, currentRole, currentUserId, initialConversationId, onInitialConversationHandled }: HostProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState<string[]>([]);
  const [conversations, setConversations] = useState<any[]>([]);
  const [messages, setMessages] = useState<RemoteChatMessage[]>([]);
  const [loadingInbox, setLoadingInbox] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [sending, setSending] = useState(false);
  const [remoteError, setRemoteError] = useState('');
  const [requiresSignIn, setRequiresSignIn] = useState(false);
  const messageScroll = useRef<React.ElementRef<typeof ScrollView>>(null);
  const hasBottomTabs = currentRole === 'host' || currentRole === 'admin';
  const hasRemoteAccount = Boolean(currentUserId && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(currentUserId));
  const notifyMessageFailure = (message: string, needsSignIn = false) => {
    setRemoteError(message);
    showAppToast({
      title: needsSignIn ? 'Sign-in required' : 'Messages unavailable',
      message,
      kind: needsSignIn ? 'warning' : 'error',
      onPress: needsSignIn ? () => navigate('signin') : undefined,
    });
  };

  const contacts = [
    { id: 'louise-booking', name: 'Louise Vuitton', msg: 'How much do you charge per night?', time: '12:21pm', initial: 'L', tint: '#FFD56C' },
    { id: 'louise-availability', name: 'Louise Vuitton', msg: 'Is the apartment available this weekend?', time: '12:21pm', initial: 'L', tint: '#E6C96A' },
    { id: 'ama-mensah', name: 'Ama Mensah', msg: 'Thank you for confirming my booking.', time: '11:48am', initial: 'A', tint: '#D3C3E8' },
    { id: 'david-k', name: 'David K.', msg: 'Is parking available at the property?', time: 'Yesterday', initial: 'D', tint: '#BFE2EA' },
    { id: 'john-doe', name: 'John Doe', msg: 'I would like to change my check-in date.', time: 'Yesterday', initial: 'J', tint: '#D9B9A1' },
    { id: 'martha-o', name: 'Martha O.', msg: 'Thank you. I will send the details shortly.', time: 'Yesterday', initial: 'M', tint: '#E6B5CD' },
  ];

  const loadConversations = useCallback(async (isPullToRefresh = false) => {
    if (!isBackendMode()) return;
    if (!hasRemoteAccount) {
      setRequiresSignIn(true);
      notifyMessageFailure('Please sign in to your BookInn account to view your messages.', true);
      setConversations([]);
      return;
    }
    if (isPullToRefresh) setRefreshing(true);
    else setLoadingInbox(true);
    setRemoteError('');
    setRequiresSignIn(false);
    try {
      const result = await bookinnApi.messages.conversations() as any;
      setConversations(Array.isArray(result.conversations) ? result.conversations : []);
    } catch (error) {
      const needsAuth = error instanceof ApiClientError && error.status === 401;
      setRequiresSignIn(needsAuth);
      notifyMessageFailure(needsAuth
        ? 'Your session needs attention. Tap this message to sign in again.'
        : userFacingError(error, 'We could not load your conversations. Pull down to try again.'), needsAuth);
    } finally {
      setLoadingInbox(false);
      setRefreshing(false);
    }
  }, [currentUserId, hasRemoteAccount]);

  useEffect(() => { void loadConversations(); }, [loadConversations]);

  useEffect(() => {
    if (!initialConversationId) return;
    setSelected(initialConversationId);
    onInitialConversationHandled?.();
  }, [initialConversationId]);

  const loadSelectedMessages = useCallback(async (conversationId: string) => {
    if (!isBackendMode()) return;
    setLoadingMessages(true);
    setRemoteError('');
    try {
      const result = await bookinnApi.messages.list(conversationId) as any;
      setMessages(Array.isArray(result.messages) ? result.messages : []);
      void bookinnApi.messages.markRead(conversationId).catch(() => undefined);
    } catch (error) {
      const needsAuth = error instanceof ApiClientError && error.status === 401;
      setRequiresSignIn(needsAuth);
      notifyMessageFailure(needsAuth
        ? 'Your session needs attention. Tap this message to sign in again.'
        : userFacingError(error, 'This conversation could not be loaded. Please try again.'), needsAuth);
    } finally {
      setLoadingMessages(false);
    }
  }, []);

  useEffect(() => {
    if (!selected || !isBackendMode()) return;
    void loadSelectedMessages(selected);
  }, [selected, loadSelectedMessages]);

  useEffect(() => {
    if (!selected) return;
    const frame = requestAnimationFrame(() => messageScroll.current?.scrollToEnd({ animated: true }));
    return () => cancelAnimationFrame(frame);
  }, [selected, messages.length, loadingMessages]);

  const retrySelectedConversation = async () => {
    if (selected) await loadSelectedMessages(selected);
  };

  const sendMessage = async () => {
    const body = message.trim();
    if (!body || sending) return;
    if (!isBackendMode() || !selected) {
      setSent((old) => [...old, body]);
      setMessage('');
      return;
    }
    const temporaryId = `local-${Date.now()}`;
    const optimistic: RemoteChatMessage = {
      id: temporaryId,
      sender_id: currentUserId || '',
      body,
      created_at: new Date().toISOString(),
      pending: true,
    };
    setMessages((old) => [...old, optimistic]);
    setMessage('');
    setSending(true);
    try {
      const result = await bookinnApi.messages.send(selected, body) as any;
      setMessages((old) => old.map((item) => item.id === temporaryId ? result.message : item));
      void loadConversations();
    } catch (error) {
      setMessages((old) => old.filter((item) => item.id !== temporaryId));
      setMessage(body);
      const needsAuth = error instanceof ApiClientError && error.status === 401;
      setRequiresSignIn(needsAuth);
      notifyMessageFailure(needsAuth
        ? 'Your session needs attention. Tap this message to sign in again.'
        : userFacingError(error, 'Your message could not be sent. Please try again.'), needsAuth);
    } finally {
      setSending(false);
    }
  };

  const remoteContacts = conversations.map((item) => {
    const participant = item.participants?.[0];
    const name = participant?.name || item.subject || 'BookInn guest';
    return {
      id: item.id,
      name,
      msg: item.last_message?.body || 'Start a conversation',
      time: item.last_message?.createdAt ? new Date(item.last_message.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '',
      initial: name.slice(0, 1).toUpperCase(),
      tint: '#D7EDE2',
      unread: Number(item.unread_count || 0),
    };
  });
  const displayContacts = isBackendMode() ? remoteContacts : contacts;

  if (selected) {
    const conversation = conversations.find((item) => item.id === selected);
    const remoteName = conversation?.participants?.[0]?.name || conversation?.subject || 'Conversation';
    const demoContact = contacts.find((item) => item.id === selected) || contacts[0];
    return (
      <ScreenShell scroll={false} contentStyle={{ paddingBottom: hasBottomTabs ? 76 : 0 }}>
        <TopBar
          title={isBackendMode() ? remoteName : demoContact.name}
          titleStyle={{ fontFamily: 'CeraPro-Medium' }}
          onBack={() => { setSelected(null); setMessages([]); setRemoteError(''); }}
          right={<View style={styles.chatSecureBadge}><View style={styles.chatSecureDot} /><AppText size={9} color={theme.colors.primaryDark} weight="700">Chat</AppText></View>}
        />
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}>
          <ScrollView
            ref={messageScroll}
            style={{ flex: 1 }}
            contentContainerStyle={{ paddingHorizontal: 3, paddingTop: 12, paddingBottom: 18, gap: 9 }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            onContentSizeChange={() => messageScroll.current?.scrollToEnd({ animated: true })}
          >
            <View style={styles.chatDatePill}><AppText size={9} color={theme.colors.muted}>Messages are private to this conversation</AppText></View>
            {isBackendMode() ? messages.map((item) => <AnimatedChatBubble key={item.id} item={item} mine={item.sender_id === currentUserId} />) : <>
              <AnimatedChatBubble item={{ id: 'demo-in', sender_id: 'other', body: demoContact.msg, created_at: new Date().toISOString() }} mine={false} />
              <AnimatedChatBubble item={{ id: 'demo-out', sender_id: currentUserId || 'me', body: `Hello ${demoContact.name.split(' ')[0]}, thanks for reaching out. How can I assist?`, created_at: new Date().toISOString() }} mine />
              {sent.map((body, index) => <AnimatedChatBubble key={`${index}-${body}`} item={{ id: `demo-${index}`, sender_id: currentUserId || 'me', body, created_at: new Date().toISOString() }} mine />)}
            </>}
            {loadingMessages && !messages.length ? <View style={{ gap: 10, paddingVertical: 8 }}><MessageRowSkeleton /><MessageRowSkeleton /></View> : null}
            {remoteError && !messages.length && !requiresSignIn ? <Pressable onPress={() => void retrySelectedConversation()} style={{ alignSelf: 'center', paddingVertical: 10, paddingHorizontal: 16 }}><AppText size={10} weight="700" color={theme.colors.primaryDark}>Retry loading messages</AppText></Pressable> : null}
          </ScrollView>
          <View style={styles.chatComposer}>
            <TextInput
              value={message}
              onChangeText={setMessage}
              placeholder="Write a message…"
              placeholderTextColor={theme.colors.muted}
              multiline
              maxLength={5000}
              textAlignVertical="center"
              style={styles.chatComposerInput}
              editable={!sending}
            />
            <Pressable
              onPress={() => void sendMessage()}
              disabled={!message.trim() || sending}
              style={({ pressed }) => [styles.sendIcon, (!message.trim() || sending) && styles.sendIconDisabled, pressed && { transform: [{ scale: 0.95 }] }]}
              accessibilityRole="button"
              accessibilityLabel="Send message"
            >
              {sending ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Ionicons name="send" size={16} color="#FFFFFF" />}
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </ScreenShell>
    );
  }

  return (
    <ScreenShell scroll={false} contentStyle={{ paddingBottom: hasBottomTabs ? 76 : 0 }}>
      <TopBar title="Messages" onBack={goBack} titleStyle={{ fontFamily: 'CeraPro-Medium' }} right={<Ionicons name="chatbubbles-outline" size={21} color={theme.colors.ink} />} />
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: 20 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadConversations(true)} tintColor={theme.colors.primaryDark} colors={[theme.colors.primaryDark]} />}
        showsVerticalScrollIndicator={false}
      >
        {loadingInbox && !displayContacts.length ? <View style={{ gap: 2 }}>{Array.from({ length: 5 }).map((_, index) => <MessageRowSkeleton key={index} />)}</View> : null}
        {displayContacts.map((contact: any) => (
          <Pressable key={contact.id} style={({ pressed }) => [styles.messageCard, pressed && { opacity: 0.8, transform: [{ scale: 0.995 }] }]} onPress={() => setSelected(contact.id)}>
            <View style={[styles.contactAvatar, { backgroundColor: contact.tint }]}>
              <AppText size={15} weight="800" style={{ fontFamily: 'CeraPro-Medium' }}>{contact.initial}</AppText>
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
              <AppText size={12} weight="700" style={{ fontFamily: 'CeraPro-Medium' }}>{contact.name}</AppText>
              <AppText size={10} color={theme.colors.muted} numberOfLines={1}>{contact.msg}</AppText>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 7 }}>
              <AppText size={8} color={theme.colors.muted}>{contact.time}</AppText>
              {contact.unread > 0 ? <View style={styles.unreadBadge}><AppText size={8} weight="700" color="#FFFFFF">{contact.unread > 9 ? '9+' : contact.unread}</AppText></View> : null}
            </View>
          </Pressable>
        ))}
        {!displayContacts.length && !loadingInbox ? <SurfaceCard style={{ padding: 20, marginTop: 12, alignItems: 'center', gap: 8 }}>
          <View style={styles.messageEmptyIcon}><Ionicons name="chatbubbles-outline" size={25} color={theme.colors.primaryDark} /></View>
          <AppText size={13} weight="700">Your conversations will appear here</AppText>
          <AppText size={10} color={theme.colors.muted} center>{remoteError ? 'Pull down to refresh your inbox and try again.' : 'No messages yet. Contact a property host to start a conversation.'}</AppText>
        </SurfaceCard> : null}
      </ScrollView>
    </ScreenShell>
  );
}

export function AdminUsersScreen({ goBack }: HostProps) {
  const [users, setUsers] = useState<any[]>(isBackendMode() ? [] : [
    { name: 'Benedict A.', email: 'benedict@example.com', role: 'Guest', active: true },
    { name: 'Vindex Xell', email: 'vindex@example.com', role: 'Host', active: true },
    { name: 'Ama Mensah', email: 'ama@example.com', role: 'Guest', active: true },
    { name: 'BookInn Support', email: 'support@bookinn.demo', role: 'Admin', active: true },
  ]);
  useEffect(() => { if (!isBackendMode()) return; void bookinnApi.admin.users().then((result: any) => setUsers((result.users || []).map((user: any) => ({ name: user.full_name, email: user.email, role: user.role[0].toUpperCase() + user.role.slice(1), active: user.account_state === 'active', id: user.id })))).catch((error) => { showAppToast({ title: 'Users could not be loaded', message: userFacingError(error, 'We could not load the account directory. Please try again.'), kind: 'error' }); if (__DEV__) console.warn('[BookInn] Admin users unavailable:', error); }); }, []);
  return (
    <ScreenShell bottom>
      <TopBar title="Users & roles" onBack={goBack} titleStyle={{ fontFamily: 'CeraPro-Medium'}} />
      <View style={styles.adminHeaderLine}><View><AppText size={19} weight="800" style={{ fontFamily: 'CeraPro-Medium'}}>User management</AppText><AppText size={11} color={theme.colors.muted} style={{fontFamily: 'CeraPro-Medium'}}>Demo directory · {users.length} accounts</AppText></View><View style={styles.statusPill}><AppText size={10} color={theme.colors.primaryDark} weight="700" style={{fontFamily: 'CeraPro-Medium'}}>Admin</AppText></View></View>
      {users.map((user, index) => <SurfaceCard key={user.email} style={{ marginBottom: 10, padding: 12 }}>
        <View style={styles.adminUserRow}><View style={styles.userCircle}><AppText size={13} weight="800" style={{fontFamily: 'CeraPro-Medium'}}>{user.name.slice(0, 1)}</AppText></View><View style={{ flex: 1 }}><AppText size={13} weight="700" style={{fontFamily: 'CeraPro-Medium'}}>{user.name}</AppText><AppText size={10} color={theme.colors.muted}>{user.email}</AppText></View><View style={[styles.roleBadge, { backgroundColor: user.role === 'Admin' ? '#FFF2D2' : user.role === 'Host' ? '#EEF2FF' : theme.colors.primaryPale }]}><AppText size={9} weight="700" style={{fontFamily: 'CeraPro-Medium'}}>{user.role}</AppText></View></View>
        <Divider />
        <View style={styles.adminUserFoot}><AppText size={10} color={theme.colors.muted} style={{fontFamily: 'CeraPro-Medium'}}>Account access</AppText><Pressable onPress={() => { const nextState = user.active ? 'suspended' : 'active'; if (isBackendMode() && (user as any).id) void bookinnApi.admin.setUserState((user as any).id, nextState).then(() => setUsers((old) => old.map((u, i) => i === index ? { ...u, active: !u.active } : u))).then(() => showAppToast({ title: nextState === 'active' ? 'Account activated' : 'Account suspended', message: nextState === 'active' ? 'The account can now access BookInn.' : 'The account has been suspended.', kind: 'success' })).catch((error) => showAppToast({ title: 'Unable to update account', message: userFacingError(error, 'We could not update this account. Please try again.'), kind: 'error' })); else setUsers((old) => old.map((u, i) => i === index ? { ...u, active: !u.active } : u)); }} style={[styles.fakeSwitch, user.active && styles.fakeSwitchOn]}><View style={[styles.fakeSwitchKnob, user.active && styles.fakeSwitchKnobOn]} /></Pressable><AppText size={10} weight="700" color={user.active ? theme.colors.primaryDark : theme.colors.danger} style={{fontFamily: 'CeraPro-Medium'}}>{user.active ? 'Active' : 'Suspended'}</AppText></View>
      </SurfaceCard>)}
      <AppText size={10} color={theme.colors.muted} style={{fontFamily: 'CeraPro-Medium'}}>Production role changes and account suspension must be verified and enforced by the backend.</AppText>
      <PageFooterSpace />
    </ScreenShell>
  );
}

export function AdminApprovalsScreen({ goBack, hostApplications = [], onResolveHostApplication }: HostProps) {
  const pending = hostApplications.filter((application) => application.status === 'Pending');
  const resolved = hostApplications.filter((application) => application.status !== 'Pending');
  const [processingId, setProcessingId] = useState<string | null>(null);
  const resolve = async (id: string, status: HostApplicationStatus) => {
    setProcessingId(id);
    try {
      await onResolveHostApplication?.(id, status);
      showAppToast({ title: status === 'Approved' ? 'Host application approved' : 'Application rejected', message: status === 'Approved' ? 'The applicant has been approved. If they did not already have an account, an activation email will be sent.' : 'The applicant has been marked as rejected.', kind: status === 'Approved' ? 'success' : 'info' });
    } catch (error) { showAppToast({ title: 'Unable to update application', message: userFacingError(error, 'We could not update this application. Please try again.'), kind: 'error' }); }
    finally { setProcessingId(null); }
  };
  return (
    <ScreenShell bottom>
      <TopBar title="Host applications" onBack={goBack} titleStyle={{fontFamily: 'CeraPro-Medium'}}/>
      <View style={styles.adminHeaderLine}><View><AppText size={19} weight="800" style={{fontFamily: 'CeraPro-Medium'}}>Host account approvals</AppText><AppText size={10} color={theme.colors.muted} style={{fontFamily: 'CeraPro-Medium'}}>Applicants registered through the BookInn website</AppText></View><View style={styles.applicationCount}><AppText size={11} weight="800" color={theme.colors.primaryDark} style={{fontFamily: 'CeraPro-Medium'}}>{pending.length} pending</AppText></View></View>
      {pending.length ? pending.map((application) => <SurfaceCard key={application.id} style={{ padding: 12, marginBottom: 11 }}>
        <View style={styles.adminUserRow}><View style={styles.userCircle}><AppText size={13} weight="800">{application.applicantName.slice(0, 1)}</AppText></View><View style={{ flex: 1 }}><AppText size={13} weight="700">{application.applicantName}</AppText><AppText size={10} color={theme.colors.muted} style={{fontFamily: 'CeraPro-Medium'}}>{application.email}</AppText></View><View style={[styles.statusPill, { backgroundColor: '#FFF2D2' }]}><AppText size={9} weight="700" color="#A97815" style={{fontFamily: 'CeraPro-Medium'}}>Pending</AppText></View></View>
        <Divider />
        <View style={styles.applicationDetails}><AppText size={10} color={theme.colors.muted} style={{fontFamily: 'CeraPro-Medium'}}>Business / property name</AppText><AppText size={12} weight="700" style={{fontFamily: 'CeraPro-Medium'}}>{application.businessName}</AppText><AppText size={10} color={theme.colors.muted} style={{ marginTop: 7, fontFamily: 'CeraPro-Medium' }}>Property categories</AppText><AppText size={11} style={{fontFamily: 'CeraPro-Medium'}}>{application.propertyTypes.join(' · ')}</AppText><AppText size={10} color={theme.colors.muted} style={{ marginTop: 7, fontFamily: 'CeraPro-Medium' }}>Phone · Submitted</AppText><AppText size={10} style={{fontFamily: 'CeraPro-Medium'}}>{application.phone} · {application.submittedAt}</AppText></View>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 13 }}><PrimaryButton title="Reject" outline onPress={() => void resolve(application.id, 'Rejected')} style={{ flex: 1, minHeight: 40 }} /><PrimaryButton title="Approve host" onPress={() => void resolve(application.id, 'Approved')} style={{ flex: 1, minHeight: 40 }} /></View>
      </SurfaceCard>) : <SurfaceCard style={{ padding: 16, marginBottom: 12 }}><AppText size={12} weight="700" style={{fontFamily: 'CeraPro-Medium'}}>No pending host applications</AppText><AppText size={10} color={theme.colors.muted} style={{ marginTop: 4, fontFamily: 'CeraPro-Medium' }}>New website host applications will appear here for review.</AppText></SurfaceCard>}
      <SectionHeading title="Recently reviewed" titleStyle={{fontFamily: 'CeraPro-Medium'}}/>
      {resolved.map((application) => <SurfaceCard key={application.id} style={{ padding: 11, marginBottom: 8 }}><View style={styles.listingLine}><View style={{ flex: 1 }}><AppText size={11} weight="700" style={{fontFamily: 'CeraPro-Medium'}}>{application.applicantName}</AppText><AppText size={9} color={theme.colors.muted} style={{fontFamily: 'CeraPro-Medium'}}>{application.businessName} · {application.submittedAt}</AppText></View><View style={[styles.statusPill, { backgroundColor: application.status === 'Approved' ? theme.colors.primaryPale : '#FDEBEC' }]}><AppText size={9} weight="700" color={application.status === 'Approved' ? theme.colors.primaryDark : theme.colors.danger} style={{fontFamily: 'CeraPro-Medium'}}>{application.status}</AppText></View></View></SurfaceCard>)}
      <PageFooterSpace />
    </ScreenShell>
  );
}

export function AdminBookingsScreen({ goBack }: HostProps) {
  const [remoteRows, setRemoteRows] = useState<any[] | null>(null);
  useEffect(() => { if (isBackendMode()) void bookinnApi.admin.bookings().then((result: any) => setRemoteRows(result.bookings || [])).catch((error) => { showAppToast({ title: 'Bookings could not be loaded', message: userFacingError(error, 'We could not load the booking list. Please try again.'), kind: 'error' }); if (__DEV__) console.warn('[BookInn] Admin bookings unavailable:', error); }); }, []);
  const demoRows = [
    { code: 'BK-2026-000042', property: 'Zolindia Vine', guest: 'Benedict A.', status: 'Confirmed', amount: '₵2,025' },
    { code: 'BK-2026-000041', property: 'Sena Hotel', guest: 'Louise Vuitton', status: 'Pending', amount: '₵1,525' },
    { code: 'BK-2026-000040', property: 'Palm Court Suites', guest: 'John Doe', status: 'Completed', amount: '₵2,065' },
  ];
  const rows = isBackendMode() ? (remoteRows || []).map((item) => ({ code: item.booking_reference, property: item.property_name, guest: item.guest_name, status: item.status, amount: `₵${Number(item.total_amount).toLocaleString()}` })) : demoRows;
  return (
    <ScreenShell bottom>
      <TopBar title="All bookings" onBack={goBack} titleStyle={{fontFamily: 'CeraPro-Medium'}}/>
      <AppText size={19} weight="800" style={{fontFamily: 'CeraPro-Medium'}}>Booking oversight</AppText>
      <AppText size={11} color={theme.colors.muted} style={{ marginTop: 3, marginBottom: 16, fontFamily: 'CeraPro-Medium' }}>Recent platform reservations</AppText>
      {rows.map((item) => <SurfaceCard key={item.code} style={{ marginBottom: 10, padding: 13 }}>
        <View style={styles.listingLine}><AppText size={11} color={theme.colors.muted} style={{fontFamily: 'CeraPro-Medium'}}>{item.code}</AppText><View style={styles.statusPill}><AppText size={9} color={theme.colors.primaryDark} weight="700" style={{fontFamily: 'CeraPro-Medium'}}>{item.status}</AppText></View></View>
        <AppText size={14} weight="700" style={{ marginTop: 8, fontFamily: 'CeraPro-Medium' }}>{item.property}</AppText>
        <AppText size={11} color={theme.colors.muted} style={{fontFamily: 'CeraPro-Medium'}}>Guest: {item.guest}</AppText>
        <Divider />
        <View style={styles.costRow}><AppText size={11} color={theme.colors.muted} style={{fontFamily: 'CeraPro-Medium'}}>Booking value</AppText><AppText size={14} weight="800" color={theme.colors.primaryDark} style={{fontFamily: 'CeraPro-Medium'}}>{item.amount}</AppText></View>
      </SurfaceCard>)}
      <PageFooterSpace />
    </ScreenShell>
  );
}

export function HostInsightsScreen({ goBack, availableProperties, hostAvailableProperties, currentUserId }: HostProps) {
  const hostListings = (hostAvailableProperties ?? availableProperties ?? properties).filter((property) => !currentUserId || property.hostId === currentUserId);
  const [listingId, setListingId] = useState(hostListings[0]?.id ?? '');
  const [period, setPeriod] = useState('Monthly');
  const [liveAnalytics, setLiveAnalytics] = useState<any>(null);
  useEffect(() => {
    if (!listingId && hostListings[0]?.id) setListingId(hostListings[0].id);
  }, [listingId, hostListings]);
  useEffect(() => { if (!isBackendMode() || !listingId) return; void bookinnApi.host.analytics({ propertyId: listingId, period: period === 'Weekly' ? 'week' : 'month' }).then(setLiveAnalytics).catch((error) => { showAppToast({ title: 'Insights unavailable', message: userFacingError(error, 'We could not load listing insights. Please try again.'), kind: 'error' }); if (__DEV__) console.warn('[BookInn] Listing analytics unavailable:', error); }); }, [listingId, period]);
  const selectedListing = hostListings.find((p) => p.id === listingId) ?? hostListings[0];
  if (!selectedListing) return <ScreenShell bottom><TopBar title="Insights" onBack={goBack} titleStyle={{ fontFamily: 'CeraPro-Medium'}}/><View style={styles.emptyAnalytics}><Ionicons name="analytics-outline" size={35} color={theme.colors.muted} /><AppText size={15} weight="800" style={{ marginTop: 12 }}>No listing analytics yet</AppText><AppText size={11} color={theme.colors.muted} center style={{ marginTop: 5 }}>Create your first property listing to start seeing bookings, occupancy and revenue insights.</AppText></View></ScreenShell>;
  const demoRows = [
    { id: 'BK-2026-000042', propertyId: 'BK-001', guest: 'Benedict A.', booked: 'Mar 10, 2026', checkIn: 'Mar 12, 2026', checkOut: 'Mar 16, 2026', status: 'Completed', amount: 2025 },
    { id: 'BK-2026-000039', propertyId: 'BK-001', guest: 'Louise Vuitton', booked: 'Mar 03, 2026', checkIn: 'Mar 20, 2026', checkOut: 'Mar 23, 2026', status: 'Confirmed', amount: 1525 },
    { id: 'BK-2026-000031', propertyId: 'BK-001', guest: 'Ama Mensah', booked: 'Feb 15, 2026', checkIn: 'Feb 18, 2026', checkOut: 'Feb 20, 2026', status: 'Completed', amount: 1025 },
    { id: 'BK-2026-000028', propertyId: 'BK-002', guest: 'John Doe', booked: 'Feb 05, 2026', checkIn: 'Feb 08, 2026', checkOut: 'Feb 10, 2026', status: 'Completed', amount: 1025 },
    { id: 'BK-2026-000025', propertyId: 'BK-003', guest: 'Martha O.', booked: 'Jan 25, 2026', checkIn: 'Feb 02, 2026', checkOut: 'Feb 05, 2026', status: 'Cancelled', amount: 2065 },
  ].filter((row) => row.propertyId === listingId);
  const bookingRows: Array<{ id: string; guest: string; booked: string; checkIn: string; checkOut: string; status: string; amount: number }> = liveAnalytics ? (liveAnalytics.bookings || []).map((row: any) => ({ id: row.booking_reference, guest: row.guest_name, booked: new Date(row.booked_at).toLocaleDateString(), checkIn: new Date(row.check_in).toLocaleDateString(), checkOut: new Date(row.check_out).toLocaleDateString(), status: String(row.status).replaceAll('_', ' ').replace(/\b\w/g, (letter: string) => letter.toUpperCase()), amount: Number(row.total_amount) })) : (isBackendMode() ? [] : demoRows);
  const liveProperty = liveAnalytics?.properties?.[0];
  const revenue = isBackendMode() ? Number(liveProperty?.gross_revenue || 0) : (liveProperty ? Number(liveProperty.gross_revenue || 0) : bookingRows.filter((row) => row.status !== 'Cancelled').reduce((total, row) => total + row.amount, 0));
  const confirmed = bookingRows.filter((row) => row.status === 'Confirmed' || row.status === 'Checked In').length;
  const completed = bookingRows.filter((row) => row.status === 'Completed').length;
  const cancelled = bookingRows.filter((row) => row.status === 'Cancelled').length;
  const liveTimeline = liveAnalytics?.timeline || [];
  const timelineValues = liveTimeline.map((item: any) => Number(item.gross_revenue || 0));
  const timelineMax = Math.max(1, ...timelineValues);
  const bars = liveTimeline.length ? timelineValues.map((value: number) => Math.max(6, Math.round(value / timelineMax * 100))) : isBackendMode() ? [0, 0, 0, 0, 0, 0] : period === 'Monthly' ? [34, 58, 42, 76, 92, 68] : [42, 35, 64, 80, 72, 96];
  const timelineLabels = liveTimeline.length ? liveTimeline.map((item: any) => item.label) : isBackendMode() ? [] : (period === 'Monthly' ? ['Jan','Feb','Mar','Apr','May','Jun'] : ['Week 1','2','3','4','5','6']);
  return (
    <ScreenShell bottom>
      <TopBar title="Insights" onBack={goBack} titleStyle={{ fontFamily: 'CeraPro-Medium'}} />
      <AppText size={19} weight="800" style={{ fontFamily: 'CeraPro-Medium'}}>Insights & Analytics</AppText>
      <AppText size={10} color={theme.colors.muted} style={{ marginTop: 3, marginBottom: 13, fontFamily: 'CeraPro-Medium' }}>Performance by property, revenue and reservation history.</AppText>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7, paddingBottom: 13 }}>{hostListings.map((p) => <Chip key={p.id} label={p.name} active={listingId === p.id} onPress={() => setListingId(p.id)} />)}</ScrollView>
      <SurfaceCard style={{ padding: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Image source={propertyImageSource(selectedListing)} style={styles.insightListingImage} /><View style={{ flex: 1 }}><AppText size={14} weight="700" style={{fontFamily: 'CeraPro-Medium'}}>{selectedListing.name}</AppText><AppText size={10} color={theme.colors.muted} style={{fontFamily: 'CeraPro-Medium'}}>{selectedListing.area}</AppText><AppText size={10} color={theme.colors.primaryDark} weight="700" style={{fontFamily: 'CeraPro-Medium'}}>From ₵{selectedListing.roomTypes?.[0]?.price.toLocaleString() ?? selectedListing.price.toLocaleString()} / {selectedListing.roomTypes?.[0]?.pricePeriod === 'year' ? 'year' : 'day'}</AppText></View><View style={styles.statusPill}><AppText size={9} weight="700" color={theme.colors.primaryDark} style={{fontFamily: 'CeraPro-Medium'}}>Published</AppText></View></View>
      </SurfaceCard>
      <View style={[styles.statsGrid, { marginTop: 12 }]}>
        <StatCard label="Revenue" value={`₵${revenue.toLocaleString()}`} icon="cash-multiple" change={`${period} to date`} />
        <StatCard label="Bookings" value={String(bookingRows.length)} icon="calendar-check-outline" change="All statuses" />
        <StatCard label="Completed stays" value={String(completed)} icon="check-circle-outline" change="Checked out" />
        <StatCard label="Occupancy" value={`${bookingRows.length ? Math.round((completed + confirmed) / bookingRows.length * 100) : 0}%`} icon="chart-donut" change={isBackendMode() ? 'Based on confirmed/completed stays' : 'Based on sample bookings'} />
      </View>
      <SurfaceCard style={{ marginTop: 14 }}>
        <View style={styles.chartHeading}><View><AppText size={14} weight="700" style={{ fontFamily: 'CeraPro-Medium'}}>Revenue Overview</AppText><AppText size={9} color={theme.colors.muted} style={{fontFamily: 'CeraPro-Medium'}}>{selectedListing.name}</AppText></View><Pressable style={styles.monthSelect} onPress={() => setPeriod(period === 'Monthly' ? 'Weekly' : 'Monthly')}><Ionicons name="calendar-outline" size={12} color={theme.colors.muted} /><AppText size={9} weight="600" style={{fontFamily: 'CeraPro-Medium'}}>{period}</AppText><Ionicons name="chevron-down" size={12} /></Pressable></View>
        <AppText size={22} weight="800" color={theme.colors.primaryDark} style={{ marginTop: 11, fontFamily: 'CeraPro-Medium' }}>₵{revenue.toLocaleString()}</AppText>
        <View style={styles.chartArea}>{bars.map((height: number, index: number) => <View key={`${listingId}-${index}`} style={styles.barGroup}><View style={[styles.bar, { height: `${height}%`, width: '78%' }]} /></View>)}</View>
        <View style={styles.chartLegend}><AppText size={9} color={theme.colors.muted} style={{fontFamily: 'CeraPro-Medium'}}>{timelineLabels.join(' · ')}</AppText></View>
      </SurfaceCard>
      <SectionHeading title="Booking status" titleStyle={{ fontFamily: 'CeraPro-Medium'}}/>
      <SurfaceCard><View style={styles.costRow}><AppText size={11} color={theme.colors.muted} style={{fontFamily: 'CeraPro-Medium'}}>Confirmed</AppText><AppText size={12} weight="700" style={{fontFamily: 'CeraPro-Medium'}}>{confirmed}</AppText></View><View style={styles.costRow}><AppText size={11} color={theme.colors.muted} style={{fontFamily: 'CeraPro-Medium'}}>Completed</AppText><AppText size={12} weight="700">{completed}</AppText></View><View style={styles.costRow}><AppText size={11} color={theme.colors.muted} style={{fontFamily: 'CeraPro-Medium'}}>Cancelled</AppText><AppText size={12} weight="700" style={{fontFamily: 'CeraPro-Medium'}}>{cancelled}</AppText></View></SurfaceCard>
      <SectionHeading title="Booking history" action="View all" titleStyle={{ fontFamily: 'CeraPro-Medium'}} />
      {bookingRows.length ? bookingRows.map((row) => <SurfaceCard key={row.id} style={{ padding: 12, marginBottom: 9 }}>
        <View style={styles.bookingAnalyticsTitle}><AppText size={9} color={theme.colors.muted}>{row.id}</AppText><View style={[styles.statusPill, { backgroundColor: row.status === 'Cancelled' ? '#FDEBEC' : row.status === 'Completed' ? theme.colors.primaryPale : '#FFF2D2' }]}><AppText size={9} weight="700" color={row.status === 'Cancelled' ? theme.colors.danger : theme.colors.primaryDark} style={{fontFamily: 'CeraPro-Medium'}}>{row.status}</AppText></View></View>
        <AppText size={12} weight="700" style={{ marginTop: 7, fontFamily: 'CeraPro-Medium' }}>{row.guest}</AppText>
        <View style={styles.bookingDetailGrid}><View style={{ flex: 1 }}><AppText size={9} color={theme.colors.muted} style={{fontFamily: 'CeraPro-Medium'}}>Booked on</AppText><AppText size={10} weight="600" style={{fontFamily: 'CeraPro-Medium'}}>{row.booked}</AppText></View><View style={{ flex: 1 }}><AppText size={9} color={theme.colors.muted}>Check-in</AppText><AppText size={10} weight="600">{row.checkIn}</AppText></View><View style={{ flex: 1 }}><AppText size={9} color={theme.colors.muted} style={{fontFamily: 'CeraPro-Medium'}}>Check-out</AppText><AppText size={10} weight="600" style={{fontFamily: 'CeraPro-Medium'}}>{row.checkOut}</AppText></View></View>
        <Divider /><View style={styles.costRow}><AppText size={10} color={theme.colors.muted}>Booking amount</AppText><AppText size={13} weight="800" color={theme.colors.primaryDark} style={{fontFamily: 'CeraPro-Medium'}}>₵{row.amount.toLocaleString()}</AppText></View>
      </SurfaceCard>) : <SurfaceCard style={{ padding: 16 }}><AppText size={11} color={theme.colors.muted} style={{fontFamily: 'CeraPro-Medium'}}>{isBackendMode() ? 'No bookings are recorded for this listing in the selected period.' : 'No bookings are recorded for this listing in the demo data yet.'}</AppText></SurfaceCard>}
      <AppText size={9} color={theme.colors.muted} style={{ marginTop: 6, fontFamily: 'CeraPro-Medium' }}>{isBackendMode() ? 'Live analytics loaded from your BookInn booking records.' : 'Sample analytics for interface testing. Switch to backend mode to load live booking records.'}</AppText>
      <PageFooterSpace />
    </ScreenShell>
  );
}

export function HostProfileScreen({ goBack, userName, userEmail = 'host@bookinn.demo', navigate, currentRole, onSetRole, onSignOut }: HostProps) {
  const [name, setName] = useState(userName);
  const [phone, setPhone] = useState('+233 24 000 0000');
  const [emailCodeStep, setEmailCodeStep] = useState<'idle' | 'code' | 'password'>('idle');
  const [emailCode, setEmailCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const setPasswordError = (message: string) => { if (message) showAppToast({ title: 'Password update', message, kind: 'error' }); };
  const [busy, setBusy] = useState(false);
  const [momoNetwork, setMomoNetwork] = useState('MTN MoMo');
  const [momoName, setMomoName] = useState(name);
  const [momoNumber, setMomoNumber] = useState('');
  const [savedMomo, setSavedMomo] = useState<{ network: string; name: string; last4?: string } | null>(null);
  const [savedProfile, setSavedProfile] = useState(false);
  const [payoutBalance, setPayoutBalance] = useState<number | null>(null);
  const [payoutAccounts, setPayoutAccounts] = useState<any[]>([]);
  useEffect(() => {
    if (!isBackendMode()) return;
    void Promise.all([bookinnApi.host.payoutBalance(), bookinnApi.host.payoutAccounts()]).then(([balance, accounts]: any[]) => {
      setPayoutBalance(Number(balance.availableBalance || 0));
      setPayoutAccounts(accounts.accounts || []);
      const primary = (accounts.accounts || []).find((item: any) => item.is_primary) || (accounts.accounts || [])[0];
      if (primary) setSavedMomo({ network: primary.network_code, name: primary.account_name, last4: primary.account_number_last4 });
    }).catch((error) => { showAppToast({ title: 'Payout details unavailable', message: userFacingError(error, 'We could not load your payout details. Please try again.'), kind: 'error' }); if (__DEV__) console.warn('[BookInn] Host payout preferences unavailable:', error); });
  }, []);
  const saveProfile = async () => {
    setBusy(true);
    try {
      if (isBackendMode()) await bookinnApi.auth.updateProfile({ name: name.trim(), phone: phone.trim() || null });
      setSavedProfile(true);
      showAppToast({ title: 'Profile saved', message: isBackendMode() ? 'Your profile has been updated.' : 'Your demo profile has been updated locally.', kind: 'success' });
    } catch (error) { showAppToast({ title: 'Unable to save profile', message: userFacingError(error, 'We could not save your profile. Please try again.'), kind: 'error' }); }
    finally { setBusy(false); }
  };
  const requestCode = async () => {
    setPasswordError(''); setBusy(true);
    try {
      let message = `A verification code has been sent to ${userEmail}.`;
      if (isBackendMode()) {
        const result = await bookinnApi.auth.requestPasswordChange();
        if (result.developmentCode) message += ` Development code: ${result.developmentCode}`;
      } else message += ' Demo verification code: 246810.';
      setEmailCodeStep('code'); setEmailCode('');
      showAppToast({ title: 'Verification email requested', message, kind: 'info', durationMs: 6000 });
    } catch (error) { setPasswordError(userFacingError(error, 'We could not send the verification code. Please try again.')); }
    finally { setBusy(false); }
  };
  const verifyCode = () => {
    if (!isBackendMode() && emailCode.trim() === '246810') { setEmailCodeStep('password'); setPasswordError(''); }
    else if (!isBackendMode()) setPasswordError('The verification code is incorrect.');
    else if (/^\d{6}$/.test(emailCode.trim())) { setEmailCodeStep('password'); setPasswordError(''); }
    else setPasswordError('Enter the 6-digit code sent to your email.');
  };
  const savePassword = async () => {
    if (newPassword.length < 8) return setPasswordError('Use at least 8 characters for your new password.');
    if (newPassword !== confirmPassword) return setPasswordError('The passwords do not match.');
    setBusy(true);
    try {
      if (isBackendMode()) await bookinnApi.auth.confirmPasswordChange(emailCode.trim(), newPassword);
      setEmailCodeStep('idle'); setNewPassword(''); setConfirmPassword(''); setEmailCode(''); setPasswordError('');
      showAppToast({ title: 'Password updated', message: isBackendMode() ? 'Your password has changed. Please sign in again.' : 'The demo password-change flow is complete.', kind: 'success' });
    } catch (error) { setPasswordError(userFacingError(error, 'Your password could not be changed. Please try again.')); }
    finally { setBusy(false); }
  };
  const saveMomo = async () => {
    if (!momoName.trim() || momoNumber.replace(/\D/g, '').length < 9) { showAppToast({ title: 'Check account details', message: 'Enter the Mobile Money account name and a valid phone number.', kind: 'warning' }); return; }
    setBusy(true);
    try {
      if (isBackendMode()) {
        const network = momoNetwork === 'MTN MoMo' ? 'mtn' : momoNetwork === 'AT Money' ? 'atl' : 'vod';
        const result = await bookinnApi.host.addMomoAccount({ accountName: momoName.trim(), phone: momoNumber.trim(), network, isPrimary: true });
        setSavedMomo({ network: momoNetwork, name: momoName.trim(), last4: result.account.account_number_last4 });
        const refreshed = await bookinnApi.host.payoutAccounts(); setPayoutAccounts(refreshed.accounts || []);
      } else setSavedMomo({ network: momoNetwork, name: momoName.trim(), last4: momoNumber.replace(/\D/g, '').slice(-4) });
      showAppToast({ title: 'Payout preference saved', message: isBackendMode() ? 'Your Mobile Money preference has been saved to BookInn. Actual transfers are disabled in the current free setup.' : 'Your Mobile Money payout details have been saved locally for this demo.', kind: 'success' });
      setMomoNumber('');
    } catch (error) { showAppToast({ title: 'Unable to save payout account', message: userFacingError(error, 'We could not save your payout account. Please try again.'), kind: 'error' }); }
    finally { setBusy(false); }
  };
  return (
    <ScreenShell bottom>
      <TopBar title="Profile" onBack={goBack} titleStyle={{ fontFamily: 'CeraPro-Medium' }} />
      <View style={styles.hostProfileHero}><View style={styles.hostProfileAvatar}><AppText size={24} weight="800" color="#FFFFFF" style={{fontFamily: 'CeraPro-Medium'}}>{name.split(' ').map((part) => part[0]).join('').slice(0,2).toUpperCase()}</AppText></View><View style={{ flex: 1 }}><AppText size={17} weight="800" style={{fontFamily: 'CeraPro-Medium'}}>{name}</AppText><AppText size={10} color={theme.colors.muted} style={{fontFamily: 'CeraPro-Medium'}}>{userEmail}</AppText><View style={styles.hostRoleBadge}><AppText size={9} weight="700" color={theme.colors.primaryDark} style={{fontFamily: 'CeraPro-Medium'}}>{currentRole === 'admin' ? 'Administrator' : 'Verified property owner'}</AppText></View></View></View>
      <SectionHeading title="Profile controls" titleStyle={{ fontFamily: 'CeraPro-Medium'}}/>
      <SurfaceCard style={{ padding: 12 }}>
        <InputField label="Full name" style={{ fontFamily: 'CeraPro-Medium'}} icon="person-outline" value={name} onChangeText={(value) => { setName(value); setMomoName(value); }} placeholder="Full name" />
        <InputField label="Email address" style={{ fontFamily: 'CeraPro-Medium'}} icon="mail-outline" value={userEmail} editable={false} />
        <InputField label="Phone number" style={{ fontFamily: 'CeraPro-Medium'}} icon="call-outline" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
        <PrimaryButton title={savedProfile ? 'Changes saved' : 'Save profile'} loading={busy} onPress={() => void saveProfile()} style={{ marginTop: 4 }} />
      </SurfaceCard>
      <SectionHeading title="Change password" titleStyle={{ fontFamily: 'CeraPro-Medium'}}/>
      <SurfaceCard style={{ padding: 12 }}>
        {emailCodeStep === 'idle' ? <><AppText size={11} color={theme.colors.muted} style={{fontFamily: 'CeraPro-Medium'}}>We will send a one-time verification code to your registered email address before allowing a password change.</AppText><PrimaryButton title="Send email verification code" secondary loading={busy} onPress={() => void requestCode()} style={{ marginTop: 12 }} /></> : null}
        {emailCodeStep === 'code' ? <><AppText size={11} color={theme.colors.muted} style={{fontFamily: 'CeraPro-Medium'}}>Enter the 6-digit code sent to {userEmail}.</AppText><InputField label="Email verification code" style={{ fontFamily: 'CeraPro-Medium'}} icon="key-outline" value={emailCode} onChangeText={setEmailCode} placeholder="6-digit code" keyboardType="number-pad" maxLength={6} /><PrimaryButton title="Verify code" onPress={verifyCode} /></> : null}
        {emailCodeStep === 'password' ? <><AppText size={11} color={theme.colors.muted} style={{fontFamily: 'CeraPro-Medium'}}>Code verified. Choose your new password.</AppText><InputField label="New password" style={{ fontFamily: 'CeraPro-Medium'}} icon="lock-closed-outline" value={newPassword} onChangeText={setNewPassword} secureTextEntry placeholder="At least 8 characters" /><InputField label="Confirm new password" style={{ fontFamily: 'CeraPro-Medium'}} icon="lock-closed-outline" value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry placeholder="Confirm new password" /><PrimaryButton title="Update password" loading={busy} onPress={() => void savePassword()} /></> : null}
        <AppText size={9} color={theme.colors.muted} style={{ marginTop: 9, fontFamily: 'CeraPro-Medium' }}>{isBackendMode() ? 'A verification code is required to change your password.' : 'Demo verification code: 246810.'}</AppText>
      </SurfaceCard>
      <SectionHeading title="Payout preferences" titleStyle={{fontFamily: 'CeraPro-Medium'}} />
      <SurfaceCard style={{ padding: 12 }}>
        {payoutBalance !== null ? <AppText size={13} weight="800" color={theme.colors.primaryDark} style={{ marginBottom: 9 }}>Available payout balance: ₵{payoutBalance.toLocaleString()}</AppText> : null}
        <AppText size={11} color={theme.colors.muted} style={{ fontFamily: 'CeraPro-Medium'}}>Add a Mobile Money account to receive booking payouts.</AppText>
        <AppText size={11} weight="700" style={{ marginTop: 13, marginBottom: 8, fontFamily: 'CeraPro-Medium' }}>Mobile Money network</AppText>
        <View style={styles.momoNetworks}>{['MTN MoMo', 'Telecel Cash', 'AT Money'].map((network) => <Chip key={network} label={network} active={momoNetwork === network} onPress={() => setMomoNetwork(network)} />)}</View>
        <InputField label="Account name" style={{ fontFamily: 'CeraPro-Medium'}} icon="person-outline" value={momoName} onChangeText={setMomoName} placeholder="Name registered to the wallet" autoCapitalize="words" />
        <InputField label="Mobile Money number" style={{ fontFamily: 'CeraPro-Medium'}} icon="phone-portrait-outline" value={momoNumber} onChangeText={setMomoNumber} placeholder="024 XXX XXXX" keyboardType="phone-pad" />
        <PrimaryButton title="Save MoMo account" loading={busy} onPress={() => void saveMomo()} style={{ marginTop: 4 }} />
        {savedMomo ? <View style={styles.savedPayout}><Ionicons name="checkmark-circle" size={18} color={theme.colors.primaryDark} /><View style={{ flex: 1 }}><AppText size={11} weight="700">Primary payout account</AppText><AppText size={10} color={theme.colors.muted}>{savedMomo.network} · {savedMomo.name}{savedMomo.last4 ? ` · ending ${savedMomo.last4}` : ''}</AppText></View><Ionicons name="checkmark-done" size={17} color={theme.colors.primaryDark} /></View> : null}
      </SurfaceCard>
      <SectionHeading title="Preferences" titleStyle={{ fontFamily: 'CeraPro-Medium' }} />
      <SurfaceCard style={{ paddingHorizontal: 12 }}>{['Booking notifications', 'New message alerts', 'Payout updates'].map((label) => <View key={label} style={styles.profilePreference}><AppText size={11} weight="600" style={{ flex: 1 }}>{label}</AppText><Ionicons name="toggle" size={27} color={theme.colors.primary} /></View>)}</SurfaceCard>
      <PrimaryButton title="Sign out" outline onPress={() => { if (onSignOut) void onSignOut(); else navigate('signin'); }} style={{ marginTop: 14 }} />
      <PageFooterSpace />
    </ScreenShell>
  );
}

export function HostSettingsScreen(props: HostProps) {
  return <HostProfileScreen {...props} />;
}

const styles = StyleSheet.create({
  notificationBadge: { position: 'absolute', right: 4, top: 4, minWidth: 16, height: 16, paddingHorizontal: 3, borderRadius: 9, backgroundColor: theme.colors.primary, alignItems: 'center', justifyContent: 'center' },
  unreadMark: { width: 7, height: 7, borderRadius: 4, backgroundColor: theme.colors.primary, marginLeft: 3 },
  drawerModalRoot: { flex: 1, flexDirection: 'row' },
  drawerScrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.30)' },
  drawerPanel: { height: '100%', backgroundColor: '#FFFFFF', paddingTop: 28, paddingBottom: 28, paddingHorizontal: 0, justifyContent: 'space-between', elevation: 22, shadowColor: '#000000', shadowOpacity: 0.2, shadowRadius: 18 },
  drawerBrandRow: { height: 58, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, borderBottomWidth: 1, borderBottomColor: '#F0F2F1' },
  drawerLogo: { width: 118, height: 36 },
  drawerPrimaryItems: { paddingTop: 12, flex: 1 },
  drawerNavItem: { minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 18, marginBottom: 1 },
  drawerNavItemActive: { backgroundColor: theme.colors.primary, borderRightWidth: 3, borderRightColor: '#D5A83A' },
  drawerBottomItems: { paddingHorizontal: 18, paddingTop: 14, borderTopWidth: 1, borderTopColor: '#F0F2F1', gap: 4 },
  drawerBottomItem: { minHeight: 39, flexDirection: 'row', alignItems: 'center', gap: 12 },
  messageCardList: { gap: 9, paddingTop: 4 },
  messageCard: { minHeight: 63, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 13, backgroundColor: '#FFFFFF', flexDirection: 'row', alignItems: 'center', gap: 10, elevation: 2, shadowColor: '#000000', shadowOpacity: 0.07, shadowRadius: 7, shadowOffset: { width: 0, height: 3 } },
  insightListingImage: { width: 66, height: 56, borderRadius: 9 },
  bookingAnalyticsTitle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  bookingDetailGrid: { flexDirection: 'row', gap: 5, marginTop: 11, marginBottom: 5 },
  hostProfileHero: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 13 },
  hostProfileAvatar: { width: 60, height: 60, borderRadius: 32, backgroundColor: '#B1846B', alignItems: 'center', justifyContent: 'center' },
  hostRoleBadge: { alignSelf: 'flex-start', marginTop: 6, paddingHorizontal: 9, paddingVertical: 4, backgroundColor: theme.colors.primaryPale, borderRadius: 14 },
  momoNetworks: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 4 },
  savedPayout: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: theme.colors.primaryPale, borderRadius: 11, padding: 10, marginTop: 12 },
  profilePreference: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  dashHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 47, marginBottom: 15 },
  menuBtn: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: theme.colors.border },
  notificationButton: { width: 40, height: 40, borderRadius: 13, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: theme.colors.border, position: 'relative' },
  notificationDot: { position: 'absolute', width: 7, height: 7, borderRadius: 4, backgroundColor: theme.colors.primary, top: 8, right: 9 },
  quickMenu: { marginBottom: 15, padding: 7 },
  quickMenuItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12, paddingHorizontal: 9 },
  welcomeLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 },
  hostAvatar: { width: 42, height: 42, borderRadius: 22, backgroundColor: '#B1846B', alignItems: 'center', justifyContent: 'center' },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  adminActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  adminAction: { width: '48%', minHeight: 72, borderRadius: 12, backgroundColor: theme.colors.background, alignItems: 'center', justifyContent: 'center', gap: 7, padding: 8 },
  chartHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  monthSelect: { flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 6 },
  revenueRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 18 },
  growthPill: { backgroundColor: theme.colors.primaryPale, paddingVertical: 4, paddingHorizontal: 7, borderRadius: 12 },
  chartArea: { height: 130, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 6, paddingTop: 12, marginTop: 5, borderBottomWidth: 1, borderColor: theme.colors.border },
  barGroup: { flex: 1, height: '100%', flexDirection: 'row', alignItems: 'flex-end', gap: 2 },
  bar: { width: '58%', backgroundColor: theme.colors.primary, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  barPale: { width: '34%', backgroundColor: '#CDEFE0', borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  chartLegend: { flexDirection: 'row', gap: 17, marginTop: 12 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  activitiesFilter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 11 },
  activityTitle: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  activityBadge: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 14 },
  activityProperty: { marginTop: 11, borderRadius: 9, padding: 9, flexDirection: 'row', justifyContent: 'space-between' },
  filterRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 15 },
  listingImage: { width: '100%', height: 155, borderRadius: 13, marginBottom: 11 },
  listingLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  statusPill: { paddingHorizontal: 9, paddingVertical: 6, borderRadius: 20 },
  listingMeta: { flexDirection: 'row', gap: 9, marginTop: 5 },
  removeImage: { position: 'absolute', right: 4, top: 4, width: 21, height: 21, borderRadius: 11, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' },
  uploadBox: { minHeight: 145, borderWidth: 1, borderStyle: 'dashed', borderColor: '#C8D6CE', borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FBFDFC' },
  descriptionBox: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: theme.colors.border, borderRadius: 12, padding: 13 },
  messageSearch: { height: 43, backgroundColor: '#FFFFFF', borderRadius: 12, borderWidth: 1, borderColor: theme.colors.border, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, marginBottom: 17 },
  messageRow: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  messageEmptyIcon: { width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.primaryPale, marginBottom: 5 },
  contactAvatar: { width: 43, height: 43, borderRadius: 22, alignItems: 'center', justifyContent: 'center', position: 'relative' },
  onlineDot: { position: 'absolute', bottom: 1, right: 0, width: 10, height: 10, borderRadius: 5, backgroundColor: theme.colors.primary, borderWidth: 2, borderColor: '#FFFFFF' },
  chatSecureBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: theme.colors.primaryPale, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 99 },
  chatSecureDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: theme.colors.primaryDark },
  chatDatePill: { alignSelf: 'center', backgroundColor: '#EEF4F0', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 99, marginBottom: 5 },
  chatBubbleMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4, marginTop: 4 },
  chatBubbleIncoming: { alignSelf: 'flex-start', borderBottomLeftRadius: 5 },
  chatBubbleMine: { alignSelf: 'flex-end', borderBottomRightRadius: 5, backgroundColor: '#DDF5E8', borderColor: '#CDEBD9' },
  chatComposerInput: { flex: 1, minHeight: 42, maxHeight: 112, paddingVertical: 10, paddingHorizontal: 13, backgroundColor: '#F4F7F5', borderRadius: 20, fontSize: 13, color: theme.colors.ink },
  sendIconDisabled: { opacity: 0.46 },
  unreadBadge: { minWidth: 18, height: 18, paddingHorizontal: 5, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.primaryDark },
  chatBubble: { maxWidth: '100%', alignSelf: 'flex-start', paddingHorizontal: 13, paddingVertical: 9, borderRadius: 17, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E7EEE9' },
  chatComposer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: theme.colors.border, borderRadius: 27, padding: 5, minHeight: 52, marginTop: 8, marginBottom: 8 },
  sendIcon: { width: 37, height: 37, borderRadius: 20, backgroundColor: theme.colors.primary, alignItems: 'center', justifyContent: 'center' },
  performanceRow: { flexDirection: 'row', alignItems: 'center', gap: 9, marginVertical: 8 },
  performanceTrack: { flex: 1, height: 8, backgroundColor: '#EDF3EF', borderRadius: 8, overflow: 'hidden' },
  performanceFill: { height: 8, borderRadius: 8, backgroundColor: theme.colors.primary },
  adminHeaderLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  adminUserRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  userCircle: { width: 38, height: 38, borderRadius: 20, backgroundColor: theme.colors.primaryPale, alignItems: 'center', justifyContent: 'center' },
  roleBadge: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 14 },
  adminUserFoot: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  hostSettingRow: { minHeight: 53, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  roomSectionHeading: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 18, marginBottom: 10 },
  roomCountPill: { backgroundColor: theme.colors.primaryPale, borderRadius: 16, paddingHorizontal: 9, paddingVertical: 6 },
  roomFieldRow: { flexDirection: 'row', gap: 9 },
  pricePeriodRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  pricePeriodOption: { flex: 1, minHeight: 42, paddingHorizontal: 8, borderRadius: 10, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: '#FFFFFF', flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' },
  pricePeriodOptionActive: { borderColor: theme.colors.primary, backgroundColor: theme.colors.primaryPale },
  roomPhotoButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 42, borderRadius: 10, borderWidth: 1, borderStyle: 'dashed', borderColor: '#BBDCCB', backgroundColor: '#F8FCFA' },
  roomSavedHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  roomMiniRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 5 },
  applicationCount: { backgroundColor: theme.colors.primaryPale, borderRadius: 16, paddingHorizontal: 10, paddingVertical: 7 },
  applicationDetails: { paddingTop: 8 },
  emptyAnalytics: { flex: 1, minHeight: 260, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28 },
  fakeSwitch: { width: 38, height: 22, borderRadius: 11, backgroundColor: theme.colors.border, padding: 2, justifyContent: 'center' },
  fakeSwitchOn: { backgroundColor: theme.colors.primary },
  fakeSwitchKnob: { width: 18, height: 18, borderRadius: 9, backgroundColor: '#FFFFFF', alignSelf: 'flex-start' },
  fakeSwitchKnobOn: { alignSelf: 'flex-end' },
  costRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 },

});
