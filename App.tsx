import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View, StatusBar } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import { Ionicons } from '@expo/vector-icons';
import { theme } from './src/theme';
import { initialHostApplications, properties } from './src/data';
import type { BookingDetails, HostApplicationStatus, Property, ScreenName, SearchFilters, UserRole } from './src/types';
import { signInDemo } from './src/services/auth';
import { AppText } from './src/components/UI';
import {
  AccountMenuScreen, BookmarksScreen, BookingScreen, FilterScreen, ForgotPasswordScreen,
  GalleryScreen, LocationScreen, GuestBookingsScreen, HomeScreen, OnboardingScreen,
  PaymentScreen, ProfileScreen, PropertyDetailsScreen, ReviewScreen, ReviewsScreen,
  SearchScreen, SignInScreen, SignUpScreen, TicketScreen, NotificationsScreen, guestBottomTabs,
} from './src/screens/GuestScreens';
import {
  AdminApprovalsScreen, AdminBookingsScreen, AdminUsersScreen, CreateListingScreen,
  HostDashboardScreen, HostInsightsScreen, HostListingsScreen, HostProfileScreen, MessagesScreen,
} from './src/screens/HostScreens';

type LocalStay = { id: string; propertyId: string; checkIn: string; checkOut: string; reviewed: boolean };

const TAB_GUEST: Partial<Record<ScreenName, 'home' | 'bookmarks' | 'bookings' | 'profile'>> = {
  home: 'home', bookmarks: 'bookmarks', guestBookings: 'bookings', profile: 'profile',
};
const HOST_ROUTES = new Set<ScreenName>(['hostDashboard', 'hostListings', 'createListing', 'messages', 'hostInsights', 'hostSettings', 'hostProfile']);
const ADMIN_ROUTES = new Set<ScreenName>(['adminUsers', 'adminApprovals', 'adminBookings']);
const ADMIN_ALLOWED_ROUTES = new Set<ScreenName>(['hostDashboard', 'adminUsers', 'adminApprovals', 'adminBookings']);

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
  const [availableProperties, setAvailableProperties] = useState<Property[]>(properties);
  const [selectedRoomTypeId, setSelectedRoomTypeId] = useState<string | undefined>(undefined);
  const [hostApplications, setHostApplications] = useState(initialHostApplications);
  const [savedIds, setSavedIds] = useState<string[]>(['BK-002']);
  const [searchFilters, setSearchFilters] = useState<SearchFilters>({ kind: 'All', minPrice: '', maxPrice: '', rating: 'Any', amenities: [] });
  const [booking, setBooking] = useState<BookingDetails>(() => {
    const checkIn = new Date();
    checkIn.setDate(checkIn.getDate() + 7);
    const checkOut = new Date(checkIn);
    checkOut.setDate(checkOut.getDate() + 4);
    return { checkIn: checkIn.toDateString(), checkOut: checkOut.toDateString(), guests: 2, paymentMethod: 'Mobile Money' };
  });
  const [bookingConfirmed, setBookingConfirmed] = useState(false);
  const [stays, setStays] = useState<LocalStay[]>([]);
  const [activeReviewBookingId, setActiveReviewBookingId] = useState<string | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [readReviewNotificationIds, setReadReviewNotificationIds] = useState<string[]>([]);

  const navigate = useCallback((next: ScreenName) => {
    if (next === 'notifications') setUnreadNotifications(0);
    if (role === 'admin' && HOST_ROUTES.has(next) && !ADMIN_ALLOWED_ROUTES.has(next)) {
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

  const toggleSave = (id: string) => setSavedIds((old) => old.includes(id) ? old.filter((saved) => saved !== id) : [...old, id]);
  const updateBooking = (patch: Partial<BookingDetails>) => setBooking((old) => ({ ...old, ...patch }));
  const selectProperty = (nextProperty: Property) => {
    setProperty(nextProperty);
    setSelectedRoomTypeId(undefined);
    setBooking((old) => ({ ...old, selectedRoomTypeId: undefined }));
  };
  const createListing = (nextProperty: Property) => {
    setAvailableProperties((old) => [nextProperty, ...old]);
    setProperty(nextProperty);
    setSelectedRoomTypeId(nextProperty.roomTypes?.[0]?.id);
  };
  const resolveHostApplication = (id: string, status: HostApplicationStatus) => {
    setHostApplications((old) => old.map((application) => application.id === id ? { ...application, status } : application));
  };

  const handleSignIn = async (email: string, password: string) => {
    const approvedHostEmails = hostApplications.filter((application) => application.status === 'Approved').map((application) => application.email);
    const session = await signInDemo(email, password, approvedHostEmails);
    setRole(session.role);
    setHasHostAccess(session.hasHostAccess);
    setUserId(session.id);
    setUserName(session.name);
    setUserEmail(session.email);
    setHistory([]);
    setScreen(session.role === 'admin' || session.role === 'host' ? 'hostDashboard' : 'home');
  };

  const handleSignUp = (name: string, email: string) => {
    setRole('guest');
    setHasHostAccess(false);
    setUserId(`demo-guest-${email.trim().toLowerCase()}`);
    setUserName(name.split(' ')[0]);
    setUserEmail(email);
    setHistory([]);
    setScreen('home');
  };

  const startBooking = () => {
    const checkIn = new Date();
    checkIn.setDate(checkIn.getDate() + 7);
    const checkOut = new Date(checkIn);
    checkOut.setDate(checkOut.getDate() + 4);
    setBooking({ checkIn: checkIn.toDateString(), checkOut: checkOut.toDateString(), guests: 2, paymentMethod: 'Mobile Money', selectedRoomTypeId });
    navigate('booking');
  };

  const completeBooking = () => {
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

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const reviewRequests = useMemo(() => stays.filter((stay) => {
    const checkout = new Date(stay.checkOut);
    checkout.setHours(0, 0, 0, 0);
    return !stay.reviewed && Number.isFinite(checkout.getTime()) && checkout <= today;
  }).map((stay) => ({ id: stay.id, property: availableProperties.find((p) => p.id === stay.propertyId) ?? property, checkOut: stay.checkOut })), [stays, property, availableProperties]);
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
  const onReviewSubmitted = () => {
    if (activeReviewBookingId) setStays((old) => old.map((stay) => stay.id === activeReviewBookingId ? { ...stay, reviewed: true } : stay));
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
    onBookingComplete: completeBooking, searchFilters, onApplyFilters: setSearchFilters,
    currentRole: role, currentUserId: userId, userName, userEmail, onSetRole: setRole, hasHostAccess,
    notificationsCount: unreadNotifications + unreadReviewNotifications,
    bookingConfirmed, onCloseBookingSuccess: () => setBookingConfirmed(false),
    onViewTicket: () => { setBookingConfirmed(false); navigate('ticket'); },
    canReview, onReviewSubmitted,
    onCreateListing: createListing, hostApplications, onResolveHostApplication: resolveHostApplication,
  };

  let content: React.ReactNode;
  switch (screen) {
    case 'onboarding': content = <OnboardingScreen navigate={navigate} />; break;
    case 'signin': content = <SignInScreen navigate={navigate} onSignIn={handleSignIn} />; break;
    case 'signup': content = <SignUpScreen navigate={navigate} onSignUp={handleSignUp} />; break;
    case 'forgot': content = <ForgotPasswordScreen navigate={navigate} />; break;
    case 'home': content = <HomeScreen {...common} />; break;
    case 'search': content = <SearchScreen {...common} />; break;
    case 'filters': content = <FilterScreen {...common} />; break;
    case 'property': content = <PropertyDetailsScreen {...common} onStartBooking={startBooking} />; break;
    case 'gallery': content = <GalleryScreen {...common} />; break;
    case 'location': content = <LocationScreen {...common} />; break;
    case 'reviews': content = <ReviewsScreen {...common} />; break;
    case 'notifications': content = <NotificationsScreen {...common} reviewRequests={reviewRequests} onStartReview={onStartReview} />; break;
    case 'booking': content = <BookingScreen {...common} />; break;
    case 'payment': content = <PaymentScreen {...common} />; break;
    case 'ticket': content = <TicketScreen {...common} />; break;
    case 'review': content = <ReviewScreen {...common} />; break;
    case 'bookmarks': content = <BookmarksScreen {...common} />; break;
    case 'guestBookings': content = <GuestBookingsScreen {...common} />; break;
    case 'profile': content = <ProfileScreen {...common} />; break;
    case 'personalDetails': content = <AccountMenuScreen title="Personal details" navigate={navigate} goBack={goBack} />; break;
    case 'travelHistory': content = <AccountMenuScreen title="Travel history" navigate={navigate} goBack={goBack} />; break;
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

  if (fontError) throw fontError;
  if (!fontsLoaded) return null;

  return (
    <SafeAreaProvider>
      <View style={styles.appRoot}>
        <StatusBar barStyle="dark-content" />
        {content}
        {guestTab ? guestBottomTabs(guestTab, navigate) : null}
        {showHostTabs ? <HostBottomTabs active={screen} navigate={navigate} admin={role === 'admin'} /> : null}
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  appRoot: { flex: 1, backgroundColor: theme.colors.background },
  hostTabs: { position: 'absolute', bottom: 0, left: 0, right: 0, minHeight: 66, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: theme.colors.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingTop: 5 },
  hostTabItem: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4 },
});
