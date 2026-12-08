import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, StatusBar, Linking } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import { Ionicons } from '@expo/vector-icons';
import { theme } from './src/theme';
import { initialHostApplications, properties } from './src/data';
import type { BookingDetails, HostApplicationStatus, Property, ScreenName, SearchFilters, UserRole } from './src/types';
import { activateApprovedHostRemote, backendModeEnabled, registerRemote, restoreRemoteSession, signInDemo, signInRemote, signOutRemote, verifyEmailRemote } from './src/services/auth';
import { ApiClientError, bookinnApi, uploadLocalImage, type ApiProperty } from './src/services/api';
import { addBookInnForegroundNotificationListener, addBookInnNotificationResponseListener, getLastBookInnNotificationResponse, registerForBookInnPush, unregisterBookInnPush } from './src/services/push';
import { ToastBannerHost } from './src/components/ToastBannerHost';
import { showAppToast } from './src/services/toast';
import { AppText } from './src/components/UI';
import { AppErrorBoundary } from './src/components/AppErrorBoundary';
import { userFacingError } from './src/errorMessages';
import {
  AccountMenuScreen, BookmarksScreen, BookingScreen, FilterScreen, ForgotPasswordScreen,
  GalleryScreen, HostActivationScreen, LocationScreen, GuestBookingsScreen, HomeScreen, OnboardingScreen,
  PaymentScreen, ProfileScreen, PropertyDetailsScreen, ReviewScreen, ReviewsScreen,
  SearchScreen, SignInScreen, SignUpScreen, TicketScreen, NotificationsScreen, guestBottomTabs,
} from './src/screens/GuestScreens';
import {
  AdminApprovalsScreen, AdminBookingsScreen, AdminUsersScreen, CreateListingScreen,
  HostDashboardScreen, HostInsightsScreen, HostListingsScreen, HostProfileScreen, MessagesScreen,
} from './src/screens/HostScreens';

type LocalStay = { id: string; propertyId: string; checkIn: string; checkOut: string; reviewed: boolean };
type RemoteStay = { id: string; property_id: string; property_name: string; check_in: string; check_out: string; status: string; review_id?: string | null; booking_reference?: string; room_type?: string; total_amount?: number | string };
type RemoteNotification = { id: string; category: string; title: string; body: string; data?: Record<string, unknown>; read_at?: string | null; created_at: string };

const TAB_GUEST: Partial<Record<ScreenName, 'home' | 'bookmarks' | 'bookings' | 'profile'>> = {
  home: 'home', bookmarks: 'bookmarks', guestBookings: 'bookings', profile: 'profile',
};
const HOST_ROUTES = new Set<ScreenName>(['hostDashboard', 'hostListings', 'createListing', 'hostInsights', 'hostSettings', 'hostProfile']);
const ADMIN_ROUTES = new Set<ScreenName>(['adminUsers', 'adminApprovals', 'adminBookings']);
const ADMIN_ALLOWED_ROUTES = new Set<ScreenName>(['hostDashboard', 'adminUsers', 'adminApprovals', 'adminBookings']);

function mapApiProperty(source: ApiProperty): Property {
  const kind = ({ apartment: 'Apartment', hotel: 'Hotel', hostel: 'Hostel', guest_house: 'Guest house' } as Record<string, string>)[source.kind] || source.kind;
  return {
    id: source.id, name: source.name, area: source.area || source.city, location: source.location || source.address,
    price: Number(source.price || 0), rating: Number(source.rating || 0), reviews: Number(source.reviews || 0),
    rooms: source.roomTypes.reduce((sum, room) => sum + Number(room.availableUnits || 0), 0), baths: 0, sqft: 0, latitude: source.latitude ?? null, longitude: source.longitude ?? null,
    kind, image: 0, description: source.description || '', amenities: source.amenities || [], photos: source.photos || [],
    roomTypes: source.roomTypes.filter((room) => room.isActive !== false).map((room) => ({
      id: room.id, name: room.name, description: room.description || '', capacity: room.capacity ?? undefined,
      price: Number(room.price), pricePeriod: room.pricePeriod, availableUnits: Number(room.availableUnits),
      amenities: room.amenities || [], photos: room.photos || [],
    })),
    hostId: source.hostId, status: source.status === 'published' ? 'Published' : source.status === 'draft' ? 'Draft' : 'Pending',
  };
}

function toDateOnly(value: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) throw new Error('Please select valid booking dates.');
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function HostBottomTabs({ active, navigate, admin = false }: { active: string; navigate: (screen: ScreenName) => void; admin?: boolean }) {
  const insets = useSafeAreaInsets();
  const tabs: { label: string; icon: keyof typeof Ionicons.glyphMap; screen: ScreenName; key: string }[] = admin ? [
    { label: 'Overview', icon: 'grid-outline', screen: 'hostDashboard', key: 'hostDashboard' },
    { label: 'Applications', icon: 'person-add-outline', screen: 'adminApprovals', key: 'adminApprovals' },
    { label: 'Users', icon: 'people-outline', screen: 'adminUsers', key: 'adminUsers' },
    { label: 'Bookings', icon: 'calendar-outline', screen: 'adminBookings', key: 'adminBookings' },
  ] : [
    { label: 'Dashboard', icon: 'grid-outline', screen: 'hostDashboard', key: 'hostDashboard' },
    { label: 'Insights', icon: 'stats-chart-outline', screen: 'hostInsights', key: 'hostInsights' },
    { label: 'Messages', icon: 'mail-outline', screen: 'messages', key: 'messages' },
    { label: 'Listings', icon: 'home-outline', screen: 'hostListings', key: 'hostListings' },
    { label: 'Profile', icon: 'person-outline', screen: 'hostProfile', key: 'hostProfile' },
  ];
  return (
    <View style={[styles.hostTabs, { minHeight: 66 + insets.bottom, paddingBottom: Math.max(5, insets.bottom) }]}>
      {tabs.map((tab) => {
        const selected = active === tab.key;
        return <Pressable key={tab.key} onPress={() => navigate(tab.screen)} style={styles.hostTabItem} accessibilityRole="button" accessibilityState={{ selected }}>
          <Ionicons name={tab.icon} size={20} color={selected ? theme.colors.primaryDark : theme.colors.muted} />
          <AppText size={9} color={selected ? theme.colors.primaryDark : theme.colors.muted} weight={selected ? '700' : '500'}>{tab.label}</AppText>
        </Pressable>;
      })}
    </View>
  );
}

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    'CeraPro-Medium': require('./assets/fonts/Cera Pro Medium.ttf'),
  });
  const [screen, setScreen] = useState<ScreenName>('onboarding');
  const [history, setHistory] = useState<ScreenName[]>([]);
  const [role, setRole] = useState<UserRole>('guest');
  const [hasHostAccess, setHasHostAccess] = useState(false);
  const [userId, setUserId] = useState('demo-guest-001');
  const [userName, setUserName] = useState('Benedict');
  const [userEmail, setUserEmail] = useState('guest@bookinn.demo');
  const [property, setProperty] = useState<Property>(properties[0]);
  const [editingProperty, setEditingProperty] = useState<Property | null>(null);
  const [availableProperties, setAvailableProperties] = useState<Property[]>(() => backendModeEnabled() ? [] : properties);
  const [homeLoading, setHomeLoading] = useState(() => backendModeEnabled());
  const [homeError, setHomeError] = useState('');
  const [pendingMessageConversationId, setPendingMessageConversationId] = useState<string | null>(null);
  const [sessionReady, setSessionReady] = useState(() => !backendModeEnabled());
  const queuedPushResponse = useRef<Record<string, unknown> | null>(null);
  const [hostProperties, setHostProperties] = useState<Property[]>(() => backendModeEnabled() ? [] : properties.filter((item) => item.hostId === 'demo-host-001'));
  const [remoteBookings, setRemoteBookings] = useState<Array<Record<string, unknown>>>([]);
  const [remoteStays, setRemoteStays] = useState<RemoteStay[]>([]);
  const [remoteNotifications, setRemoteNotifications] = useState<RemoteNotification[]>([]);
  const [selectedRoomTypeId, setSelectedRoomTypeId] = useState<string | undefined>(undefined);
  const [hostApplications, setHostApplications] = useState(backendModeEnabled() ? [] : initialHostApplications);
  const [savedIds, setSavedIds] = useState<string[]>(() => backendModeEnabled() ? [] : ['BK-002']);
  const [searchFilters, setSearchFilters] = useState<SearchFilters>({ kind: 'All', minPrice: '', maxPrice: '', rating: 'Any', amenities: [] });
  const [booking, setBooking] = useState<BookingDetails>(() => {
    const checkIn = new Date();
    checkIn.setDate(checkIn.getDate() + 7);
    const checkOut = new Date(checkIn);
    checkOut.setDate(checkOut.getDate() + 4);
    return { checkIn: checkIn.toDateString(), checkOut: checkOut.toDateString(), guests: 2, paymentMethod: 'Mobile Money' };
  });
  const [bookingConfirmed, setBookingConfirmed] = useState(false);
  const [bookingHoldCreated, setBookingHoldCreated] = useState(false);
  const [bookingHoldExpiresAt, setBookingHoldExpiresAt] = useState<string | null>(null);
  const [stays, setStays] = useState<LocalStay[]>([]);
  const [activeReviewBookingId, setActiveReviewBookingId] = useState<string | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [readReviewNotificationIds, setReadReviewNotificationIds] = useState<string[]>([]);
  const [activeRemoteBookingId, setActiveRemoteBookingId] = useState<string | null>(null);
  const [activeRemotePaymentReference, setActiveRemotePaymentReference] = useState<string | null>(null);

  const searchRemoteProperties = useCallback(async (query: string, category: string, filters: SearchFilters) => {
    if (!backendModeEnabled()) return;
    const kindValue = category && category !== 'All' ? category : filters.kind;
    const kindMap: Record<string, string> = {
      Apartment: 'apartment', Hotel: 'hotel', Hostel: 'hostel', 'Guest house': 'guest_house',
      apartment: 'apartment', hotel: 'hotel', hostel: 'hostel', guest_house: 'guest_house',
    };
    const ratingNumber = filters.rating && filters.rating !== 'Any' ? Number.parseFloat(filters.rating.replace('+', '')) : undefined;
    const result = await bookinnApi.properties.search({
      q: query.trim() || undefined,
      type: kindValue && kindValue !== 'All' ? (kindMap[kindValue] || kindValue) : undefined,
      minPrice: filters.minPrice ? Number(filters.minPrice) : undefined,
      maxPrice: filters.maxPrice ? Number(filters.maxPrice) : undefined,
      minRating: Number.isFinite(ratingNumber) ? ratingNumber : undefined,
      amenities: filters.amenities.length ? filters.amenities.join(',') : undefined,
      limit: 50,
    });
    setAvailableProperties(result.properties.map(mapApiProperty));
    setHomeError('');
  }, []);

  const refreshPublicProperties = useCallback(async () => {
    if (!backendModeEnabled()) return;
    const result = await bookinnApi.properties.search({ limit: 50 });
    setAvailableProperties(result.properties.map(mapApiProperty));
  }, []);

  const refreshRemoteRoleData = async (targetRole: UserRole) => {
    if (targetRole === 'guest') {
      const [bookmarks, notifications, stays, bookings] = await Promise.allSettled([
        bookinnApi.account.bookmarks(), bookinnApi.account.notifications(), bookinnApi.account.travelHistory(), bookinnApi.bookings.mine(),
      ]);
      if (bookmarks.status === 'fulfilled') {
        const bookmarkRows = (bookmarks.value as any).bookmarks || [];
        const ids = bookmarkRows.map((item: any) => String(item.id));
        setSavedIds(ids);
        const missing = ids.filter((id: string) => !availableProperties.some((propertyItem) => propertyItem.id === id));
        if (missing.length) {
          const hydrated = await Promise.allSettled(missing.map((id: string) => bookinnApi.properties.get(id)));
          const details = hydrated.filter((item): item is PromiseFulfilledResult<{ success: true; property: ApiProperty }> => item.status === 'fulfilled').map((item) => mapApiProperty(item.value.property));
          if (details.length) setAvailableProperties((old) => [...details, ...old.filter((item) => !details.some((detail) => detail.id === item.id))]);
        }
      }
      if (notifications.status === 'fulfilled') {
        const data = notifications.value as any;
        setRemoteNotifications(data.notifications || []);
        setUnreadNotifications(Number(data.unreadCount || 0));
      }
      if (stays.status === 'fulfilled') setRemoteStays((stays.value as any).stays || []);
      if (bookings.status === 'fulfilled') setRemoteBookings((bookings.value as any).bookings || []);
    } else if (targetRole === 'host') {
      const [mine, bookings] = await Promise.allSettled([bookinnApi.properties.mine(), bookinnApi.bookings.host()]);
      if (mine.status === 'fulfilled') setHostProperties(mine.value.properties.map(mapApiProperty));
      if (bookings.status === 'fulfilled') setRemoteBookings((bookings.value as any).bookings || []);
    } else if (targetRole === 'admin') {
      const [queue, bookings] = await Promise.allSettled([bookinnApi.applications.adminQueue(''), bookinnApi.admin.bookings()]);
      if (queue.status === 'fulfilled') setHostApplications((queue.value as any).applications.map((item: any) => ({ id: item.id, applicantName: item.applicant_name, email: item.email, phone: item.phone, businessName: item.business_name, propertyTypes: item.property_types || [], submittedAt: item.created_at, status: item.status === 'approved' ? 'Approved' : item.status === 'rejected' ? 'Rejected' : 'Pending' })));
      if (bookings.status === 'fulfilled') setRemoteBookings((bookings.value as any).bookings || []);
    }
  };

  const refreshHome = useCallback(async () => {
    if (!backendModeEnabled()) return;
    setHomeError('');
    try {
      await refreshPublicProperties();
      if (userId && !userId.startsWith('demo-')) await refreshRemoteRoleData(role);
    } catch (error) {
      const message = userFacingError(error, 'We could not refresh stays. Check your connection and try again.');
      setHomeError(message);
      showAppToast({ title: 'Could not refresh stays', message, kind: 'error' });
      throw error;
    }
  }, [refreshPublicProperties, role, userId]);

  useEffect(() => {
    if (!backendModeEnabled()) return;
    let cancelled = false;
    const loadRemote = async () => {
      setHomeLoading(true);
      setHomeError('');
      try {
        const restored = await restoreRemoteSession();
        if (!cancelled && restored) {
          setRole(restored.role);
          setHasHostAccess(restored.hasHostAccess);
          setUserId(restored.id);
          setUserName(restored.name);
          setUserEmail(restored.email);
          setScreen(restored.role === 'guest' ? 'home' : 'hostDashboard');
          void registerForBookInnPush().catch((error) => console.warn('[BookInn] Push registration skipped:', error));
          await refreshRemoteRoleData(restored.role);
        }
      } catch { /* A stale token is handled by the API client; remain at sign-in. */ }
      try {
        const response = await bookinnApi.properties.search({ limit: 50 });
        if (!cancelled) {
          setAvailableProperties(response.properties.map(mapApiProperty));
          setHomeError('');
        }
      } catch (error) {
        if (!cancelled) {
          const message = userFacingError(error, 'We could not load stays right now. Please try again.');
          setHomeError(message);
          showAppToast({ title: 'Stays unavailable', message, kind: 'error' });
        }
        if (__DEV__) console.warn('[BookInn] Could not load properties from API:', error);
      } finally {
        if (!cancelled) {
          setHomeLoading(false);
          setSessionReady(true);
        }
      }
    };
    void loadRemote();
    return () => { cancelled = true; };
  }, []);

  const navigate = useCallback((next: ScreenName) => {
    if (next === 'notifications') {
      setUnreadNotifications(0);
      if (backendModeEnabled()) {
        void bookinnApi.account.markAllNotificationsRead()
          .then(() => bookinnApi.account.notifications())
          .then((result: any) => {
            setRemoteNotifications(result.notifications || []);
            setUnreadNotifications(Number(result.unreadCount || 0));
          })
          .catch((error) => console.warn('[BookInn] Notifications could not be refreshed:', error instanceof Error ? error.message : error));
      }
      setRemoteNotifications((items) => items.map((item) => ({ ...item, read_at: item.read_at || new Date().toISOString() })));
    }
    if (role === 'admin' && (next === 'messages' || (HOST_ROUTES.has(next) && !ADMIN_ALLOWED_ROUTES.has(next)))) {
      setScreen('hostDashboard');
      return;
    }
    if (HOST_ROUTES.has(next) && role === 'guest' && !hasHostAccess) {
      setScreen('home');
      return;
    }
    if (HOST_ROUTES.has(next) && role === 'guest' && hasHostAccess) setRole('host');
    if (ADMIN_ROUTES.has(next) && role !== 'admin') {
      setScreen(role === 'host' ? 'hostDashboard' : 'home');
      return;
    }
    setHistory((old) => [...old, screen]);
    setScreen(next);
  }, [screen, role, hasHostAccess]);

  const goBack = useCallback(() => {
    if (history.length === 0) {
      setScreen(role === 'host' || role === 'admin' ? 'hostDashboard' : 'home');
      return;
    }
    const previous = history[history.length - 1];
    setHistory((old) => old.slice(0, -1));
    setScreen(previous);
  }, [history, role]);

  const handlePushResponse = useCallback((data: Record<string, unknown>) => {
    // A cold-start notification can be delivered before SecureStore session
    // restoration completes. Queue it until a real account is ready instead of
    // opening an authenticated screen with the demo/placeholder user ID.
    const hasAccount = !backendModeEnabled() || !userId.startsWith('demo-');
    if (!sessionReady || !hasAccount) {
      queuedPushResponse.current = data;
      return;
    }

    const category = String(data.category || '');
    const conversationId = typeof data.conversationId === 'string' ? data.conversationId : '';
    if (category === 'new_message' && conversationId && role !== 'admin') {
      setPendingMessageConversationId(conversationId);
      navigate('messages');
      return;
    }
    navigate('notifications');
  }, [navigate, role, sessionReady, userId]);

  useEffect(() => {
    const queued = queuedPushResponse.current;
    const hasAccount = !backendModeEnabled() || !userId.startsWith('demo-');
    if (!sessionReady || !hasAccount || !queued) return;
    queuedPushResponse.current = null;
    handlePushResponse(queued);
  }, [handlePushResponse, sessionReady, userId]);

  const initialPushResponseHandled = useRef(false);
  useEffect(() => {
    const subscription = addBookInnNotificationResponseListener(handlePushResponse);
    if (!initialPushResponseHandled.current) {
      initialPushResponseHandled.current = true;
      void getLastBookInnNotificationResponse()
        .then((data) => { if (data) handlePushResponse(data); })
        .catch((error) => { if (__DEV__) console.warn('[BookInn] Could not read the last notification response:', error); });
    }
    return () => subscription.remove();
  }, [handlePushResponse]);

  // While BookInn is open, show remote notifications using the branded in-app
  // toast instead of the operating system's generic foreground banner. The
  // toast is temporary and tapping it follows the same deep-link route as a
  // notification tapped from the system tray.
  useEffect(() => {
    const subscription = addBookInnForegroundNotificationListener((notification) => {
      const data = notification.data || {};
      const category = String(data.category || '');
      const title = notification.title?.trim() || (category === 'new_message' ? 'New message' : 'BookInn update');
      const message = notification.body?.trim() || 'You have a new update.';
      showAppToast({
        title,
        message,
        kind: category.includes('failed') || category.includes('cancelled') ? 'warning' : 'info',
        durationMs: category === 'new_message' ? 4800 : 4200,
        onPress: () => handlePushResponse(data),
      });
    });
    return () => subscription.remove();
  }, [handlePushResponse]);

  const toggleSave = (id: string) => {
    const wasSaved = savedIds.includes(id);
    setSavedIds((old) => wasSaved ? old.filter((saved) => saved !== id) : [...old, id]);
    if (backendModeEnabled()) {
      const action = wasSaved ? bookinnApi.account.removeBookmark(id) : bookinnApi.account.addBookmark(id);
      void action.catch((error) => {
        setSavedIds((old) => wasSaved ? [...old, id] : old.filter((saved) => saved !== id));
        showAppToast({ title: 'Unable to update saved stays', message: userFacingError(error, 'We could not update your saved stays. Please try again.'), kind: 'error' });
        if (__DEV__) console.warn('[BookInn] Bookmark update failed:', error);
      });
    }
  };
  const updateBooking = (patch: Partial<BookingDetails>) => setBooking((old) => ({ ...old, ...patch }));
  const selectProperty = (nextProperty: Property) => {
    setProperty(nextProperty);
    setSelectedRoomTypeId(undefined);
    setBooking((old) => ({ ...old, selectedRoomTypeId: undefined }));
    if (backendModeEnabled() && nextProperty.id && !nextProperty.id.startsWith('BK-')) {
      void bookinnApi.properties.get(nextProperty.id).then((result) => {
        const fresh = mapApiProperty(result.property);
        setProperty(fresh);
        setAvailableProperties((old) => [fresh, ...old.filter((item) => item.id !== fresh.id)]);
      }).catch((error) => { showAppToast({ title: 'Property details unavailable', message: userFacingError(error, 'We could not refresh this property. Please try again.'), kind: 'error' }); if (__DEV__) console.warn('[BookInn] Property detail refresh failed:', error); });
    }
  };
  const createListing = async (nextProperty: Property) => {
    if (backendModeEnabled()) {
      const generalPhotos = await Promise.all((nextProperty.photos || []).map((uri) => uploadLocalImage(uri, 'property')));
      const roomTypes = await Promise.all((nextProperty.roomTypes || []).map(async (room) => ({
        name: room.name, description: room.description, capacity: room.capacity ?? null, price: room.price,
        pricePeriod: room.pricePeriod, availableUnits: room.availableUnits, unitLabel: 'room', amenities: room.amenities,
        photos: await Promise.all((room.photos || []).map((uri) => uploadLocalImage(uri, 'room'))),
      })));
      const locationParts = nextProperty.area.split(',').map((part) => part.trim()).filter(Boolean);
      const city = locationParts.length > 1 ? locationParts[locationParts.length - 2] : locationParts[0] || nextProperty.area;
      const region = locationParts.length > 1 ? locationParts[locationParts.length - 1] : city;
      const created = await bookinnApi.properties.create({
        name: nextProperty.name, kind: nextProperty.kind as 'Apartment' | 'Hotel' | 'Hostel' | 'Guest house',
        description: nextProperty.description, address: nextProperty.location, area: locationParts[0], city, region,
        baths: nextProperty.baths, sqft: nextProperty.sqft, amenities: nextProperty.amenities, latitude: nextProperty.latitude ?? null, longitude: nextProperty.longitude ?? null, googlePlaceId: nextProperty.googlePlaceId ?? null,
        photos: generalPhotos.map((photo, index) => ({ url: photo.url, publicId: photo.publicId, isCover: index === 0 })),
        roomTypes,
      });
      const published = await bookinnApi.properties.publish(created.property.id);
      const mapped = mapApiProperty(published.property);
      setAvailableProperties((old) => [mapped, ...old.filter((item) => item.id !== mapped.id)]);
      setHostProperties((old) => [mapped, ...old.filter((item) => item.id !== mapped.id)]);
      setProperty(mapped);
      setSelectedRoomTypeId(mapped.roomTypes?.[0]?.id);
      return;
    }
    setAvailableProperties((old) => [nextProperty, ...old]);
    setHostProperties((old) => [nextProperty, ...old]);
    setProperty(nextProperty);
    setSelectedRoomTypeId(nextProperty.roomTypes?.[0]?.id);
  };
  const toStoredPhoto = async (uri: string, folder: 'property' | 'room') => {
    if (/^https?:\/\//i.test(uri)) return { url: uri };
    const uploaded = await uploadLocalImage(uri, folder);
    return { url: uploaded.url, publicId: uploaded.publicId };
  };

  const startNewListing = () => {
    setEditingProperty(null);
    navigate('createListing');
  };

  const startEditListing = (selected: Property) => {
    setEditingProperty(selected);
    navigate('createListing');
  };

  const updateListing = async (nextProperty: Property) => {
    const original = editingProperty;
    if (!original) throw new Error('The listing to edit could not be found. Please reopen it from My listings.');
    if (backendModeEnabled()) {
      const locationParts = nextProperty.area.split(',').map((part) => part.trim()).filter(Boolean);
      const city = locationParts.length > 1 ? locationParts[locationParts.length - 2] : locationParts[0] || nextProperty.area;
      const region = locationParts.length > 1 ? locationParts[locationParts.length - 1] : city;
      await bookinnApi.properties.update(nextProperty.id, {
        name: nextProperty.name,
        description: nextProperty.description,
        address: nextProperty.location,
        area: nextProperty.area,
        city,
        region,
        latitude: nextProperty.latitude ?? null,
        longitude: nextProperty.longitude ?? null,
        amenities: nextProperty.amenities,
      });

      const originalIds = new Set((original.roomTypes || []).map((room) => room.id));
      const nextIds = new Set((nextProperty.roomTypes || []).map((room) => room.id));
      for (const room of nextProperty.roomTypes || []) {
        const photos = await Promise.all((room.photos || []).map((uri) => toStoredPhoto(uri, 'room')));
        const payload = {
          name: room.name,
          description: room.description,
          capacity: room.capacity ?? null,
          price: room.price,
          pricePeriod: room.pricePeriod,
          availableUnits: room.availableUnits,
          unitLabel: 'room',
          amenities: room.amenities,
          photos,
        };
        if (originalIds.has(room.id)) {
          await bookinnApi.properties.updateRoomType(nextProperty.id, room.id, payload);
        } else {
          await bookinnApi.properties.addRoomType(nextProperty.id, payload);
        }
      }
      for (const oldRoom of original.roomTypes || []) {
        if (!nextIds.has(oldRoom.id)) await bookinnApi.properties.removeRoomType(nextProperty.id, oldRoom.id);
      }

      if (original.status !== 'Published' && (original.photos || []).length > 0) {
        await bookinnApi.properties.publish(nextProperty.id).catch((error) => {
          // A draft may remain a draft if it still lacks a valid general image or room stock.
          showAppToast({ title: 'Listing saved as draft', message: userFacingError(error, 'Your listing was saved, but could not be published yet. Review its photos and room details.'), kind: 'warning', durationMs: 5500 });
          if (__DEV__) console.warn('[BookInn] Draft listing was saved but could not be published:', error);
        });
      }
      const mine = await bookinnApi.properties.mine();
      const refreshed = mine.properties.map(mapApiProperty);
      const mapped = refreshed.find((item) => item.id === nextProperty.id);
      if (!mapped) throw new Error('The listing was updated, but it was not returned by your host listing directory.');
      setHostProperties(refreshed);
      setAvailableProperties((old) => [mapped, ...old.filter((item) => item.id !== mapped.id)]);
      setProperty(mapped);
      setSelectedRoomTypeId(mapped.roomTypes?.[0]?.id);
    } else {
      setHostProperties((old) => old.map((item) => item.id === nextProperty.id ? nextProperty : item));
      setAvailableProperties((old) => old.map((item) => item.id === nextProperty.id ? nextProperty : item));
      setProperty(nextProperty);
    }
    setEditingProperty(null);
  };

  const cancelRemoteBooking = async (bookingId: string) => {
    await bookinnApi.bookings.cancel(bookingId, 'Guest released unpaid booking hold from the app.');
    await refreshRemoteRoleData('guest');
  };

  const resolveHostApplication = async (id: string, status: HostApplicationStatus) => {
    if (backendModeEnabled()) {
      await bookinnApi.applications.decide(id, status === 'Approved' ? 'approved' : 'rejected');
      const refreshed = await bookinnApi.applications.adminQueue('');
      setHostApplications((refreshed as any).applications.map((item: any) => ({ id: item.id, applicantName: item.applicant_name, email: item.email, phone: item.phone, businessName: item.business_name, propertyTypes: item.property_types || [], submittedAt: item.created_at, status: item.status === 'approved' ? 'Approved' : item.status === 'rejected' ? 'Rejected' : 'Pending' })));
      return;
    }
    setHostApplications((old) => old.map((application) => application.id === id ? { ...application, status } : application));
  };

  const applySession = (session: { id: string; name: string; email: string; role: UserRole; hasHostAccess: boolean }) => {
    setRole(session.role);
    setHasHostAccess(session.hasHostAccess);
    setSessionReady(true);
    setUserId(session.id);
    setUserName(session.name);
    setUserEmail(session.email);
    setHistory([]);
    setScreen(session.role === 'admin' || session.role === 'host' ? 'hostDashboard' : 'home');
  };

  const handleSignIn = async (email: string, password: string) => {
    if (backendModeEnabled()) {
      const session = await signInRemote(email, password);
      applySession(session);
      void registerForBookInnPush().catch((error) => console.warn('[BookInn] Push registration skipped:', error));
      try {
        const response = await bookinnApi.properties.search({ limit: 50 });
        setAvailableProperties(response.properties.map(mapApiProperty));
      } catch { /* keep current cache */ }
      await refreshRemoteRoleData(session.role);
      return;
    }
    const approvedHostEmails = hostApplications.filter((application) => application.status === 'Approved').map((application) => application.email);
    applySession(await signInDemo(email, password, approvedHostEmails));
  };

  const handleSignUp = async (name: string, email: string, phone: string, password: string) => {
    if (backendModeEnabled()) {
      const response = await registerRemote({ name, email, phone, password });
      return { verificationRequired: response.emailVerificationRequired, developmentCode: response.developmentCode };
    }
    const session = { id: `demo-guest-${email.trim().toLowerCase()}`, name: name.split(' ')[0], email, role: 'guest' as UserRole, hasHostAccess: false };
    applySession(session);
    return { completed: true };
  };

  const handleVerifyEmail = async (email: string, code: string) => {
    const session = await verifyEmailRemote(email, code);
    applySession(session);
    void registerForBookInnPush().catch((error) => console.warn('[BookInn] Push registration skipped:', error));
    await refreshRemoteRoleData(session.role);
  };

  const handleActivateHost = async (email: string, code: string, password: string) => {
    if (!backendModeEnabled()) throw new Error('Connect the BookInn backend to activate an approved host account.');
    const session = await activateApprovedHostRemote(email, code, password);
    applySession(session);
    void registerForBookInnPush().catch((error) => console.warn('[BookInn] Push registration skipped:', error));
    await refreshRemoteRoleData('host');
  };

  const handlePasswordResetRequest = async (email: string) => {
    if (!backendModeEnabled()) return '246810';
    const response = await bookinnApi.auth.requestPasswordReset(email);
    return response.developmentCode;
  };

  const handlePasswordResetConfirm = async (email: string, code: string, password: string) => {
    if (!backendModeEnabled()) return;
    await bookinnApi.auth.confirmPasswordReset(email, code, password);
  };

  const handleSignOut = async () => {
    try {
      if (backendModeEnabled()) {
        await unregisterBookInnPush().catch((error) => { if (__DEV__) console.warn('[BookInn] Push device could not be unregistered:', error); });
        await signOutRemote();
      }
    } finally {
      setRole('guest');
      setHasHostAccess(false);
      setUserId('');
      setUserName('');
      setUserEmail('');
      setRemoteBookings([]);
      setRemoteStays([]);
      setRemoteNotifications([]);
      setSavedIds([]);
      setHostProperties([]);
      setHostApplications([]);
      setHistory([]);
      setScreen('signin');
    }
  };

  const savePersonalDetails = async (name: string, phone: string) => {
    if (backendModeEnabled()) {
      const result = await bookinnApi.auth.updateProfile({ name: name.trim(), phone: phone.trim() || null });
      setUserName(result.user.name);
      setUserEmail(result.user.email);
      return;
    }
    setUserName(name.trim());
  };

  const handleMessageHost = async (selected: Property) => {
    if (!backendModeEnabled()) {
      navigate('messages');
      return;
    }

    // The API only allows authenticated guests to start a property enquiry.
    // Confirm/refresh the session before making the write request.
    if (!userId || userId.startsWith('demo-')) {
      showAppToast({
        title: 'Sign in to message the host',
        message: 'Please sign in to your BookInn account. Tap this message to continue.',
        kind: 'warning',
        durationMs: 5500,
        onPress: () => navigate('signin'),
      });
      return;
    }

    try {
      // The API client attaches the current bearer token and coordinates refresh
      // if this request receives 401. Avoid a separate /auth/me preflight here:
      // it adds another protected request and can race with other startup calls.
      const started = await bookinnApi.messages.start({
        propertyId: selected.id,
        message: `Hello, I am interested in ${selected.name}. Please share more information about availability and the room options.`,
      }) as { conversationId?: string };
      if (started.conversationId) setPendingMessageConversationId(started.conversationId);
      navigate('messages');
    } catch (error) {
      if (error instanceof ApiClientError && error.status === 401) {
        showAppToast({
          title: 'Sign-in required',
          message: 'Please sign in again to message this host. Tap to continue.',
          kind: 'warning',
          durationMs: 5500,
          onPress: () => navigate('signin'),
        });
        return;
      }
      const message = error instanceof ApiClientError && error.status === 403
        ? 'This account cannot start a guest enquiry. Please use a guest account.'
        : 'We could not start your conversation. Please check your connection and try again.';
      showAppToast({ title: 'Unable to message host', message, kind: 'error' });
    }
  };

  const startBooking = () => {
    const checkIn = new Date();
    checkIn.setDate(checkIn.getDate() + 7);
    const checkOut = new Date(checkIn);
    checkOut.setDate(checkOut.getDate() + 4);
    setBooking({ checkIn: checkIn.toDateString(), checkOut: checkOut.toDateString(), guests: 2, paymentMethod: 'Mobile Money', selectedRoomTypeId });
    navigate('booking');
  };

  const completeBooking = async (payment?: { method: 'mobile_money' | 'card' | 'bank_transfer'; phone?: string; provider?: 'mtn' | 'atl' | 'vod' }) => {
    if (backendModeEnabled()) {
      if (!booking.selectedRoomTypeId) throw new Error('Select a room type before confirming the booking.');
      const checkIn = toDateOnly(booking.checkIn);
      const checkOut = toDateOnly(booking.checkOut);
      const availability = await bookinnApi.bookings.availability(booking.selectedRoomTypeId, checkIn, checkOut, 1) as { available: boolean; availableUnits: number };
      if (!availability.available) throw new Error(`This room type is no longer available for those dates. ${availability.availableUnits} unit(s) remain.`);
      const created = await bookinnApi.bookings.create({
        roomTypeId: booking.selectedRoomTypeId, checkIn, checkOut,
        guests: booking.guests, units: 1, paymentMethod: payment?.method || 'mobile_money',
      });
      setActiveRemoteBookingId(created.booking.id);
      if (process.env.EXPO_PUBLIC_ENABLE_PAYMENTS !== 'true') {
        // Zero-cost mode: create a temporary unpaid hold only. Never call a payment provider.
        setActiveRemotePaymentReference(null);
        setBookingHoldExpiresAt((created.booking as any).holdExpiresAt || null);
        setBookingHoldCreated(true);
        await refreshRemoteRoleData('guest');
        return;
      }
      const paymentResult = await bookinnApi.payments.initialize({
        bookingId: created.booking.id, method: payment?.method || 'mobile_money', phone: payment?.phone, provider: payment?.provider,
      });
      setActiveRemotePaymentReference(paymentResult.payment.reference);
      if ((paymentResult as any).alreadyPaid || paymentResult.payment.status === 'success') {
        setBookingConfirmed(true);
        return;
      }
      // The mobile-money flow requires the guest to approve the prompt on their phone.
      // Card/bank payments continue through the provider authorization URL.
      if (paymentResult.payment.authorizationUrl) await Linking.openURL(paymentResult.payment.authorizationUrl);
      return;
    }
    const id = `BOOKING-${Date.now()}`;
    setStays((old) => [...old, { id, propertyId: property.id, checkIn: booking.checkIn, checkOut: booking.checkOut, reviewed: false }]);
    if (booking.selectedRoomTypeId) {
      const updatedProperty = { ...property, roomTypes: property.roomTypes?.map((room) => room.id === booking.selectedRoomTypeId ? { ...room, availableUnits: Math.max(0, room.availableUnits - 1) } : room) };
      updatedProperty.rooms = updatedProperty.roomTypes?.reduce((sum, room) => sum + room.availableUnits, 0) ?? updatedProperty.rooms;
      setProperty(updatedProperty);
      setAvailableProperties((old) => old.map((item) => item.id === updatedProperty.id ? updatedProperty : item));
    }
    setActiveReviewBookingId(id);
    setBookingConfirmed(true);
  };

  const verifyRemotePayment = async () => {
    if (!activeRemotePaymentReference) throw new Error('There is no payment reference to verify.');
    const result = await bookinnApi.payments.verify(activeRemotePaymentReference) as { status: string; bookingId?: string; providerMessage?: string };
    if (result.status !== 'success') {
      if (result.status === 'refunded') throw new Error('The payment was refunded because the booking could not be confirmed.');
      if (result.status === 'refund_pending' || result.status === 'refund_action_required') throw new Error('The booking hold expired after payment. A refund is being processed; contact BookInn support if it does not arrive.');
      throw new Error(result.providerMessage || 'Payment is still pending. Approve the prompt and check again.');
    }
    setBookingConfirmed(true);
  };

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const reviewRequests = useMemo(() => {
    const local = stays.filter((stay) => {
      const checkout = new Date(stay.checkOut); checkout.setHours(0, 0, 0, 0);
      return !stay.reviewed && Number.isFinite(checkout.getTime()) && checkout <= today;
    }).map((stay) => ({ id: stay.id, property: availableProperties.find((p) => p.id === stay.propertyId) ?? property, checkOut: stay.checkOut }));
    const remote = remoteStays.filter((stay) => {
      const checkout = new Date(stay.check_out); checkout.setHours(0, 0, 0, 0);
      return !stay.review_id && ['confirmed', 'checked_in', 'completed'].includes(stay.status) && Number.isFinite(checkout.getTime()) && checkout <= today;
    }).map((stay) => ({ id: stay.id, property: availableProperties.find((p) => p.id === stay.property_id) ?? { ...property, id: stay.property_id, name: stay.property_name }, checkOut: stay.check_out }));
    return [...remote, ...local];
  }, [stays, remoteStays, property, availableProperties]);

  useEffect(() => {
    if (screen === 'notifications' && reviewRequests.length) {
      setReadReviewNotificationIds((old) => Array.from(new Set([...old, ...reviewRequests.map((request) => request.id)])));
    }
  }, [screen, reviewRequests]);
  const unreadReviewNotifications = reviewRequests.filter((request) => !readReviewNotificationIds.includes(request.id)).length;

  const onStartReview = (request: { id: string; property: Property; checkOut: string }) => {
    setActiveReviewBookingId(request.id);
    setProperty(request.property);
    navigate('review');
  };
  const onReviewSubmitted = async (rating = 5, body = '') => {
    if (!activeReviewBookingId) throw new Error('There is no completed booking selected for review.');
    if (backendModeEnabled()) {
      await bookinnApi.reviews.create({ bookingId: activeReviewBookingId, rating, body });
      setRemoteStays((old) => old.map((stay) => stay.id === activeReviewBookingId ? { ...stay, review_id: 'submitted' } : stay));
    } else setStays((old) => old.map((stay) => stay.id === activeReviewBookingId ? { ...stay, reviewed: true } : stay));
    setActiveReviewBookingId(null);
  };
  const canReview = !!activeReviewBookingId && reviewRequests.some((request) => request.id === activeReviewBookingId);

  const common = {
    navigate, goBack, property, onSelectProperty: selectProperty, savedIds, availableProperties, selectedRoomTypeId,
    onSelectRoomType: (id: string) => {
      const room = property.roomTypes?.find((item) => item.id === id);
      setSelectedRoomTypeId(id);
      updateBooking({ selectedRoomTypeId: id, guests: room?.capacity ? Math.min(booking.guests, room.capacity) : booking.guests });
    },
    onToggleSave: toggleSave, booking, updateBooking,
    onBookingComplete: completeBooking, onVerifyRemotePayment: verifyRemotePayment, remotePaymentPending: !!activeRemotePaymentReference && !bookingConfirmed, remoteBookingId: activeRemoteBookingId || undefined, searchFilters, onApplyFilters: setSearchFilters,
    paymentsEnabled: !backendModeEnabled() || process.env.EXPO_PUBLIC_ENABLE_PAYMENTS === 'true',
    bookingHoldCreated, bookingHoldExpiresAt, onCloseBookingHold: () => setBookingHoldCreated(false),
    onViewBookings: () => { setBookingHoldCreated(false); navigate('guestBookings'); },
    remoteMode: backendModeEnabled(), onSearchProperties: searchRemoteProperties, onSignOut: handleSignOut,
    onViewBookingTicket: (id: string) => { setActiveRemoteBookingId(id); navigate('ticket'); },
    onMessageHost: handleMessageHost, onSaveProfile: savePersonalDetails, remoteStays,
    currentRole: role, currentUserId: userId, userName, userEmail, onSetRole: setRole, hasHostAccess,
    notificationsCount: unreadNotifications + unreadReviewNotifications,
    homeLoading, homeError, onRefresh: refreshHome, onClearHomeError: () => setHomeError(''),
    initialConversationId: pendingMessageConversationId,
    onInitialConversationHandled: () => setPendingMessageConversationId(null),
    bookingConfirmed, onCloseBookingSuccess: () => setBookingConfirmed(false),
    onViewTicket: () => { setBookingConfirmed(false); navigate('ticket'); },
    canReview, onReviewSubmitted,
    onCreateListing: createListing, onUpdateListing: updateListing, editingProperty, onEditListing: startEditListing, onNewListing: startNewListing,
    onCancelBooking: cancelRemoteBooking, hostApplications, onResolveHostApplication: resolveHostApplication,
    remoteBookings, remoteNotifications, hostProperties, hostAvailableProperties: hostProperties,
  };

  let content: React.ReactNode;
  switch (screen) {
    case 'onboarding': content = <OnboardingScreen navigate={navigate} />; break;
    case 'signin': content = <SignInScreen navigate={navigate} onSignIn={handleSignIn} />; break;
    case 'signup': content = <SignUpScreen navigate={navigate} onSignUp={handleSignUp} onVerifyEmail={handleVerifyEmail} />; break;
    case 'forgot': content = <ForgotPasswordScreen navigate={navigate} onRequestReset={handlePasswordResetRequest} onConfirmReset={handlePasswordResetConfirm} />; break;
    case 'hostActivate': content = <HostActivationScreen navigate={navigate} onActivateHost={handleActivateHost} />; break;
    case 'home': content = <HomeScreen {...common} />; break;
    case 'search': content = <SearchScreen {...common} />; break;
    case 'filters': content = <FilterScreen {...common} />; break;
    case 'property': content = <PropertyDetailsScreen {...common} onStartBooking={startBooking} />; break;
    case 'gallery': content = <GalleryScreen {...common} />; break;
    case 'location': content = <LocationScreen {...common} />; break;
    case 'reviews': content = <ReviewsScreen {...common} />; break;
    case 'notifications': content = <NotificationsScreen {...common} reviewRequests={reviewRequests} onStartReview={onStartReview} onNotificationPress={(notification) => { const data = notification.data && typeof notification.data === 'object' ? notification.data as Record<string, unknown> : {}; const conversationId = typeof data.conversationId === 'string' ? data.conversationId : ''; if (conversationId && role !== 'admin') { setPendingMessageConversationId(conversationId); navigate('messages'); } }} />; break;
    case 'booking': content = <BookingScreen {...common} />; break;
    case 'payment': content = <PaymentScreen {...common} />; break;
    case 'ticket': content = <TicketScreen {...common} />; break;
    case 'review': content = <ReviewScreen {...common} />; break;
    case 'bookmarks': content = <BookmarksScreen {...common} />; break;
    case 'guestBookings': content = <GuestBookingsScreen {...common} />; break;
    case 'profile': content = <ProfileScreen {...common} />; break;
    case 'personalDetails': content = <AccountMenuScreen title="Personal details" navigate={navigate} goBack={goBack} userName={userName} userEmail={userEmail} onSaveProfile={savePersonalDetails} />; break;
    case 'travelHistory': content = <AccountMenuScreen title="Travel history" navigate={navigate} goBack={goBack} remoteMode={backendModeEnabled()} remoteStays={remoteStays} />; break;
    case 'settings': content = <AccountMenuScreen title="General settings" navigate={navigate} goBack={goBack} />; break;
    case 'paymentDetails': content = <AccountMenuScreen title="Payment details" navigate={navigate} goBack={goBack} />; break;
    case 'help': content = <AccountMenuScreen title="Help and support" navigate={navigate} goBack={goBack} />; break;
    case 'hostDashboard': content = <HostDashboardScreen {...common} />; break;
    case 'hostListings': content = <HostListingsScreen {...common} />; break;
    case 'createListing': content = <CreateListingScreen {...common} />; break;
    case 'messages': content = <MessagesScreen {...common} />; break;
    case 'hostInsights': content = <HostInsightsScreen {...common} />; break;
    case 'adminUsers': content = <AdminUsersScreen {...common} />; break;
    case 'adminApprovals': content = <AdminApprovalsScreen {...common} />; break;
    case 'adminBookings': content = <AdminBookingsScreen {...common} />; break;
    case 'hostSettings': case 'hostProfile': content = <HostProfileScreen {...common} />; break;
    default: content = role === 'host' || role === 'admin' ? <HostDashboardScreen {...common} /> : <HomeScreen {...common} />;
  }

  const guestTab = role === 'guest' ? TAB_GUEST[screen] : undefined;
  const hostScreenList = ['hostDashboard', 'hostListings', 'hostInsights', 'messages', 'hostProfile'];
  const adminScreenList = ['hostDashboard', 'adminApprovals', 'adminUsers', 'adminBookings'];
  const showHostTabs = role === 'host' && hostScreenList.includes(screen) || role === 'admin' && adminScreenList.includes(screen);

  if (fontError && __DEV__) console.warn('[BookInn] A display font could not be loaded; using system fonts.', fontError);
  if (!fontsLoaded && !fontError) return null;

  return (
    <AppErrorBoundary>
      <SafeAreaProvider>
        <View style={styles.appRoot}>
          <StatusBar barStyle="dark-content" />
          {content}
          {guestTab ? guestBottomTabs(guestTab, navigate) : null}
          {showHostTabs ? <HostBottomTabs active={screen} navigate={navigate} admin={role === 'admin'} /> : null}
          <ToastBannerHost />
        </View>
      </SafeAreaProvider>
    </AppErrorBoundary>
  );
}

const styles = StyleSheet.create({
  appRoot: { flex: 1, backgroundColor: theme.colors.background },
  hostTabs: { position: 'absolute', bottom: 0, left: 0, right: 0, minHeight: 66, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: theme.colors.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingTop: 5 },
  hostTabItem: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4 },
});
