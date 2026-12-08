import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Image,
  RefreshControl,
  ImageBackground,
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  TextInput,
  View,
  type ImageSourcePropType,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { OpenStreetMapView } from '../components/OpenStreetMapView';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { theme } from '../theme';
import { categories, paymentMethods, properties } from '../data';
import { calculateNights, calculateRoomCharge, filterProperties } from '../utils';
import type { BookingDetails, Property, RoomType, ScreenName, SearchFilters, UserRole } from '../types';
import {
  AppText,
  BottomTabs,
  Chip,
  Divider,
  InputField,
  PageFooterSpace,
  PrimaryButton,
  PropertyCard,
  PropertyCardSkeleton,
  ScreenShell,
  SectionHeading,
  SurfaceCard,
  TopBar,
  propertyImages,
  propertyImageSource,
} from '../components/UI';
import { bookinnApi, isBackendMode } from '../services/api';
import { userFacingError } from '../errorMessages';
import { showAppToast } from '../services/toast';

function notifyGuestError(title: string, message: string): void {
  if (!message.trim()) return;
  showAppToast({ title, message, kind: 'error' });
}

export type GuestBaseProps = {
  navigate: (screen: ScreenName) => void;
  goBack: () => void;
  property: Property;
  availableProperties?: Property[];
  selectedRoomTypeId?: string;
  onSelectRoomType?: (id: string) => void;
  onSelectProperty: (property: Property) => void;
  savedIds: string[];
  onToggleSave: (id: string) => void;
  booking: BookingDetails;
  searchFilters: SearchFilters;
  onApplyFilters: (filters: SearchFilters) => void;
  updateBooking: (patch: Partial<BookingDetails>) => void;
  onBookingComplete: (payment?: { method: 'mobile_money' | 'card' | 'bank_transfer'; phone?: string; provider?: 'mtn' | 'atl' | 'vod' }) => void | Promise<void>;
  onVerifyRemotePayment?: () => Promise<void>;
  remotePaymentPending?: boolean;
  remoteBookingId?: string;
  currentRole: UserRole;
  userName: string;
  userEmail?: string;
  onSetRole: (role: UserRole) => void;
  hasHostAccess?: boolean;
  notificationsCount?: number;
  remoteBookings?: Array<Record<string, unknown>>;
  remoteNotifications?: Array<Record<string, unknown>>;
  bookingConfirmed?: boolean;
  onCloseBookingSuccess?: () => void;
  onViewTicket?: () => void;
  canReview?: boolean;
  onReviewSubmitted?: (rating?: number, body?: string) => void | Promise<void>;
  paymentsEnabled?: boolean;
  bookingHoldCreated?: boolean;
  bookingHoldExpiresAt?: string | null;
  onCloseBookingHold?: () => void;
  onViewBookings?: () => void;
  remoteMode?: boolean;
  onSearchProperties?: (query: string, category: string, filters: SearchFilters) => Promise<void>;
  onSignOut?: () => void | Promise<void>;
  onViewBookingTicket?: (bookingId: string) => void;
  onCancelBooking?: (bookingId: string) => void | Promise<void>;
  onMessageHost?: (property: Property) => void | Promise<void>;
  onSaveProfile?: (name: string, phone: string) => void | Promise<void>;
  remoteStays?: Array<Record<string, unknown>>;
};

export type ReviewRequest = {
  id: string;
  property: Property;
  checkOut: string;
};

export function OnboardingScreen({ navigate }: Pick<GuestBaseProps, 'navigate'>) {
  const [slide, setSlide] = useState(0);
  const slides = [
    { title: 'Find Your Perfect Stay in Ghana.', image: require('../../assets/images/house-search.png') },
    { title: 'Create and manage your property seamlessly.', image: require('../../assets/images/dashboard-illustration.png') },
  ];
  return (
    <ScreenShell scroll={false} showPattern={false} contentStyle={styles.onboardingWrap} background="#FCFDFC">
      <View style={styles.logoCenter}>

      </View>
      <View style={styles.onboardingArtWrap}>
        <Image source={slides[slide].image} style={styles.onboardingArt} resizeMode="contain" />
      </View>
      <View style={styles.onboardingText}>
        <AppText size={30} weight="500" center style={{lineHeight: 32, fontFamily: 'CeraPro-Medium'}}>{slides[slide].title}</AppText>
      </View>
      <View style={styles.dots}>
        {slides.map((_, index) => <View key={index} style={[styles.dot, slide === index && styles.dotActive]} />)}
      </View>
      <View style={styles.onboardingActions}>
        <Pressable onPress={() => navigate('signin')}><AppText color={theme.colors.muted} weight="600">Skip</AppText></Pressable>
        <PrimaryButton title={slide === 0 ? 'Next' : 'Get started'} onPress={() => slide === 0 ? setSlide(1) : navigate('signin')} style={{ minWidth: 142 }} />
      </View>
    </ScreenShell>
  );
}

export function SignInScreen({ navigate, onSignIn }: {
  navigate: (screen: ScreenName) => void;
  onSignIn: (email: string, password: string) => Promise<void>;
}) {
  const [email, setEmail] = useState(() => isBackendMode() ? '' : 'guest@bookinn.demo');
  const [password, setPassword] = useState(() => isBackendMode() ? '' : 'password123');
  const [showPassword, setShowPassword] = useState(false);
  const setError = (message: string) => notifyGuestError('Sign-in issue', message);
  const [loading, setLoading] = useState(false);
  const submit = async () => {
    setError('');
    if (!email.trim().includes('@') || password.trim().length < 6) {
      setError('Enter a valid email and a password of at least 6 characters.');
      return;
    }
    setLoading(true);
    try { await onSignIn(email.trim(), password); }
    catch (e) { setError(userFacingError(e, 'We could not sign you in. Check your details and try again.')); }
    finally { setLoading(false); }
  };
  return (
    <ScreenShell contentStyle={styles.authContent} background="#ffffff">
      <View style={styles.authHero}>
        <AppText size={43} weight="500" style={{ marginTop: 60, fontFamily: 'CeraPro-Medium'}}>Hello!</AppText>
        <AppText size={35} weight="500" style={{ marginTop: -10, fontFamily: 'CeraPro-Medium', marginBottom: 30}}>Welcome to <AppText size={35} color={theme.colors.primaryDark} weight="500">Bookinn</AppText></AppText>
      </View>
      <InputField label="" icon="mail-outline" value={email} onChangeText={setEmail} keyboardType="email-address" placeholder="Email" autoCapitalize="none" />
      <InputField label="" icon="lock-closed-outline" value={password} onChangeText={setPassword} placeholder="Password" secureTextEntry={!showPassword}
        right={<Pressable onPress={() => setShowPassword(!showPassword)}><Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={19} color={theme.colors.muted} /></Pressable>} />
      <View style={styles.authOptions}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><View style={styles.rememberCheck} /><AppText size={15} color={theme.colors.muted}>Remember me</AppText></View>
        <Pressable onPress={() => navigate('forgot')}><AppText size={15} weight="500" color={theme.colors.inkSoft}>Forgot Password?</AppText></Pressable>
      </View>
      <PrimaryButton title="Sign in" loading={loading} onPress={submit} />
      <View style={styles.authFoot}>
        <AppText size={17} color={theme.colors.muted}>Don't have an account? </AppText>
        <Pressable onPress={() => navigate('signup')}><AppText size={15} color={theme.colors.primaryDark} weight="700">Sign Up</AppText></Pressable>
      </View>
      <Pressable onPress={() => navigate('hostActivate')} style={{ alignSelf: 'center', marginTop: 14, paddingVertical: 7 }}>
        <AppText size={12} color={theme.colors.primaryDark} weight="700">Approved as a host? Activate your account</AppText>
      </Pressable>
      <View style={styles.orRow}><View style={styles.orLine} /><AppText size={17} color={theme.colors.muted}>or continue with</AppText><View style={styles.orLine} /></View>
      <View style={styles.socialRow}>
        {[{ icon: 'logo-facebook' as const, label: 'Facebook' }, { icon: 'logo-google' as const, label: 'Google' }, { icon: 'logo-apple' as const, label: 'Apple' }].map((item) => (
          <Pressable key={item.label} style={styles.socialButton} onPress={() => showAppToast({ title: `${item.label} sign-in`, message: 'This sign-in option is not available yet.', kind: 'info' })}>
            <Ionicons name={item.icon} size={20} color={theme.colors.ink} />
          </Pressable>
        ))}
      </View>
      
    </ScreenShell>
  );
}

export function SignUpScreen({ navigate, onSignUp, onVerifyEmail }: {
  navigate: (screen: ScreenName) => void;
  onSignUp: (name: string, email: string, phone: string, password: string) => Promise<{ verificationRequired?: boolean; developmentCode?: string; completed?: boolean } | void>;
  onVerifyEmail: (email: string, code: string) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('+233 ');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [code, setCode] = useState('');
  const [verificationRequired, setVerificationRequired] = useState(false);
  const [developmentCode, setDevelopmentCode] = useState('');
  const setError = (message: string) => notifyGuestError('Account issue', message);
  const [loading, setLoading] = useState(false);
  const submit = async () => {
    setError('');
    if (!name.trim() || !email.includes('@') || password.length < 8) return setError('Enter your name, a valid email and a password of at least 8 characters.');
    if (password !== confirm) return setError('Your passwords do not match.');
    setLoading(true);
    try {
      const result = await onSignUp(name.trim(), email.trim(), phone.trim(), password);
      if (result?.verificationRequired) {
        setVerificationRequired(true);
        setDevelopmentCode(result.developmentCode || '');
      }
    } catch (e) { setError(userFacingError(e, 'We could not create your account. Please try again.')); }
    finally { setLoading(false); }
  };
  const verify = async () => {
    setError('');
    if (!/^\d{6}$/.test(code.trim())) return setError('Enter the six-digit verification code.');
    setLoading(true);
    try { await onVerifyEmail(email.trim(), code.trim()); }
    catch (e) { setError(userFacingError(e, 'Email verification failed. Check the code and try again.')); }
    finally { setLoading(false); }
  };
  return (
    <ScreenShell contentStyle={styles.authContent}>
      <TopBar title={verificationRequired ? 'Verify email' : 'Create Account'} onBack={() => verificationRequired ? setVerificationRequired(false) : navigate('signin')} />
      {!verificationRequired ? <>
        <InputField label="" icon="person-outline" value={name} onChangeText={setName} placeholder="Name" autoCapitalize="words" />
        <InputField label="" icon="mail-outline" value={email} onChangeText={setEmail} placeholder="Email" keyboardType="email-address" autoCapitalize="none" />
        <InputField label="" icon="call-outline" value={phone} onChangeText={setPhone} placeholder="Phone number" keyboardType="phone-pad" />
        <InputField label="" icon="lock-closed-outline" value={password} onChangeText={setPassword} placeholder="Password (8+ characters)" secureTextEntry />
        <InputField label="" icon="lock-closed-outline" value={confirm} onChangeText={setConfirm} placeholder="Confirm password" secureTextEntry />
        <PrimaryButton title="Sign up" loading={loading} onPress={submit} style={{marginTop: 12}} />
        <View style={styles.authFoot}><AppText size={17} color={theme.colors.muted}>Already have an account? </AppText><Pressable onPress={() => navigate('signin')}><AppText size={17} color={theme.colors.primaryDark} weight="700">Sign in</AppText></Pressable></View>
      </> : <>
        <View style={{ marginTop: 24, marginBottom: 18 }}><AppText size={22} weight="800">Check your email</AppText><AppText size={13} color={theme.colors.muted} style={{ marginTop: 8 }}>We sent a six-digit verification code to {email}. The code expires in 10 minutes.</AppText></View>
        <InputField label="Verification code" icon="key-outline" value={code} onChangeText={setCode} placeholder="000000" keyboardType="number-pad" />
        {developmentCode ? <AppText size={11} color={theme.colors.primaryDark} style={{ marginBottom: 10 }}>Development code: {developmentCode}</AppText> : null}
        <PrimaryButton title="Verify email" loading={loading} onPress={verify} />
      </>}
    </ScreenShell>
  );
}

export function ForgotPasswordScreen({ navigate, onRequestReset, onConfirmReset }: Pick<GuestBaseProps, 'navigate'> & {
  onRequestReset: (email: string) => Promise<string | undefined>;
  onConfirmReset: (email: string, code: string, password: string) => Promise<void>;
}) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [developmentCode, setDevelopmentCode] = useState('');
  const setError = (message: string) => notifyGuestError('Password reset', message);
  const [loading, setLoading] = useState(false);
  const requestCode = async () => {
    setError('');
    if (!email.includes('@')) return setError('Enter a valid email address.');
    setLoading(true);
    try { setDevelopmentCode((await onRequestReset(email.trim())) ?? ''); setStep('code'); }
    catch (e) { setError(userFacingError(e, 'We could not request a reset code. Please try again.')); }
    finally { setLoading(false); }
  };
  const savePassword = async () => {
    setError('');
    if (!/^\d{6}$/.test(code.trim())) return setError('Enter the six-digit email code.');
    if (password.length < 8) return setError('Use at least 8 characters for your new password.');
    if (password !== confirm) return setError('Your passwords do not match.');
    setLoading(true);
    try { await onConfirmReset(email.trim(), code.trim(), password); navigate('signin'); }
    catch (e) { setError(userFacingError(e, 'We could not reset your password. Please try again.')); }
    finally { setLoading(false); }
  };
  return (
    <ScreenShell>
      <TopBar title="Reset password" onBack={() => step === 'code' ? setStep('email') : navigate('signin')} />
      <View style={{ marginTop: 24, marginBottom: 22 }}><View style={styles.bigIcon}><Ionicons name="lock-open-outline" size={32} color={theme.colors.primaryDark} /></View><AppText size={24} weight="800" style={{ marginTop: 18 }}>{step === 'email' ? 'Forgot password?' : 'Enter your code'}</AppText><AppText size={13} color={theme.colors.muted} style={{ marginTop: 8 }}>{step === 'email' ? "Enter the email address linked to your account. We'll send a six-digit reset code." : `Enter the code sent to ${email}, then choose a new password.`}</AppText></View>
      {step === 'email' ? <><InputField label="Email address" icon="mail-outline" value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" /><PrimaryButton title="Send reset code" loading={loading} onPress={requestCode} disabled={!email.includes('@')} /></> : <><InputField label="Verification code" icon="key-outline" value={code} onChangeText={setCode} placeholder="000000" keyboardType="number-pad" /><InputField label="New password" icon="lock-closed-outline" value={password} onChangeText={setPassword} placeholder="At least 8 characters" secureTextEntry /><InputField label="Confirm new password" icon="lock-closed-outline" value={confirm} onChangeText={setConfirm} placeholder="Confirm password" secureTextEntry /><PrimaryButton title="Update password" loading={loading} onPress={savePassword} />{developmentCode ? <AppText size={11} color={theme.colors.primaryDark} style={{ marginTop: 9 }}>Development code: {developmentCode}</AppText> : null}</>}
    </ScreenShell>
  );
}

export function HostActivationScreen({ navigate, onActivateHost }: {
  navigate: (screen: ScreenName) => void;
  onActivateHost: (email: string, code: string, password: string) => Promise<void>;
}) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const setError = (message: string) => notifyGuestError('Host activation', message);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setError('');
    if (!email.trim().includes('@')) return setError('Enter the email address used for your host application.');
    if (!/^\d{6}$/.test(code.trim())) return setError('Enter the six-digit host activation code.');
    if (password.length < 8) return setError('Choose a password with at least 8 characters.');
    if (password !== confirmPassword) return setError('Your passwords do not match.');
    setBusy(true);
    try { await onActivateHost(email.trim(), code.trim(), password); }
    catch (e) { setError(userFacingError(e, 'Host account activation failed. Please check your details and try again.')); }
    finally { setBusy(false); }
  };
  return (
    <ScreenShell contentStyle={styles.authContent} background="#FFFFFF">
      <TopBar title="Activate host account" onBack={() => navigate('signin')} />
      <View style={{ marginTop: 24, marginBottom: 20 }}>
        <View style={styles.bigIcon}><Ionicons name="home-outline" size={30} color={theme.colors.primaryDark} /></View>
        <AppText size={23} weight="800" style={{ marginTop: 16, fontFamily: 'CeraPro-Medium' }}>Your host application was approved</AppText>
        <AppText size={12} color={theme.colors.muted} style={{ marginTop: 8, lineHeight: 19 }}>Enter the email address used on the BookInn website, the six-digit activation code, and choose a password to open your host account.</AppText>
      </View>
      <InputField label="Application email" icon="mail-outline" value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" />
      <InputField label="Host activation code" icon="key-outline" value={code} onChangeText={setCode} placeholder="000000" keyboardType="number-pad" maxLength={6} />
      <InputField label="Create password" icon="lock-closed-outline" value={password} onChangeText={setPassword} placeholder="At least 8 characters" secureTextEntry />
      <InputField label="Confirm password" icon="lock-closed-outline" value={confirmPassword} onChangeText={setConfirmPassword} placeholder="Confirm your password" secureTextEntry />
      {isBackendMode() ? <AppText size={10} color={theme.colors.muted} style={{ marginBottom: 10 }}>Development setup: the activation code is printed in the backend terminal after the administrator approves your application. Email delivery can be enabled when an email provider is configured.</AppText> : <AppText size={10} color={theme.colors.muted} style={{ marginBottom: 10 }}>Host activation is available when the BookInn backend is connected.</AppText>}
      <PrimaryButton title={busy ? 'Activating account…' : 'Activate host account'} loading={busy} onPress={() => void submit()} />
      <Pressable onPress={() => navigate('signin')} style={{ alignSelf: 'center', marginTop: 18 }}><AppText size={12} weight="700" color={theme.colors.primaryDark}>Back to sign in</AppText></Pressable>
    </ScreenShell>
  );
}

/**
 * Home-only entrance motion. Children mount at zero opacity while the initial
 * skeleton is visible, then slide/fade/pop into place once real content is ready.
 * The component does not replay on pull-to-refresh or filter changes.
 */
function StaggeredHomeEntrance({
  children,
  delay = 0,
  enabled,
}: {
  children: React.ReactNode;
  delay?: number;
  enabled: boolean;
}) {
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!enabled) {
      progress.setValue(0);
      return;
    }

    const animation = Animated.sequence([
      Animated.delay(Math.max(0, delay)),
      Animated.spring(progress, {
        toValue: 1,
        speed: 19,
        bounciness: 4,
        useNativeDriver: true,
      }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [delay, enabled, progress]);

  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [18, 0] });
  const scale = progress.interpolate({ inputRange: [0, 1], outputRange: [0.985, 1] });

  return (
    <Animated.View style={{ opacity: progress, transform: [{ translateY }, { scale }] }}>
      {children}
    </Animated.View>
  );
}

export function HomeScreen({
  navigate,
  onSelectProperty,
  savedIds,
  onToggleSave,
  userName,
  notificationsCount = 0,
  availableProperties = properties,
  onSearchProperties,
  homeLoading = false,
  homeError = '',
  onRefresh,
  onClearHomeError,
}: Pick<GuestBaseProps, 'navigate' | 'onSelectProperty' | 'savedIds' | 'onToggleSave' | 'userName' | 'notificationsCount' | 'availableProperties' | 'onSearchProperties'> & {
  homeLoading?: boolean;
  homeError?: string;
  onRefresh?: () => Promise<void>;
  onClearHomeError?: () => void;
}) {
  const [category, setCategory] = useState('');
  const [query, setQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const filtered = useMemo(() => availableProperties.filter((p) => !category || p.kind.toLowerCase() === category.toLowerCase()), [category, availableProperties]);
  const visibleProperties = category ? filtered : availableProperties;

  useEffect(() => {
    if (!isBackendMode() || !onSearchProperties) return;
    const timer = setTimeout(() => {
      void onSearchProperties(query, category || 'All', { kind: 'All', minPrice: '', maxPrice: '', rating: 'Any', amenities: [] })
        .catch((error) => showAppToast({ title: 'Search unavailable', message: userFacingError(error, 'Property search is temporarily unavailable. Please try again.'), kind: 'error' }));
    }, 350);
    return () => clearTimeout(timer);
  }, [query, category, onSearchProperties]);

  const refresh = async () => {
    if (!onRefresh || refreshing) return;
    setRefreshing(true);
    try {
      await onRefresh();
    } catch {
      // The parent stores a friendly homeError banner; do not leak a rejected
      // promise from the RefreshControl event handler.
    } finally {
      setRefreshing(false);
    }
  };

  const isInitialLoading = homeLoading && availableProperties.length === 0;
  return (
    <ScreenShell scroll={false} contentStyle={{ paddingHorizontal: 0, paddingTop: 0, paddingBottom: 0 }}>
      <ScrollView
        style={{ flex: 1 }}
        stickyHeaderIndices={[0]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={theme.colors.primaryDark} colors={[theme.colors.primaryDark]} progressBackgroundColor="#FFFFFF" />}
      >
        <View style={styles.stickyHomeHeader}>
          <View style={styles.homeHeader}>
            <View style={{ flex: 1 }}>
              <AppText size={11} color={theme.colors.muted}><Ionicons name="location-outline" size={12} /> Community 26, Tema</AppText>
              <AppText size={23} weight="800" style={{ marginTop: 3, fontFamily: 'CeraPro-Medium' }}>Hello {userName}!</AppText>
            </View>
            <Pressable style={styles.notificationButtonBare} onPress={() => navigate('notifications')} accessibilityRole="button" accessibilityLabel={`${notificationsCount} unread notifications`}>
              <Ionicons name="notifications-outline" size={23} color={theme.colors.ink} />
              {notificationsCount > 0 ? <View style={styles.notificationCount}><AppText size={9} weight="800" color="#FFFFFF">{notificationsCount > 99 ? '99+' : notificationsCount}</AppText></View> : null}
            </Pressable>
          </View>
          <Pressable style={styles.searchBar} onPress={() => navigate('search')}>
            <Ionicons name="search-outline" size={19} color={theme.colors.muted} />
            <TextInput value={query} onChangeText={setQuery} placeholder="Search address, city, or location" placeholderTextColor={theme.colors.muted} style={{ flex: 1, fontSize: 13, color: theme.colors.ink }} onFocus={() => navigate('search')} />
            <Pressable onPress={() => navigate('filters')} hitSlop={10}><Ionicons name="options-outline" size={20} color={theme.colors.ink} /></Pressable>
          </Pressable>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ minHeight: 60 }} contentContainerStyle={{ gap: 8, paddingTop: 12, paddingBottom: 11, alignItems: 'center' }}>
            {categories.map((c) => <Chip key={c} label={c} active={category === c} onPress={() => setCategory(category === c ? '' : c)} />)}
          </ScrollView>
        </View>
        <View style={styles.homeFeed}>
          <StaggeredHomeEntrance enabled={!isInitialLoading} delay={0}>
            <View style={styles.homePromo}>
              <View style={{ flex: 1 }}>
                <AppText size={11} color="#DFF9EB" weight="600" style={{ fontFamily: 'CeraPro-Medium' }}>MAKE YOUR NEXT STAY SPECIAL</AppText>
                <AppText size={20} weight="800" color="#FFFFFF" style={{ marginTop: 6, fontFamily: 'CeraPro-Medium' }}>Find a place that feels like home.</AppText>
                <Pressable onPress={() => navigate('search')} style={styles.promoLink}><AppText size={11} weight="700" color={theme.colors.primaryDark} style={{ fontFamily: 'CeraPro-Medium' }}>Explore stays</AppText><Ionicons name="arrow-forward" size={13} color={theme.colors.primaryDark} /></Pressable>
              </View>
              <Image source={require('../../assets/images/housescreen.png')} style={styles.promoArt} resizeMode="contain" />
            </View>
          </StaggeredHomeEntrance>

          <StaggeredHomeEntrance enabled={!isInitialLoading} delay={150}>
            <SectionHeading title="Top-rated choices" action="See all" onAction={() => navigate('search')} titleStyle={{ fontFamily: 'CeraPro-Medium' }} />
          </StaggeredHomeEntrance>
          {isInitialLoading ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingBottom: 4 }}>
              <PropertyCardSkeleton /><PropertyCardSkeleton />
            </ScrollView>
          ) : visibleProperties.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingBottom: 4 }}>
              {visibleProperties.map((p, index) => (
                <StaggeredHomeEntrance key={p.id} enabled={!isInitialLoading} delay={230 + Math.min(index, 6) * 75}>
                  <PropertyCard property={p} onPress={() => { onSelectProperty(p); navigate('property'); }} saved={savedIds.includes(p.id)} onSave={() => onToggleSave(p.id)} />
                </StaggeredHomeEntrance>
              ))}
            </ScrollView>
          ) : null}

          <StaggeredHomeEntrance enabled={!isInitialLoading} delay={760}>
            <SectionHeading title="Close to your location" action="See all" onAction={() => navigate('search')} titleStyle={{ fontFamily: 'CeraPro-Medium' }} />
          </StaggeredHomeEntrance>
          {isInitialLoading ? (
            <View style={{ gap: 12 }}><PropertyCardSkeleton horizontal={false} /><PropertyCardSkeleton horizontal={false} /></View>
          ) : visibleProperties.length ? (
            visibleProperties.slice(1, 3).map((p, index) => (
              <StaggeredHomeEntrance key={p.id} enabled={!isInitialLoading} delay={840 + index * 90}>
                <PropertyCard property={p} horizontal={false} onPress={() => { onSelectProperty(p); navigate('property'); }} saved={savedIds.includes(p.id)} onSave={() => onToggleSave(p.id)} />
              </StaggeredHomeEntrance>
            ))
          ) : (
            <StaggeredHomeEntrance enabled={!isInitialLoading} delay={840}>
              <SurfaceCard style={{ padding: 18, marginTop: 4, alignItems: 'center', gap: 8 }}>
                <Ionicons name={homeError ? 'cloud-offline-outline' : 'bed-outline'} size={27} color={theme.colors.muted} />
                <AppText size={13} weight="700">No stays found yet</AppText>
                <AppText size={11} color={theme.colors.muted} center>Try another category or refresh to look for new stays.</AppText>
                <PrimaryButton title="Refresh stays" secondary onPress={() => void refresh()} style={{ minHeight: 40, marginTop: 3 }} />
              </SurfaceCard>
            </StaggeredHomeEntrance>
          )}
          <PageFooterSpace />
        </View>
      </ScrollView>
    </ScreenShell>
  );
}

export function SearchScreen({ navigate, goBack, onSelectProperty, savedIds, onToggleSave, searchFilters, availableProperties = properties, onSearchProperties }: Pick<GuestBaseProps, 'navigate' | 'goBack' | 'onSelectProperty' | 'savedIds' | 'onToggleSave' | 'searchFilters' | 'availableProperties' | 'onSearchProperties'>) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [searching, setSearching] = useState(false);
  useEffect(() => {
    if (!isBackendMode() || !onSearchProperties) return;
    let active = true;
    const timer = setTimeout(() => {
      setSearching(true);
      void onSearchProperties(query, category, searchFilters)
        .catch((error) => { if (active) showAppToast({ title: 'Search unavailable', message: userFacingError(error, 'Property search is temporarily unavailable. Please try again.'), kind: 'error' }); })
        .finally(() => { if (active) setSearching(false); });
    }, 400);
    return () => { active = false; clearTimeout(timer); };
  }, [query, category, searchFilters, onSearchProperties]);
  const results = filterProperties(availableProperties, query, { ...searchFilters, kind: category === 'All' ? searchFilters.kind : category });
  const locationLabel = query.trim() || 'Tema, Greater Accra';
  return (
    <ScreenShell scroll={false} contentStyle={{ paddingHorizontal: 0, paddingTop: 0, paddingBottom: 0 }}>
      <View style={styles.searchMapScreen}>
        <View style={styles.searchMapHeader}>
        <View style={styles.searchHeaderRow}>
          <Pressable onPress={goBack} hitSlop={10} style={styles.searchBackButton} accessibilityRole="button" accessibilityLabel="Go back">
            <Ionicons name="chevron-back" size={23} color={theme.colors.ink} />
          </Pressable>
          <View style={[styles.searchBar, styles.searchBarInline]}>
            <Ionicons name="search-outline" size={18} color={theme.colors.muted} />
            <TextInput value={query} onChangeText={setQuery} style={{ flex: 1, fontSize: 13, color: theme.colors.ink }} placeholder="Search address, city, location" placeholderTextColor={theme.colors.muted} returnKeyType="search" />
            <Pressable onPress={() => navigate('filters')} style={styles.searchFilterButton}><Ionicons name="options-outline" size={19} color={theme.colors.ink} /></Pressable>
          </View>
          </View>
        </View>
        <View style={styles.mapCanvas}>
          <OpenStreetMapView
            style={StyleSheet.absoluteFill}
            center={{
              latitude: Number(results.find((item) => item.latitude != null)?.latitude ?? 5.6037),
              longitude: Number(results.find((item) => item.longitude != null)?.longitude ?? -0.1870),
            }}
            markers={results.filter((item) => Number.isFinite(Number(item.latitude)) && Number.isFinite(Number(item.longitude))).map((item) => ({
              id: item.id,
              latitude: Number(item.latitude),
              longitude: Number(item.longitude),
              title: item.name,
              description: item.location,
              priceLabel: `₵${Number(item.price).toLocaleString()}`,
            }))}
            onMarkerPress={(id) => {
              const selected = results.find((item) => item.id === id);
              if (selected) { onSelectProperty(selected); navigate('property'); }
            }}
          />
          <View style={styles.mapProviderCaption}><Ionicons name="navigate-outline" size={11} color="#6F8280" /><AppText size={9} color="#6F8280">{locationLabel}{results.some((item) => item.latitude != null && item.longitude != null) ? ' · Tap a price pin' : ' · Map results appear when hosts add exact property locations'}</AppText></View>
        </View>
        <View style={styles.resultsSheet}>
          <View style={styles.sheetHandle} />
          <View style={styles.resultHeaderSheet}>
            <View><AppText size={16} weight="500" style={{fontFamily: 'CeraPro-Medium'}}>Showing {results.length} results</AppText></View>
            <Pressable style={styles.sortButton} onPress={() => navigate('filters')}><Ionicons name="filter-outline" size={16} /><AppText size={11} weight="600">Sort</AppText></Pressable>
          </View>
          {searching ? <AppText size={9} color={theme.colors.muted} style={{ marginBottom: 5 }}>Searching live BookInn listings…</AppText> : null}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 13, height: 35, marginBottom: 15, }} style={{ marginBottom: 8 }}>
            {['All', ...categories].map((item) => <Chip key={item} label={item} active={category === item} onPress={() => setCategory(item)} />)}
          </ScrollView>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 24 }}>
            {results.map((p) => <PropertyCard key={p.id} property={p} horizontal={false} onPress={() => { onSelectProperty(p); navigate('property'); }} saved={savedIds.includes(p.id)} onSave={() => onToggleSave(p.id)} />)}
            {results.length === 0 ? <View style={styles.emptyState}><Ionicons name="search-outline" size={34} color={theme.colors.muted} /><AppText size={13} weight="700" style={{ marginTop: 10 }}>No stays match your search</AppText></View> : null}
          </ScrollView>
        </View>
      </View>
    </ScreenShell>
  );
}

export function FilterScreen({ navigate, goBack, searchFilters, onApplyFilters }: Pick<GuestBaseProps, 'navigate' | 'goBack' | 'searchFilters' | 'onApplyFilters'>) {
  const [kind, setKind] = useState(searchFilters.kind === 'All' ? 'Apartment' : searchFilters.kind);
  const [min, setMin] = useState(searchFilters.minPrice || '500');
  const [max, setMax] = useState(searchFilters.maxPrice || '10000');
  const [rating, setRating] = useState(searchFilters.rating === 'Any' ? '2.5+' : searchFilters.rating);
  const [amenities, setAmenities] = useState<string[]>(searchFilters.amenities);
  const options = [
    { label: 'High speed internet', icon: 'wifi-outline' as const },
    { label: 'Air conditioning', icon: 'snow-outline' as const },
    { label: 'Security', icon: 'shield-checkmark-outline' as const },
    { label: 'Kitchen', icon: 'restaurant-outline' as const },
    { label: 'Power backup', icon: 'flash-outline' as const },
  ];
  const toggle = (value: string) => setAmenities((old) => old.includes(value) ? old.filter((v) => v !== value) : [...old, value]);
  const ratingPosition = rating === '4.5+' ? '88%' : rating === '4.0+' ? '67%' : rating === '3.5+' ? '46%' : '25%';
  return (
    <ScreenShell>
      <TopBar title="Filters" onBack={goBack} right={<Pressable onPress={() => { setKind('Apartment'); setMin('500'); setMax('10000'); setAmenities([]); setRating('2.5+'); }}><AppText size={11} color={theme.colors.primaryDark} weight="700">Reset all</AppText></Pressable>} />
      <AppText size={12} weight="700" style={styles.filterLabel}>Location</AppText>
      <View style={styles.selectBox}><Ionicons name="location-outline" size={17} color={theme.colors.muted} /><AppText size={12} color={theme.colors.inkSoft} style={{ flex: 1, marginLeft: 9 }}>My current location</AppText><Ionicons name="chevron-down" size={17} color={theme.colors.muted} /></View>
      <AppText size={12} weight="700" style={styles.filterLabel}>Property type</AppText>
      <View style={styles.kindOptions}>{categories.map((c, i) => <Pressable key={c} onPress={() => setKind(c)} style={[styles.kindOption, kind === c && styles.kindOptionActive]}><AppText size={10} weight={kind === c ? '700' : '500'} color={kind === c ? '#FFFFFF' : [theme.colors.danger, '#D9A638', theme.colors.primaryDark, theme.colors.inkSoft][i]}>{c}</AppText></Pressable>)}</View>
      <AppText size={12} weight="700" style={styles.filterLabel}>Price Range</AppText>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <InputField value={min} onChangeText={setMin} placeholder="Min" keyboardType="numeric" containerStyle={{ flex: 1 }} />
        <InputField value={max} onChangeText={setMax} placeholder="Max" keyboardType="numeric" containerStyle={{ flex: 1 }} />
      </View>
      <View style={styles.rangeLabels}><AppText size={10} color={theme.colors.primaryDark} weight="700">₵{Number(min || 0).toLocaleString()}</AppText><AppText size={10} color={theme.colors.primaryDark} weight="700">₵{Number(max || 0).toLocaleString()}</AppText></View>
      <View style={styles.rangeTrack}><View style={[styles.rangeActive, { left: '9%', right: '8%' }]} /><View style={[styles.rangeKnob, { left: '8%' }]} /><View style={[styles.rangeKnob, { right: '7%' }]} /></View>
      <AppText size={12} weight="700" style={styles.filterLabel}>Rating</AppText>
      <View style={styles.ratingValue}><AppText size={10} color={theme.colors.primaryDark} weight="700">{rating.replace('+','')} <Ionicons name="star" size={10} color={theme.colors.yellow} /></AppText></View>
      <View style={styles.rangeTrack}><View style={[styles.rangeActive, { left: '0%', width: ratingPosition }]} /><View style={[styles.rangeKnob, { left: ratingPosition }]} /></View>
      <View style={styles.ratingChoices}>{['2.5+', '3.5+', '4.0+', '4.5+'].map((v) => <Pressable key={v} onPress={() => setRating(v)}><AppText size={9} color={rating === v ? theme.colors.primaryDark : theme.colors.muted} weight={rating === v ? '700' : '500'}>{v}</AppText></Pressable>)}</View>
      <AppText size={12} weight="700" style={styles.filterLabel}>Amenities</AppText>
      <View style={styles.amenitiesFilterGrid}>{options.map((a) => <Pressable key={a.label} onPress={() => toggle(a.label)} style={[styles.amenityFilterChip, amenities.includes(a.label) && styles.amenityFilterChipActive]}><Ionicons name={a.icon} size={13} color={amenities.includes(a.label) ? '#FFFFFF' : theme.colors.inkSoft} /><AppText size={10} weight="600" color={amenities.includes(a.label) ? '#FFFFFF' : theme.colors.inkSoft}>{a.label}</AppText></Pressable>)}</View>
      <PrimaryButton title="Apply" onPress={() => { onApplyFilters({ kind, minPrice: min, maxPrice: max, rating: rating.replace('+',''), amenities }); navigate('search'); }} style={{ marginTop: 25, marginBottom: 22 }} />
    </ScreenShell>
  );
}

export function PropertyDetailsScreen({ property, navigate, goBack, onStartBooking, savedIds, onToggleSave, selectedRoomTypeId, onSelectRoomType, onMessageHost }: GuestBaseProps & { onStartBooking: () => void }) {
  const saved = savedIds.includes(property.id);
  const roomTypes: RoomType[] = property.roomTypes ?? [];
  const selectedRoomType = roomTypes.find((room: RoomType) => room.id === selectedRoomTypeId);
  const heroSource = property.photos?.[0] ? { uri: property.photos[0] } : propertyImageSource(property);
  return (
    <ScreenShell scroll={false} contentStyle={{ paddingHorizontal: 0, paddingTop: 0, paddingBottom: 0 }}>
      <View style={{ flex: 1 }}>
        <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 100 }}>
          <View style={styles.detailHero}>
            <Image source={heroSource} style={styles.detailHeroImage} resizeMode="cover" />
            <View style={styles.detailHeroActions}>
              <Pressable style={styles.heroCircle} onPress={goBack}><Ionicons name="chevron-back" size={22} color={theme.colors.ink} /></Pressable>
              <Pressable style={styles.heroCircle} onPress={() => onToggleSave(property.id)}><Ionicons name={saved ? 'bookmark' : 'bookmark-outline'} size={20} color={saved ? theme.colors.primaryDark : theme.colors.ink} /></Pressable>
            </View>
          </View>
          <View style={{ paddingHorizontal: 18, paddingTop: 16 }}>
            <View style={styles.detailTitleRow}>
              <View style={{ flex: 1 }}><AppText size={21} weight="800" style={{fontFamily: 'CeraPro-Medium'}}>{property.name} </AppText><AppText size={12} color={theme.colors.muted} style={{ marginTop: 3, fontFamily: 'CeraPro-Medium' }}>{property.area}</AppText></View>
              <View style={styles.availabilityPill}><View style={styles.availableDot} /><AppText size={10} color={theme.colors.primaryDark} weight="700">Available</AppText></View>
            </View>
            <View style={styles.detailMetaRow}><AppText size={12} style={{fontFamily: 'CeraPro-Medium'}}><Ionicons name="star" color={theme.colors.yellow} size={13} /> {property.rating} ({property.reviews} reviews)</AppText><AppText size={12} color={theme.colors.muted}>·</AppText><AppText size={12} color={theme.colors.muted} style={{fontFamily: 'CeraPro-Medium'}}>{property.kind}</AppText></View>
            <Divider />
            <View style={styles.hostRow}><View style={styles.avatar}><AppText size={13} color="#FFFFFF" weight="700">VX</AppText></View><View style={{ flex: 1 }}><AppText size={13} weight="700" style={{fontFamily: 'CeraPro-Medium'}}>Property host</AppText><AppText size={11} color={theme.colors.muted} style={{fontFamily: 'CeraPro-Medium'}}>BookInn verified host</AppText></View><Pressable style={styles.messageButton} onPress={() => { if (onMessageHost) void onMessageHost(property); else navigate('messages'); }}><Ionicons name="chatbubble-ellipses-outline" size={18} color={theme.colors.primaryDark} /></Pressable></View>
            <SectionHeading titleStyle={{fontFamily: 'CeraPro-Medium'}} title="Property gallery" action="See all" onAction={() => navigate('gallery')} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {(property.photos?.length ? property.photos : []).map((uri: string, index: number) => <Image key={`${uri}-${index}`} source={{ uri }} style={styles.galleryImage} />)}
              {!property.photos?.length ? <><Image source={propertyImages[property.image]} style={styles.galleryImage} /><Image source={propertyImages[1 - property.image]} style={styles.galleryImage} /></> : null}
            </ScrollView>
            <SectionHeading titleStyle={{fontFamily: 'CeraPro-Medium'}} title="About this neighbourhood" />
            <AppText size={12} weight='400' color={theme.colors.inkSoft}  style={{ lineHeight: 19, fontFamily: 'CeraPro-Medium' }}>{property.description} The neighbourhood is vibrant and welcoming, with easy access to everyday amenities and convenient transport links.</AppText>
            <SectionHeading title="Room types and units" titleStyle={{fontFamily: 'CeraPro-Medium'}}/>
            <AppText size={10} color={theme.colors.muted} style={{ marginTop: -3, marginBottom: 9, fontFamily: 'CeraPro-Medium' }}>Choose the exact room or unit you want to reserve. Each option has its own price, amenities and availability.</AppText>
            {roomTypes.map((room: RoomType) => {
              const active = room.id === selectedRoomTypeId;
              const photo = room.photos[0] ? { uri: room.photos[0] } : heroSource;
              const unavailable = room.availableUnits <= 0;
              return <Pressable key={room.id} onPress={() => !unavailable && onSelectRoomType?.(room.id)} disabled={unavailable} style={[styles.roomChoiceCard, active && styles.roomChoiceCardActive, unavailable && { opacity: 0.5 }]}>
                <View style={styles.roomChoiceTop}><Image source={photo} style={styles.roomChoiceImage} /><View style={{ flex: 1, minWidth: 0 }}><AppText size={13} weight="800" numberOfLines={2} style={{fontFamily: 'CeraPro-Medium'}}>{room.name}</AppText><AppText size={10} color={theme.colors.muted} style={{ marginTop: 3 }}>{room.capacity ? `Up to ${room.capacity} occupants` : 'Occupancy details not specified'}</AppText><AppText size={9} color={room.availableUnits > 0 ? theme.colors.primaryDark : theme.colors.danger} weight="700" style={{ marginTop: 3 }}>{unavailable ? 'Currently unavailable' : `${room.availableUnits} unit${room.availableUnits === 1 ? '' : 's'} available`}</AppText></View><View style={[styles.roomSelectCircle, active && styles.roomSelectCircleActive]}>{active ? <Ionicons name="checkmark" size={14} color="#FFFFFF" /> : null}</View></View>
                <View style={styles.roomPriceLine}><AppText size={15} weight="800" color={theme.colors.primaryDark} style={{fontFamily: 'CeraPro-Medium'}}>₵{room.price.toLocaleString()}</AppText><AppText size={10} color={theme.colors.muted}>{room.pricePeriod === 'year' ? '/ year' : '/ day'}</AppText></View>
                {room.description ? <AppText size={10} color={theme.colors.inkSoft} style={{ marginTop: 5 }}>{room.description}</AppText> : null}
                {room.amenities.length ? <View style={styles.roomAmenities}>{room.amenities.map((amenity: string) => <View key={amenity} style={styles.roomAmenityChip}><Ionicons name="checkmark-circle-outline" size={11} color={theme.colors.primaryDark} /><AppText size={9} color={theme.colors.inkSoft}>{amenity}</AppText></View>)}</View> : null}
                {room.photos.length > 1 ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginTop: 9 }}>{room.photos.slice(1).map((uri: string, index: number) => <Image key={`${uri}-${index}`} source={{ uri }} style={styles.roomGalleryThumb} />)}</ScrollView> : null}
              </Pressable>;
            })}
            {!roomTypes.length ? <SurfaceCard style={{ padding: 12 }}><AppText size={11} color={theme.colors.muted}>Room options are being updated by the host. Please check back later.</AppText></SurfaceCard> : null}
            <SectionHeading title="Location" titleStyle={{fontFamily: 'CeraPro-Medium'}}/>
            <Pressable style={styles.mapDetail} onPress={() => navigate('location')}><View style={styles.mapRoadA} /><View style={styles.mapRoadB} /><View style={styles.mapRoadC} /><View style={styles.detailMapPin}><Ionicons name="location" size={26} color={theme.colors.primaryDark} /></View><AppText size={10} color={theme.colors.inkSoft} style={{ position: 'absolute', bottom: 10, left: 12 }}>{property.location} · Tap for map</AppText></Pressable>
            <SectionHeading title="Property amenities" titleStyle={{fontFamily: 'CeraPro-Medium'}}/>
            <View style={styles.amenityGrid}>{property.amenities.map((a: string, i: number) => <View key={a} style={styles.amenityItem}><Ionicons name={['snow-outline', 'flash-outline', 'wifi-outline', 'restaurant-outline', 'shield-checkmark-outline'][i % 5] as any} size={16} color={theme.colors.primaryDark} /><AppText size={12}>{a}</AppText></View>)}</View>
            <SectionHeading title="Reviews" titleStyle={{fontFamily: 'CeraPro-Medium'}} action="See all" onAction={() => navigate('reviews')} />
            {[1, 2].map((n) => <SurfaceCard key={n} style={{ marginBottom: 10 }}><View style={{ flexDirection: 'row', gap: 3, marginBottom: 7 }}>{[1, 2, 3, 4, 5].map((star) => <Ionicons key={star} name="star" size={12} color={theme.colors.yellow} />)}</View><AppText size={12} color={theme.colors.inkSoft}>“I've been consistently impressed with the quality of service provided by the host. The space was clean, comfortable and very welcoming.”</AppText><AppText size={11} weight="700" style={{ marginTop: 9 }}>John D.</AppText></SurfaceCard>)}
          </View>
        </ScrollView>
        <View style={styles.detailBookBar}><View style={{ flex: 1 }}><AppText size={16} weight="800" color={theme.colors.primaryDark}>{selectedRoomType ? `₵${selectedRoomType.price.toLocaleString()}` : 'Select a room' }{selectedRoomType ? <AppText size={10} weight="500" color={theme.colors.muted}> / {selectedRoomType.pricePeriod === 'year' ? 'year' : 'day'}</AppText> : null}</AppText><AppText size={9} color={theme.colors.muted} numberOfLines={1}>{selectedRoomType ? selectedRoomType.name : 'Choose a room type above to continue'}</AppText></View><PrimaryButton title="Book now" disabled={!selectedRoomType} onPress={onStartBooking} style={{ minWidth: 125 }} /></View>
      </View>
    </ScreenShell>
  );
}

function parseLocalBookingDate(value: string): Date | null {
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime())) return null;
  return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
}
function bookingDateLabel(date: Date): string {
  return date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
}
function addOneYear(date: Date): Date {
  const next = new Date(date.getFullYear() + 1, date.getMonth(), date.getDate());
  if (next.getMonth() !== date.getMonth()) next.setDate(0);
  return next;
}
function sameCalendarDay(a: Date | null, b: Date): boolean {
  return !!a && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

export function BookingScreen({ property, booking, updateBooking, navigate, goBack }: GuestBaseProps) {
  const [checkingAvailability, setCheckingAvailability] = useState(false);
  const selectedRoomType = property.roomTypes?.find((room: RoomType) => room.id === booking.selectedRoomTypeId);
  const maxGuests = selectedRoomType?.capacity ?? 12;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const [checkIn, setCheckIn] = useState<Date>(() => {
    const initial = parseLocalBookingDate(booking.checkIn);
    return initial && initial >= today ? initial : new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  });
  const [checkOut, setCheckOut] = useState<Date | null>(() => {
    const start = parseLocalBookingDate(booking.checkIn) && (parseLocalBookingDate(booking.checkIn) as Date) >= today
      ? (parseLocalBookingDate(booking.checkIn) as Date)
      : new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
    const initial = parseLocalBookingDate(booking.checkOut);
    if (selectedRoomType?.pricePeriod === 'year') {
      const minimumAnnualCheckout = addOneYear(start);
      return initial && initial >= minimumAnnualCheckout ? initial : minimumAnnualCheckout;
    }
    return initial && initial > start ? initial : null;
  });
  const [dateTarget, setDateTarget] = useState<'checkIn' | 'checkOut'>('checkIn');
  const [visibleMonth, setVisibleMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const firstWeekday = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), 1).getDay();
  const daysInMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 0).getDate();
  const calendarCells: (Date | null)[] = [...Array(firstWeekday).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), i + 1))];
  while (calendarCells.length % 7 !== 0) calendarCells.push(null);
  const nights = checkOut ? calculateNights(bookingDateLabel(checkIn), bookingDateLabel(checkOut)) : 0;
  const accommodationCharge = calculateRoomCharge(selectedRoomType, property.price, nights);
  const estimatedFees = isBackendMode() ? 0 : 25;
  const total = nights > 0 ? accommodationCharge + estimatedFees : 0;
  const canGoBackMonth = visibleMonth.getFullYear() > today.getFullYear() || (visibleMonth.getFullYear() === today.getFullYear() && visibleMonth.getMonth() > today.getMonth());
  const annualCheckoutFloor = selectedRoomType?.pricePeriod === 'year' ? addOneYear(checkIn) : null;
  const selectDate = (date: Date) => {
    if (date < today) return;
    if (dateTarget === 'checkIn' || date <= checkIn) {
      setCheckIn(date);
      if (selectedRoomType?.pricePeriod === 'year') setCheckOut(addOneYear(date));
      else if (checkOut && checkOut <= date) setCheckOut(null);
      setDateTarget('checkOut');
      return;
    }
    if (selectedRoomType?.pricePeriod === 'year' && annualCheckoutFloor && date < annualCheckoutFloor) return;
    setCheckOut(date);
    setDateTarget('checkIn');
  };
  return (
    <ScreenShell scroll={false} contentStyle={{ paddingHorizontal: 0, paddingTop: 0, paddingBottom: 0 }}>
      <View style={{ flex: 1 }}>
        <View style={{ paddingHorizontal: 18 }}><TopBar title="Select date" onBack={goBack} titleStyle={{fontFamily: 'CeraPro-Medium'}}/></View>
        <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 18 }}>
          <SurfaceCard style={{ padding: 13 }}>
            <View style={styles.calendarHeader}>
              <Pressable disabled={!canGoBackMonth} onPress={() => setVisibleMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1))} style={styles.calendarArrow}><Ionicons name="chevron-back" size={17} color={canGoBackMonth ? theme.colors.inkSoft : '#C8D0CC'} /></Pressable>
              <AppText size={13} weight="700">{visibleMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</AppText>
              <Pressable onPress={() => setVisibleMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1))} style={styles.calendarArrow}><Ionicons name="chevron-forward" size={17} color={theme.colors.inkSoft} /></Pressable>
            </View>
            <View style={styles.calendarGrid}>
              {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <AppText key={`${d}${i}`} size={10} color={theme.colors.muted} center style={styles.calendarTextCell}>{d}</AppText>)}
              {calendarCells.map((date, index) => {
                if (!date) return <View key={`blank-${index}`} style={styles.calendarButtonCell} />;
                const annualTooEarly = dateTarget === 'checkOut' && !!annualCheckoutFloor && date > checkIn && date < annualCheckoutFloor;
                const disabled = date < today || annualTooEarly;
                const isStart = sameCalendarDay(checkIn, date);
                const isEnd = sameCalendarDay(checkOut, date);
                const inRange = !!checkOut && date > checkIn && date < checkOut;
                return <Pressable key={date.toISOString()} disabled={disabled} onPress={() => selectDate(date)} style={[styles.calendarButtonCell, inRange && styles.calendarRangeMiddle, (isStart || isEnd) && styles.calendarDayActive, disabled && styles.calendarDayDisabled]}><AppText size={11} color={(isStart || isEnd) ? '#FFFFFF' : disabled ? '#C7CECA' : theme.colors.inkSoft} weight={(isStart || isEnd) ? '700' : '500'}>{date.getDate()}</AppText></Pressable>;
              })}
            </View>
            <View style={styles.calendarLegend}><View style={styles.legendDotSmall} /><AppText size={9} color={theme.colors.muted}>Check-in</AppText><View style={[styles.legendDotSmall, { backgroundColor: '#BCEFD7' }]} /><AppText size={9} color={theme.colors.muted}>Stay period</AppText><View style={[styles.legendDotSmall, { backgroundColor: theme.colors.primary }]} /><AppText size={9} color={theme.colors.muted}>Check-out</AppText></View>
          </SurfaceCard>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
            <Pressable onPress={() => setDateTarget('checkIn')} style={[styles.bookingDateChoice, dateTarget === 'checkIn' && styles.bookingDateChoiceActive]}><AppText size={10} color={theme.colors.muted}>Check in</AppText><View style={styles.bookingDateValue}><AppText size={11} weight="700">{bookingDateLabel(checkIn)}</AppText><Ionicons name="calendar-outline" size={16} color={theme.colors.muted} /></View></Pressable>
            <Pressable onPress={() => setDateTarget('checkOut')} style={[styles.bookingDateChoice, dateTarget === 'checkOut' && styles.bookingDateChoiceActive]}><AppText size={10} color={theme.colors.muted}>Check out</AppText><View style={styles.bookingDateValue}><AppText size={11} weight="700" style={{fontFamily: 'CeraPro-Medium'}}>{checkOut ? bookingDateLabel(checkOut) : 'Select date'}</AppText><Ionicons name="calendar-outline" size={16} color={theme.colors.muted} /></View></Pressable>
          </View>
          <AppText size={12} weight="700" style={styles.filterLabel}>Number of Guest</AppText>
          <SurfaceCard style={styles.guestCounter}><Pressable style={styles.counterButton} onPress={() => updateBooking({ guests: Math.max(1, booking.guests - 1) })}><Ionicons name="remove" size={18} color="#FFFFFF" /></Pressable><AppText size={19} weight="800">{booking.guests}</AppText><Pressable disabled={booking.guests >= maxGuests} style={[styles.counterButton, booking.guests >= maxGuests && { opacity: 0.4 }]} onPress={() => updateBooking({ guests: Math.min(maxGuests, booking.guests + 1) })}><Ionicons name="add" size={18} color="#FFFFFF" /></Pressable></SurfaceCard>
          {selectedRoomType?.capacity ? <AppText size={9} color={theme.colors.muted} style={{ marginTop: 5 }}>This room type accommodates up to {selectedRoomType.capacity} guest{selectedRoomType.capacity === 1 ? '' : 's'}.</AppText> : null}
          {selectedRoomType?.pricePeriod === 'year' ? <AppText size={10} color={theme.colors.muted} style={{ marginTop: 13 }}>Annual room pricing requires a minimum 12-month stay. Choose the check-in field and a date, then choose a check-out date at least one year later.</AppText> : !checkOut ? <AppText size={10} color={theme.colors.muted} style={{ marginTop: 13 }}>Choose a check-in date, then select a later check-out date. Past dates are unavailable.</AppText> : null}
        </ScrollView>
        <View style={styles.bookingEstimateSheet}>
          <View style={{ flex: 1 }}><AppText size={18} weight="800" color={theme.colors.primaryDark}>₵{total.toLocaleString()}</AppText><AppText size={9} color={theme.colors.muted}>Estimated Total{nights ? ` · ${selectedRoomType?.pricePeriod === 'year' ? `${Math.max(1, Math.ceil(nights / 365))} year(s)` : `${nights} nights`}${isBackendMode() ? ' · no service fee in free mode' : ' · includes demo fee'}` : ''}</AppText></View>
          <PrimaryButton title={checkingAvailability ? 'Checking...' : 'Continue'} loading={checkingAvailability} disabled={!checkOut || nights < 1 || checkingAvailability || !selectedRoomType} onPress={() => {
            const continueToPayment = () => { updateBooking({ checkIn: bookingDateLabel(checkIn), checkOut: checkOut ? bookingDateLabel(checkOut) : '', }); navigate('payment'); };
            if (!isBackendMode() || !selectedRoomType) { continueToPayment(); return; }
            const toIso = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
            setCheckingAvailability(true);
            void bookinnApi.bookings.availability(selectedRoomType.id, toIso(checkIn), toIso(checkOut as Date), 1)
              .then((result: any) => { if (!result.available) { showAppToast({ title: 'Room unavailable', message: `Only ${result.availableUnits} unit(s) are available for the selected dates. Please choose different dates or another room type.`, kind: 'warning' }); return; } continueToPayment(); })
              .catch((error) => showAppToast({ title: 'Availability check failed', message: userFacingError(error, 'We could not check availability. Please try again.'), kind: 'error' }))
              .finally(() => setCheckingAvailability(false));
          }} style={{ minWidth: 132 }} />
        </View>
      </View>
    </ScreenShell>
  );
}

export function PaymentScreen({ property, booking, updateBooking, navigate, goBack, onBookingComplete, bookingConfirmed = false, onCloseBookingSuccess, onViewTicket, onVerifyRemotePayment, remotePaymentPending = false, paymentsEnabled = true, bookingHoldCreated = false, bookingHoldExpiresAt, onCloseBookingHold, onViewBookings }: GuestBaseProps) {
  const nights = calculateNights(booking.checkIn, booking.checkOut);
  const selectedRoomType = property.roomTypes?.find((room: RoomType) => room.id === booking.selectedRoomTypeId);
  const accommodationTotal = calculateRoomCharge(selectedRoomType, property.price, nights);
  const bookingTotal = accommodationTotal + 25;
  const [momoPhone, setMomoPhone] = useState('');
  const [momoNetwork, setMomoNetwork] = useState<'mtn' | 'atl' | 'vod'>('mtn');
  const [submitting, setSubmitting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const setError = (message: string) => notifyGuestError('Payment issue', message);
  const method = booking.paymentMethod === 'Debit or Credit Card' ? 'card' : booking.paymentMethod === 'Bank Transfer' ? 'bank_transfer' : 'mobile_money';
  const isZeroCostApiMode = isBackendMode() && !paymentsEnabled;
  const submitPayment = async () => {
    setError('');
    if (paymentsEnabled && method === 'mobile_money' && momoPhone.replace(/\D/g, '').length < 9) {
      setError('Enter the Mobile Money phone number to continue.');
      return;
    }
    setSubmitting(true);
    try {
      await onBookingComplete({ method, ...(method === 'mobile_money' ? { phone: momoPhone.trim(), provider: momoNetwork } : {}) });
    } catch (e) {
      setError(userFacingError(e, 'Payment could not be started. Please try again.'));
    } finally { setSubmitting(false); }
  };
  const verifyPayment = async () => {
    if (!onVerifyRemotePayment) return;
    setError(''); setVerifying(true);
    try { await onVerifyRemotePayment(); }
    catch (e) { setError(userFacingError(e, 'Payment has not been confirmed yet. Please try again.')); }
    finally { setVerifying(false); }
  };
  return (
    <ScreenShell>
      <TopBar title="Confirm booking" onBack={goBack} titleStyle={{fontFamily: 'CeraPro-Medium'}}/>
      <SurfaceCard style={styles.bookingSummary}><Image source={selectedRoomType?.photos[0] ? { uri: selectedRoomType.photos[0] } : propertyImageSource(property)} style={styles.summaryImage} /><View style={{ flex: 1 }}><AppText size={13} weight="700" style={{fontFamily: 'CeraPro-Medium'}}>{property.name}</AppText><AppText size={10} color={theme.colors.muted} style={{fontFamily: 'CeraPro-Medium'}}>{selectedRoomType?.name ?? 'Standard room'} · {property.area}</AppText><AppText size={11} color={theme.colors.primaryDark} weight="700" style={{ marginTop: 5, fontFamily: 'CeraPro-Medium' }}>₵{(selectedRoomType?.price ?? property.price).toLocaleString()} / {selectedRoomType?.pricePeriod === 'year' ? 'year' : 'day'}</AppText></View></SurfaceCard>
      <SectionHeading title="Your Details" titleStyle={{fontFamily: 'CeraPro-Medium'}}/>
      <SurfaceCard><AppText size={11} weight="700" style={{fontFamily: 'CeraPro-Medium'}}>Date</AppText><View style={styles.costRow}><AppText size={10} color={theme.colors.muted}>Check in</AppText><AppText size={10} color={theme.colors.muted}>{booking.checkIn}</AppText></View><View style={styles.costRow}><AppText size={10} color={theme.colors.muted}>Check out</AppText><AppText size={10} color={theme.colors.muted}>{booking.checkOut}</AppText></View><Divider /><View style={styles.costRow}><AppText size={11} weight="700">Guest count</AppText><AppText size={10} color={theme.colors.muted}>{booking.guests} guests</AppText></View></SurfaceCard>
      <SectionHeading titleStyle={{fontFamily: 'CeraPro-Medium'}} title="Price Details" action="More info" onAction={() => {}} />
      <SurfaceCard><View style={styles.costRow}><AppText size={11} color={theme.colors.muted}>{selectedRoomType?.pricePeriod === 'year' ? `${Math.max(1, Math.ceil(nights / 365))} year(s) · annual room rate` : `${nights} nights`}</AppText><AppText size={11}>₵{accommodationTotal.toLocaleString()}</AppText></View><View style={styles.costRow}><AppText size={11} color={theme.colors.muted}>Taxes & fees</AppText><AppText size={11}>₵25</AppText></View><Divider /><View style={styles.costRow}><AppText size={12} weight="700">Total Price</AppText><AppText size={15} weight="800" color={theme.colors.primaryDark}>₵{bookingTotal.toLocaleString()}</AppText></View></SurfaceCard>
      {isZeroCostApiMode ? <SurfaceCard style={{ padding: 13, marginTop: 12, backgroundColor: theme.colors.primaryPale }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Ionicons name="information-circle-outline" size={19} color={theme.colors.primaryDark} /><AppText size={12} weight="700" color={theme.colors.primaryDark}>Payments are not enabled yet</AppText></View><AppText size={10} color={theme.colors.inkSoft} style={{ marginTop: 6, lineHeight: 16 }}>You can create a temporary reservation hold while BookInn is in its free development setup. No payment will be collected and your stay is not confirmed.</AppText></SurfaceCard> : <><SectionHeading titleStyle={{fontFamily: 'CeraPro-Medium'}} title="Pay with" action="Manage" onAction={() => navigate('paymentDetails')} />
      <SurfaceCard style={{ paddingVertical: 4 }}>{paymentMethods.map((item, i) => <Pressable key={item} onPress={() => { updateBooking({ paymentMethod: item }); setError(''); }} style={styles.paymentOption}><View style={styles.paymentIcon}><Ionicons name={['phone-portrait-outline', 'business-outline', 'card-outline'][i] as any} size={18} color={theme.colors.inkSoft} /></View><AppText size={12} weight="600" style={{ flex: 1 }}>{item}</AppText><View style={[styles.radio, booking.paymentMethod === item && styles.radioSelected]}>{booking.paymentMethod === item ? <View style={styles.radioDot} /> : null}</View></Pressable>)}</SurfaceCard>
      {method === 'mobile_money' ? <SurfaceCard style={{ padding: 12, marginTop: 10 }}>
        <AppText size={12} weight="700">Mobile Money details</AppText>
        <AppText size={10} color={theme.colors.muted} style={{ marginTop: 3, marginBottom: 9 }}>A payment approval prompt will be sent to this wallet.</AppText>
        <View style={{ flexDirection: 'row', gap: 7, marginBottom: 10 }}>{([{id:'mtn',label:'MTN MoMo'},{id:'atl',label:'AT Money'},{id:'vod',label:'Telecel Cash'}] as const).map((item) => <Chip key={item.id} label={item.label} active={momoNetwork === item.id} onPress={() => setMomoNetwork(item.id)} />)}</View>
        <InputField label="Mobile Money number" icon="phone-portrait-outline" value={momoPhone} onChangeText={setMomoPhone} keyboardType="phone-pad" placeholder="024 XXX XXXX" />
      </SurfaceCard> : null}</>}
      {!remotePaymentPending ? <PrimaryButton title={isZeroCostApiMode ? (submitting ? 'Creating reservation hold...' : 'Create temporary reservation hold') : (submitting ? 'Starting payment...' : 'Confirm payment')} disabled={submitting} onPress={submitPayment} style={{ marginTop: 18 }} /> : <PrimaryButton title={verifying ? 'Checking payment...' : 'I have completed payment · Verify'} disabled={verifying} onPress={verifyPayment} style={{ marginTop: 18 }} />}
      {remotePaymentPending && method === 'mobile_money' ? <AppText size={10} color={theme.colors.muted} center style={{ marginTop: 8 }}>Approve the payment request on your phone, then tap Verify.</AppText> : null}
      <Modal visible={bookingHoldCreated} transparent animationType="fade" onRequestClose={onCloseBookingHold}>
        <View style={styles.successModalOverlay}><View style={styles.successModalCard}><View style={styles.successCircleSmall}><Ionicons name="time-outline" size={31} color="#FFFFFF" /></View><AppText size={18} weight="800" center style={{ marginTop: 17, fontFamily: 'CeraPro-Medium' }}>Reservation hold created</AppText><AppText size={10} color={theme.colors.muted} center style={{ marginTop: 7, lineHeight: 16 }}>Your room has been temporarily reserved. No money has been charged and the booking is not confirmed. Complete payment when BookInn enables online payments.</AppText>{bookingHoldExpiresAt ? <AppText size={9} color={theme.colors.muted} center style={{ marginTop: 8 }}>Hold expires: {new Date(bookingHoldExpiresAt).toLocaleString()}</AppText> : null}<PrimaryButton title="View my bookings" onPress={onViewBookings || onCloseBookingHold || (() => navigate('guestBookings'))} style={{ width: '78%', marginTop: 20 }} /><Pressable onPress={onCloseBookingHold} style={{ paddingVertical: 12 }}><AppText size={12} weight="600" color={theme.colors.inkSoft}>Close</AppText></Pressable></View></View>
      </Modal>
      <Modal visible={bookingConfirmed} transparent animationType="fade" onRequestClose={onCloseBookingSuccess}>
        <View style={styles.successModalOverlay}><View style={styles.successModalCard}><View style={styles.successCircleSmall}><Ionicons name="checkmark" size={36} color="#FFFFFF" /></View><AppText size={18} weight="800" center style={{ marginTop: 17, fontFamily: 'CeraPro-Medium' }}>Payment Successful</AppText><AppText size={10} color={theme.colors.muted} center style={{ marginTop: 5 }}>Your booking is confirmed.</AppText><PrimaryButton title="View ticket" onPress={() => onViewTicket ? onViewTicket() : navigate('ticket')} style={{ width: '72%', marginTop: 22 }} /><Pressable onPress={onCloseBookingSuccess} style={{ paddingVertical: 13 }}><AppText size={12} weight="600" color={theme.colors.inkSoft}>Cancel</AppText></Pressable></View></View>
      </Modal>
    </ScreenShell>
  );
}

export function PaymentSuccessScreen({ navigate }: Pick<GuestBaseProps, 'navigate'>) {
  return (
    <ScreenShell contentStyle={{ flexGrow: 1, justifyContent: 'center' }}>
      <View style={styles.successWrap}>
        <View style={styles.successCircle}><Ionicons name="checkmark" size={53} color="#FFFFFF" /></View>
        <AppText size={23} weight="800" center style={{ marginTop: 25 }}>Payment Successful</AppText>
        <AppText size={12} color={theme.colors.muted} center style={{ marginTop: 7, maxWidth: 260 }}>Your booking has been recorded successfully. Your ticket is ready.</AppText>
        <PrimaryButton title="View ticket" onPress={() => navigate('ticket')} style={{ width: '100%', marginTop: 27 }} />
        <Pressable onPress={() => navigate('home')} style={{ marginTop: 18 }}><AppText size={13} color={theme.colors.inkSoft} weight="600">Back to home</AppText></Pressable>
      </View>
    </ScreenShell>
  );
}

const TICKET_QR_DATA = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAL4AAAC+CAIAAAAEFiLKAABOMklEQVR4nO1dd3gUxfufbXd7lwIJCb2qoBQhiIVeBBQEQZRiR1EEQRAsKCoWFBsI6FcRFUUsSK8qvUlTkV6UXhIgkJB+22fm98fkJpu9vc3eJVF+z5PPH3lyu7Mz78y+O+WtDMYYVKACkYP9rwmowP9XVLBOBaJEBetUIEpUsE4FokQF61QgSlSwTgWiRAXrVCBKVLBOBaIE73DvvSkf7N23z+PxlEfDmqbd0qrVi2NfoFc+mfHp1u3bvF4vhLBSfKWPp0z1er3k1pZtW/8341NRFJ3rVBRl0ICBA/rdFykxuq6PefG5rOxsjuMcikEIExMSpk+eKghCpE0sXLp4/sIFoV3QNO3GZjdOePkV26dUVX32hedy83I5jlNVtUO79qNHPEPvTp42Zdfu3eX3glqmpIx/4aVwBZxYZ+++fes2ri/xhUUHRVYsL+DQ4cPrNqz3+X3QgMlJyRBCeuvixYtrN6yPifE71ykFpFtuvjkKYhBC23Zsv5iezvGOrGPAGtWrI4SiaOLU6VPrNqz3h3RBVVRd18O2COHW7dsyMjM4npMlOaFygvnuvgMH1m1YL/rK5wUpinMBJ9bxeDyiKIrecqEMYOApzjqCIJDmIA/pfEPAcZwbShBEPO/UIwd4vV5RFEuYdUIIcw+e5227wADGedqghGGELR+bJzhi0ZFUIpwJczvQGGPzNBA1HF4thNAwDMMwIIQGhOaSDMOQWzaPMYDnikqybDS7NwtVls5yHMcwTBTVWmDbBcMwnKcx8hTGmIyMc8nSE+m+s65YB2Ms8EKd2rUBKOUI4ovp6YZh2BJXNTm5Qf0GoihCCCtXqnQuNVUUvaR1RVUa1G/g9/lCnzIMI/1SOvmfYZic3Ny082mRkqVpGn0rGGO/z1elShK9e+VKpiTLtjQHAoGs7KwSxxpjzDBMg/oNfCFd0DS1cuXKqWmppBKMcWJilRi/n/aobp06sbGxHMcpilI1OTlc/TzP165Vq/QvKD39km7obrjHFetACOvUrrNp9brovmkKwzA63dE17Xya7dzz1oQ33nztdfJ/Tm5Opzu6FhQUsCwry/LDDzy4a+sO2zrPnjvXpUc30lWfz/f9jz/8MPfHKGhDCJHVSlHV7rd3/eLTz+mtYc88vXLVrz67Pd+KX1aOfelF+qbDQZKkV8eN/zNMF3bt/qt1p/ZkTxmQpE+nfty/373kls/nW7FoKS0Z7o1CCGtUr7Hh17VRr9cECKEuPbqfOXvGTT0RtFT6edt5J8EwDK2fZVkIIYSQrh3huNZyHWMc3TbW3DWGYczVOvSakFfiUu7cBYZhaCWky+a77j9XjuNK+W1H9H4jYB0y60ZOT7EaImqLIqI6y2Rf4h4lUghckEQrKQ3xpTe9iqiGUs1v5YfQPUHYkmKxkrquhzvrsizrUtBgmR3NPxmGMR+yWJYNSBJ926IoRvHdI4QkSSKTZUCSSjlz/GuIknX2Hzywbcd2oaQVUTeMTu07NGvazE2d6zduOHb8GFllJUXW9bCbtRW//Jx2Po3nOABAVk5OUXO6ftstt97cyl60c/nypcXLljovmgAAnudPnj715ddf0SsnT58iVDEME5CkGV/OJE3rhgEhHDf2eXqIXbZy+cWLF0tswoJaNWu+MOY5XhAAAJqmXbh4YcYXn/M8jzEQPMKDg+6P4vh96PChLdu2unlB7du2a3Fj80jrB1Gzzrbt28a99kpMTIxzsUAgMH3yFJesM2/hgvmLFvj8fgAAwwC/zx+Odb7+9pvNv23xiiIAgGUYOkXput6pY8fRTz9j+9TfR/+Zv2hhie9V4Pl/jh59beKb9Iro9ZJ3wLJsQUHBW5PeJtO6JEmjnh753sR3aMnde3anpqZGyjp1ateZMP5V+vP58S9+OWuWz+9HCMXFxt5zd58oWGfnn7+Pe3W8mxf04Tvv/qusIwhCTExMiScLAIDAu5XZe73emJgYN0uVKIoxMTG20jkHyWyJ4lEKjuPCdY1hGL/p5GxZXKLboVtbZzkyDgghvz/s9+MMgXf9giJXqhD8/1hWK3AV4iraJkMIdUMXjMKPwCxasHzc5g/RLPnVjbBTDqlEN3S6mrAsG25D6ixNpkJb3dAtx3LShdAFy5kwC+g4IITKREBcTriKWGfC+FdHj3iGZRkAQF5+3uChT0iSxLKs1+tdvW7t/oMHaclz586RnalhGHXr1Pn68y/JdYTwhk0bu/ToJorWVU/XtIbXXbdl7UY2yAT/+3zGkhXLxJBVT1XVzh06vv7Ka/TKxHff2bz1N6/XixCqkpj47ZffeDwCaS4xsZg+8pOPpgUkiQ1ZYhDCq9evKSIM469nflWzRg3bcXhhzHNPDB7CsgwGgGXZ+Lh4F4P3H+AqYp1aNWvWqlmT/F8QKKBTAsuy2dnZGRkZtKQgCFRs7/V6b7j+Bnpr4+ZN+/bv94es8aqqxsTENLmhMb2SmJhouzVBGMfHx5vrjI+PRxiT5gRBuLFpM4a133/Uq1svXO9WrVtNCcMYq6oarmSN6jVqVLfnqqsKVxHrmGHZ7bIsG06LGyrF8ng8oYUxxpZ1xGFLa7ll/okx1nQtOv05Jaz0wtWrAVcp67g3X7K8Awt/6LpOeEvVNKP4voRjIztC0+bKxLQq6nPN1YOriHXOpaZm52STdSo/P8/NQZdhGFVVDx4+RK9cuHiBrnQY4yaNm5DdjKZrdWrVPnDwIF1rMq5kRCq3ZRhG1/W9+/YKHg8AACGUVCWJLrIAgJOnTgUCAYZlMMY+UWx4XcNwVR0+cjgrOwsAgBGOjY29pkED22IIoaPHjhqGARgGIZRQOaFunToR0Vx+uIpYZ9IH7y1csojIdRiGEQShxFfL8/z5Cxd69OlFrxCjMPI/Quirz2bWq1uX/Dxw6ODtPbrTtYbn+dA9sjNYls3Kzr67fz/yU5Llp54Y+sHbk2iBMeOe2/n7716vV9f1Jo0bb16zwbYehmGGDB9aOB2qaqcOHRf/tMC2pKIoAx9+MCMzg+M4WZYH3Nv/i09nRERz+eEqYh2e5223Kc5wXkHMeyYIYRT1OzRnQMgXXx8FXiBNENZ3qIfeJaY2ziU9Hg/HcbC4+dt/jgqRYAWiRJRcrOt6IBAosVggEHAvDVNVNRAIIDu9P8/zosdjaxCAMJZl2bZCCIvZbiKEAoEA3Sx7PR7zRyzJMllBZFl2ODk7Q1EU0oSua6GVBAIB2gWfz0fFP84bdkmWAlKA43hZktwTphuuX1B41Y0zomSdTh06Tp/8kSvFbJu2Lut8+IEHW996q+2cvPfA/kVLFoeuNRDC5OTkUcNH2FaIMK5atSr9WbdOnakfTKZHsJ9Xrdr55+8eQSDSmgkvvxIbEwMAMCBsUL++S5otGDns6fvu6cdxHEQIQfTmOxMZlgUA6JqWnJw8zTRi/5s5IyMjg+M4nudPnTn91ruFOlRN0wb0uy+lRQvy0+PxvPHKBFmRWYYxDOO6a69zSUn7Nu1cvqA2t94WTVejZp1mTZu51Ie7R+eOnTp37GR7K+HnlT8tmB/KOgihSvHxjz0y2E39yUnJTzw2hP48ffbs1h3biFcGx3GPPTI4tiQ9c4no1fMu+n9qalrLNjcTTpUk6b2Jk4Y+/gS9+93cHy5dusRxHMdxF9Mvzvii0J41IEnNmjSlrMPz/AMDB0VBSeMbGjc2yT/LA1fRtssBmqaFuxW1aZxFPSTLculZxwxVU/1+fzgDDDPZLMtS8Td2dBq5qhABlaUXgJaVCJWOO8b43wloZ27IZS8YhqFPhRKJg4iozhJb/DdriMAPS9f10ntEONyFECKMKe0OHx/P87STPM/TajEAXHF9uPkWyzAujbAwxgaEDH2QZT2CQI/TDr0wd8EwDEEQSItkWdQNw9w7IVins4+b+y5Q0XnUQAi5r8EV6/A8n34pvdMdXUtBFQHOyMwMxxOvv/3Wr6tXiaKIEExISFw6b6Gt2Zeqqt/M/IrsBjAG6enp7bt1ZgADAJAVecRTw54aMpQWfuTJx06cOMHzgqZpN6W0/GrGTDdUbtuxfdTzY4jVs6zIEye8+carEwizXsnKuvf+Aaqq2n6gw0eN3LNvr8fjMQy9fv362zf+RkphhH9aNP+W9q1JnRjgz6d/Wr16dXJ33/79Q4YPtdWLybLc7/4B2dlZLMspinJXj56T3pwYWozn+YzMjC49upXaDwtkZGa4XDHdzjoQwihc46wo7qlpQVZWVmpaqs/ngxAqihqO/THGycnJ1atVJz8Nw0hLSyMvUpKk3Lw8c+FLly6lpqUJgqCqau1atVySKStKalqq3+cHAEiy5Pf7qSrb4/E6zOqXMy6npqUSaXJ8fHyN6tXNZKemplLNeVJSEr2bnHzBobMXL16k0uSsrKxwTUMI0y6cB6Vevd3vtCLY65T39o1lWZ7nyWJUYsQJ8/90/eJ53rKkktMvz/MQQvcmwwzDkKdIneb36uxyRZvDGIcu7rROywrlpk7y13nD4PBZlgecGtM0TVGU0jOyLRRFcTg3RQ0LfzvMELquy4rCMgzGGDDA6ylaLzxCMSmA+afX41VURVEUhmFkRbHoaB1erWEYsqKQAhhjs6CB53lqN03LEIii6NCFwhdUPlDUEl6QE+vc0upmQRA85WMeoOl6q5Y3lW2dHMedPHVq89bf6JVAIBBu6Js2adKrR08ipOY5bvvvO3yiCBgGALB3/z46RXEct2f/Xkw+IIxlRenW+XayiVY0LT4+fsPmTbRwTm5OOO5peO11vXr0JApXDMDuPbuPxsYyLIsQysjIuKtHTzLOiqpmZ2dv3LyJ5TgAgKoqmqaF60Krm1oBhim/F5TSvIVDASfWeXHs82VNT/nC6/UuWb5swaKFRVdEMdw6O/ihRwY/9Aj92fzWm6gLFcdxdBLyerxTpn1EvXpr1Khx4M899Kl5C+f3HXhvrD+GEhBO63lv33739u1Hf7a9vcM/R495BEFR1ds7dV4yr4jmF8aPe+7lF8hOCzi6BT43ekyYkfg38P9D+uQeAs+XKH0Phaqqotfr8/ls90N0cYEQil6vqqr0NIQQ8vv87n1VKbwer9/nI4YlFm5jWTa6Ov9lVGjOKxAlrqJZR1XVgCSR04cco5g/O7Nrt2VzijGWJInuBgST7I4UxgiRyh12lF6v05FbVVW6YCmK4tLn3Pk0JCuyJElEamDRXSOEyDgAAAADfKLv6jRkZspbkL9wyeI169eazy8Euq6lNG8xYtjT9MreffvSLqRxHIcx1nVj45ZNhq4zDKtp2rXXXNOkcROe5wAAEKJ2bdokJiSSpwKStOW3LVQStnrt2kVLF5O3ixB645UJ1atXAwAgiBITE9u2bkOb+2nB/A2bN3kLTUXhpt+2kHOThU5VU0ePGNW8WTNAbNo1feOWTRBCBjCqpjW87rrG19/AByMQTpk29diJ44IgIITi4+M7tutAK+l/z7097riTVrtl62/5BQUsyyCIcnJzf9v2myB4SMlbWt1cs0YNrnCbrE2Y+EZ+fj6JM3TfPfd+Nv0TWsmMLz7fd2C/IHggglUSq0yc8AZdcDf/tvmHeT+RYTcM49WXxlPL1PMXzr/9/rvE0kPV1Pv7D+h2ezdyC2P8xttvXc7M4FhON7RmTZqZo15aUO6zzv6DBxYsWhjq3UJMW8ys0zIlpWVKCvlflqXnX36RDtnQIU/06dXbtv4Yv/+uHj3pz9RzafNhobEmxrh71251ate2fXDv/n0LFi8sjBTGMGKYiQdC2Oa21p3aFzJBXn7+2HHPy7LMMIwkyyOHPW0m7Js535IZkWXZ/Pz8xcuWkOuSJDVr3NTMOp06dCyiZN++Z8aOpqGZet7R4+67CutECL3z/rt5uJick2L7zh2/rF4liqJhGHVq13krGNgKAHDi5Mn5ixYSx2FN00YMG05ZJzc3d9GSxeT0EJCkm1qkmFln1do1p8+c5nleUZXsnNz/knUEQfD5fKGbPmfDUEVVyYiQad+97sxiWeZgGxWOsFCYxRuqqpJ3zDCFLnbmkuaVlDHFUXC2ItUN3efzkWpR8dBSiqI4LAsej4c8aBiGJf4Lz/O0d5aQTSzL+nw+Qg8KIUwURXKXYRlvmYShLA1s416Fhq8qDzjwHC5OmIOs2TLuECEIIQnFZemAZd6ilTt3tqwC6li6YI4UZumCuZiZZpZlkal3zk4pUbKOoiiSLJW4fSPy+OSk5NCPW1UVURSzsrMLFYQYx8bGWsS4pUdOTk52TrYtYTzHJSclBSM74dw8e/cdhmHy8vMKK8EgJzenSkKiGqMygJEVmec4cxhKc0wgjuNomGPZL1tGIDcvD0FItmi5ebml3wgjhDKvXCG7LhIVLzkpmSzHuq4VFBTQoc7JzTH3TpIk2juEcaX4+KSkJJ7jVU2pFO/ksxwl6/y0YN7E9971+0uY7SVJfn38K3/t+J0J0ehigHf+8cct7VqTiNGyJH/+v0/v7HZHdPTYguO4h4cMtnXylST57dff+Gt7IWGqqt5xd89Lly+Hzj0+0Td+wqvkOoIwOTl51fKVZPuJAV66fFmrtq3pOCiKQlZhXdevadBg5aJltLOWr+KBwQ+dPHmShGNCCEUdjpmAaM4731lo2iBL8mOPDt4dHHYMwOAnHz9w8ABxH8OoKLq0z+eb8eXML2d/DYIOskvnL6xRvSYDAAaYc1SKRck6mqblF+QjVEL4xYAkMQwT47e3vhMEIb8g34AGAECSpPKI6hCQJWC3UpC4a5Qw6sRuC7rhgBDGxsbGxsTS8z/LsuZxsKwLoYcDEwGB/IICUo+baIQlAmNcUFBA/pckCWNsHnZVVfMLCghbm5tjAFA1TVFVEGQdn+hzE5UHRM06JCpRiYu0cwGynNGNcHlIL1iGAXbVRhRSiY418RUPVXlGsVlhC8evLEWyDiIlh/dl7h3LsmVs6hUK9y7TDiV5npdkifwvyZJ5sbAEl3RvTuCeMLPW0CIShBCaT1XEg85NnaqqEsbSdN1Z7axqqiTLHsMAAJBAMObm6P8+n5M8UNVUSZZCX3boRTPTIITMB09BEMyHLPcpQZxeyW/btl5Iv2jrJbR77x5XUZl5ftfuvzwh8kAAAISwIFAw5NHHSawaTdPOnD07b+F8sr5KUoAGdec47sSpEwuXLHbTn73797kkbOeff+LgDswwdDkYjx1CWKd27XYmH6DtO3ekpqWVyD0Qwp539qiSmEj+j4mJXbB4UZgXj7t27trm1takzozMzA2bNpL/eZ7fsXMHZTtN08JZJAIAunbpWq1qtdCvRdO0uNjYnxbMp0NxJesK4R6EUEJCwh1du9HCBw4dPHzkCDUkWrJ8aULlRAAARLBm9RodgwKtUDhJk/s/NGjt+nWhYY4AAILAewV7n7pitQOgapput4lRZLlv77u//2YOvTJs1Mi58+aaw1DSW4ZhqO6MezzFFREuCWNM37esKP3u7vP5J5/Rwk+PHrl05QqfKEIIq1ertnX9ZjpJzJ3/05hxL5DNgaqqG1atbRwMzJOalpbSupXtThNjfPDPPdWDVoIHDh288+67CsVFACiaZtgSFiJNdsCcH74bMWY0DUPpC2pINE1LaZHyy5LltOSUj6dNnjqFbstkWSZelIoi39Gt+6If54drwukDFb1iTExMuPCZbpZEHCbaDQCAY1nL9MBzXLgwlNS+rqzgQBgIMdtzn1fFrCZTVTXGH2M7V2GMFdOSYX4KA+D1eJxlcW6AMQ4XhtKyV7No0Oj4cxzrHDm1QnNegSgRpYGpwzSAEDLvEKlDCYGqFtqrK4qi6U6Oeaqm2Z6rnRH1/GQmzPIh6rquKAoDAITQotkgunSOZYFpj0y7oCgK7bvziLmxE1UUxf38ZzFa0jStcP+uaZal3zAMpbhVa2FzJRmYOu11/jl2NCfH3mJy5S8rZ307O3Q3ruv69Y0avTexKOTMtz98t3T5MlEUiR7n02kfE6U3QigxIaFRw0a05MgxoxcvW0LiBVeKr/TZtE+8YsSCsiXLls358buIMgcSS+FPp31SuVIlQliVxERzVKXjJ45fycoiB1ePx9PixuZ0TC5nZJw8fYoL7kCbNW0aGxNLbsmKcuDgAbrDnb94wdx58whhGOPNazbUr1cYeDA/P//w30dKPKgjhE6cPLFwyWJSiaqqb7z2esugDWhWdtYzY5+lZ4tLly6dOnuGEKbr+pT3PiTRn4i8p1nTprTa1LTU8xcuhLaOEKpcufINja4PR4/TB+rw2KHDh6CdLARjHBsTe+vNt9Arazesp98iwzC33XxLQtBeIhxI/IC2bdpEGvYcALBn794o4l6zLNv6ltvi4+Ns7za8rmG46FxVk5PD5ajyieJtt9xKf+78Y2c4wuLi4lq7ixmQk5uzeesWIuuTZHl0dpGORVXVbTu2U00I8aAgtzDGLVNSrjd9pWbUqV2nTu1oIoVFufd0kPxapjHLHOvyoERifDpIY6MgzBmqpgJgzzplAqMschgihESvSK2RLJmXvF5vOMlquTifRPeY+xiOEEKSLQZjDBjGYSOCENJ1nfhMRc0BTqpyjG2rJStpeXuZkd6RXVRoONUoKrH4cTvTXx69c1ujYRhp588DgIlrauaVzNDA0rZITk5u1LCRzydiDHieS01LzS8osNGGYhQXG9uoYSNR9EKIEhMSzF9PQUHB5cwMlin5PHglyz6dIsZYFEWzO6bpFvB4hHOp53JzcwBgMEYxMTFVk4sC81zOuBwIBBiGBQBzHFe7Vu0odCZVEhPJOJAWL1y8QPYlGGOfT6TOrACAzCuZ+fn5pDmGZevUqk1ZhAwRqURR1JzcnNNnTjMMCwDIyMwIt21lGOZcaqrPTj7nAIyRz+evXq1auAJuDUzTzqd17H47seQA4V3jNE1r1fImc85BMyCE7bt2Tk1LDf0IJEn69quv77qzp+2DC5csHjFmlBu1XDjCVFVtfettZp8VC9ntunZMT7/EcZysKH179f7ysyLv9KdGDl/+y89UJLhtw5ZSKroBAF16dDt2/DixTe7YvsP87+fSW+NefXnOD9+T40JsbOz2jVssOaopHn/qiVVr19AzgQNDk3AbEVGoqEq3Ll1/MMlsLYgsSEopdbyETW0rcZ+nrjyAMWaK+mfTCsM43Y0OZdKcS5LI5x4pec4FKkSCFYgSEcTXkSSJLljhoGqaw2aeOFdLkhS6YAWkgMPO0TCMgBSw9VnBxcNQhjjTyBhhAICiqg6ElehME5AkjFCoM03UIHUS70+LPFDTtIAUIJZ+xIAmivoNw3B5qrKOGA3HqSqKY9RLt3udvLy8WXNmY4ScA7hAAxKPxtAjGHHb1nUdQshy1tlO13S/3w8hFHgBYeT3+Qc//Ajt0qEjh3/+9RfBU/hzybJlqWmpHMcRueLDDz5E6/nrr91bd2yjIY8efuDBhIQEShjDMLb2GwY0Zs3+Op/kxlaUPnf1Mu91lq9c8c+xo7zAY4Sps2boTt89MMB0HKAB69WtN6j/AHp3zfq1+/bv5wUeY8wyrCAI5B/d0Btff4PZreLxp55YvW6trWD25ptadWjf3g0xO3bu/GPXn9To7NEHH46LjwMAGIZxbYNr+ve7L9yDbmed+Pj450Y966bk0ePHbuvYNtTxCmHsEYTDe/ZXrlTZ9kGiOff7/QaEyUnJDw66n7JOsyZNmzUpEoDu3r379JnTJAp1YkLC86PH0ltfzPpq45ZNQtBw8+knh9eqVRiI//DfR9p26RBOpefz+cId7Pve3adv8P/8goKmrZrLsuLygGkLhPGBP/fYHvcAAHd2u6PI0Bbjxi2bX87M4DlOkqRB/QeaWSccdF2/9eZbzMPiAIzBth3bCxmUZUeNGFklsYqbB8v+uK9pWow/xjY3jCAIiqKASmFICWrOIYR+Rx8XsyDbEmfZon6SlaK1jBBWyuVGURS/z88ypbJpdE5qZIYkyz6fL8bvJ+nc3BNva+hiX9IyYmGCUIeiYptcgShR9rMOy7K2jldmS2RbEG9zgjLJvwosduYMYybMIrOnERhLdBAjldjOOmVuYW3ZMloqL6u2SI9Ir92bSzuxzkuvjd/55x+hZkeKrDz68CPmANLDRo04euyoIAi6rl93zbVb12+26xWGEI0c8+yVK5kcb91EK7IyasTIMaNGswyLAeZNCWaiBsdxjw97MmjAql/fqNG2DZuZoEh6+mf/W7x0MVHpe73e77+ek5iQAABAGB08fKhDt86EAEVRPpj0ftvbWpOnEhMSVi//BWNkG/Bx9PNj9h88UMoMJlM+nrpi5UpiNYARzsvPI2dPURS3bPute+8etOSFixddLmEjx4w6/PeRUPtJWVYeGnT/js1bWYYlEXmfe+nFy5cvczynalqbW2/74J33wtXpxDpnz5078veR0H2lJEmXLl82Xzl1+vSRv//2eDxkP9HwurDx6M+cPRNOmhwfH98ofAKp6HDq9CmaO6hypUpmU4qEypXpPolhmEYNGxKjCwBAalra4b+P0DCU+fn59CmO46695ppwzfl8vtK7tF68ePHw30eotR593wzD5OXlZZu05RzPu9ytnz5zhrwgy/UCSeI4zjzsZ8+doz7nNR3zSJagMxPsTH0t1lvmks6KPcMwSMlQ1iHRIRyIiQ60ISIjMd9ysLNECNGOC0bJabkoysQVmuM422EH0TrugPCv0hJMDiFEXxBEJeRQcrqn67qqqqECDFVVHTTbzgswMfEnGw5LQCv30biMoLWeHuKzQgz5Qtk3lGZyzOFYFmPMFPc/Iu4mhWFE7GoLBzJiJRZzDjJPWo8iQ6B5UrHQ7PBSLEnB3e+fnN5W4xsaB6RAqB+4oqo0tZ0FDMMEpMDe/fvITwhhvTp1k4PGUAzD3JTSsnatWqRjefn5x08cpy58x06cSEqyN5syAyFUp1bttq3bCIJgQMMSA6VWzZpt27QNTa+n63r9evV2791DmoMQ+v3+tq3biF4vsSQ3f38JCQltWxdWoqjq5YzL9EELJVWTk812Uk2bNAUufMFwcXengkDB0WPHKGHxcfFtW7eJVIig6/rhv4/QrW56ejp9CwCAgGQfjpNl2bPnztGShGtdck/ZhGbqec/dB4LbQ4wxnQkCkjT1/Q/N+WDM2P77zvvuH0AXdV3X3axZiqKs/2XNTS1bRkrkwcOHOt/RlbySgCTN/OTTBwbe7+bBJ4YPXbJiuS9k2y7J8rAnhn7wzruRUmLB73/+cdc9d9P4Ot/M/Oq+e/qV+JQFWdlZt3VsR60ELTZPJDGg7YOGYZiPw7SkoipdO99eNppzlzBLrgzHQNcWYZRLx02MMXFTjxSGYXi9XkKbEUmIFo7j6INmQJPff2lAvD8pYdHt+SwLN0mX5ObBqM3cKkSCFYgSZTPrkNyLRPjNsSxdyLFjxnKBF8JlbLR4f5Y5nAmzwPz5EkU9oViSpDI5FQqCEAgEiHYlEAhEZ1zrPlguQkg26eot/rJm709nFx+3rJOdkz314+nIThSGEHz4/gcff2Qwx7EAgPMXLnwy41MyB4oez9IVyw7//XdohYauJyQkfDb9E9vZMiBJU6ZPdbNlu5KVNfWTabYCOozQ2FHPJtt5LIgez8Ili/fu3+9cOcGhI4epPjU+Pv6tCW+Qw6BuGAX5+S++8jLhQsMwnhn+dDjvgvWbNqxdt04I4VfDMCrFx386/ROSvFg3jNtuKfIn0TRtyvSpBQUFDMvqut6yRYo5Kd93P3x/+O8jJEiPLEsIoRKHyzCM2rVqj3q6KOXl6nVrN2za6PF4iLh/wvhXEypXBgAYENaq6ZSQxS3rFBQUzJozG0KDCTEQNgx919ad1zQoFJQdP3Fi+qeFftE8z+/844/ftm8PrVCR5T69er/8wjjb5hRVmf7pJ7YhRS3Iy8v7avbXoVQBACA0HntksC3r8Dy/bcd2c0oAB3g9HvJeMcZ+n88c433ewvkvTXiVuHarijLwvv7hWOevPbs//+oLf0iiP1VRbu/c5ZVxL9s+ZRjG93N/zLiSQdLGDuo/0Mw6q9et+WX1KjGYGT50Ix8KhFBiYuKDgx6gV85fvLhm3VoaemdQ/wFJVZJKrAe4Zx2GYfw+n63uxjAE8x5NUYvNcmGlW47eEe71twzD+H1+Ww6zxNCzILqM50QaVCxau99P9Pyco7xOEARa0gwuJFq7BT6fz+/zcxzHhCyyXq/X7/dHqrGxLLKW9dF9vpII9joWQZaTEbWjyMtlGRxE6HVz087TkqWkQxfcHLhC6TETGVGX3cpOgjTbjka4IYquCwRlIxI0g2EYURTprOPgKkVKlvhJh35DoZXQ4LeWB3VdV1SVdNFZequqKimAAdB13SeKHio4KC7PEL3eEg2/SY4I8xWe532iSL57lmHM1JrlW+Rd0ZIAAE3T6Cu0xEoyQ1FVr9criiLHcaB4KiRAgt+KojeSWccSBgqQIMCiSNTAHMcRcT8IZsN0mBHdigQhgtlZ2bToD3N/eH/qFDL9Goax7udVNwTjyhiGkZ2TXXImQYw9Xk+leHu7L4RRVla2PW0Yv/Ta+N379hKVPoQwy6QRtCAhIYFsU1RNa9Hsxo/en0z54/0pH/44/ydfUHO+fOFSElXJmWiW5cw+Yoqi5OXnM8EorJUTEqg65fSZM/0fHESODrIsP/XE0EH9B9IH73tgwKnTp4nWz+PxUM1rsUFAyO/3f/vl13FxcQAwAGOvKMbHFbmo5ublaqoWoasD5nne7J0TCAQCwUwJGKMhw5+6cOECz3OKpnZo2/6zaWHD+biddTiWS0oq2j3FxcWF4zme55Nd6BOcwTJsUpWwZo75BQXp6en063GQfWVmZpJ/VFVtUK++ects1nIzDFM1OZkYXUQE0TSRWGBAmH4pneY5ZwBj9k6nNDMMo2la+qVLoTUQP6ykpKT4OPsgtOE+vIgQExMTY9q8Z2dnp19KL4zWHv6bBFHLdcpDy+0eLMu6lJaaM6JZ1j4L67uPP+ISjEmk60wqEyZhJble5oQ5gPixc0GUkC8yujYYhpFlmVRtGDrC/yonOedJtDXLVUOi5iCESPxAl5vcUsJ9ZkkLSm/yVk5wYp3de/dkXslkQ9xiIDRUTevX5x7RS3YbKNyMagHGeNuO7bIiMwyLIKxatWrLFiluHrxw8cKBQwdpXD4S7Sa0GISw4XUNr7MzxdJ1o1q1amvWryXdgdCoVKlSvz59vR4PBsAjCObNY0Zmxu69e0hzEBqtWt4UbglOO3/+0JFDpCRCsPWtt9kuIhzHHT12dN3GDfRKIBAo0ayCYRgI4Zp1a2NiYgEACMIaNWo0b3ajbWESJAUhBBgGQqNBvQbXNyqKivLHrj9zcnNJHP9K8fEuY7I4w4l13p/y4doN60K5XgpI48e9/N2sbyJtDEI46vkxqampvMArstKrR8+5c35w8+CWrVuHjhweExPMaegVbXf+qqre06fP6Kftk6kcOnK4/e2diOFmICDNmjHz5edftC25e+/eAQ/dT0K0SJK08Mf5Pbrbh5HfuHnjiDGjCWGqom5YtdY2oanX6124dPHchfPoFZ9on/HPDIZhVFUdPmokcWGTJXlg/4GzwqRqz8rOenToEF3XGIaRAtLoZ0ZPeuMtenfCW2/s2v2Xx+vRVC2lRcqm1eucm3YDJ9YplDiFOi7h6A2qfaLP7/fzPM8y1lOiE5U87/f73Wi1LKuS5Zbf7yeNYuy0XeM4ztycwzs2E8axTpuDcKLREkGVUwxwShVDZLY6yduNreZ/oij6/X6Px8NzfFmtgBWa8wpEiQh8zqk7nCRJDh+3U2M8r6iKJElkwXLpxgYAMAxDkiQ604nesEl4HYAQkiQJIggAkCTJoQYIoSQFw8jbechHAV3XLbm6KDiWM0/AmqbZGiTJkuxw2hK9oizLGlmwJEkr/oKIq78BDU0tITW6rARfkFLCC3I1KBDCqlWrvvvm20yhEaRxbYNr3TwIAJi3aMGq1au9Xg9JPPbWa6+Loki3yeaSX8z6ascfO70eD0IoLi7+/bcn0QHt1KHDornz6DZ58rSPjti5hjjjumuvnf/DXLpN3nfgwOChQ+g2+d2Jk2gOn1YtWy78cR7dJm/ZuuXbH77zCgKJzPjexEmRNq2q6qD7BtzV8y7bu8dPHJ/0wXtEUqyo6rAnhppjxVMgCC+kXxz85BCv17psQYhiY2O/mfkVwzB0m2wu8PYbb5m3yeHoZBhm+odTJFliGBYh6KwHdcU6GGO/z39Ht+5uCltw6PDhpSuW+WNiMMYeQXh/4qSEMJK3v/bsXrZiuc/vh9BIrpI86c2J9FbNGjVr1qhJf34zZ3YUgqVK8ZXMSZO2bN26dMVyv9+PMfaJ4huvFmU/TE5K7tG9yLV74eJFy1Ys9/l8EBo1qlef9ObbkTYNIby+0fXdb+9qezc5KYl2B0KY0rxFuJJr1q8lg2m5bhh63Tp1P54yNRwB5oCYDmAYpn3bdm5KgogWLEvcQ5cozJMoisTnXNXCzoEkHSEJnuW8lSsTgSTJY0gIE0XRYePPcVwRYY4BzB3gYMBlsQ112AxACAklIZXzXo+X+CpFR14UiKClMsnA43BaIakDKRxKOrxmN/EGCaifMvnHoaSlOTNhjMkZ2eJxjIsncHQvNS3bTEflB7esAxG8fPkyY98rnFA5wSW/Z2RkFGpGQ9SflStVql69uk8UIUSVK1e+nJERbu7RNC1cHLWCQEFGUG8FAE5MSKRvWjeMnOxsEMz9JAhCjerVg+rPYvtuTdNycnNpE2ZjRYTQpcuXSK4djLGu6zWqVydqYFXTzEdinuOqV6tO1Z80FLczGIbJzculXWAYJjExwf334AZm/TTGOC421mycmpWdBSEk2laPx1PJTi9bSJuDAP7hIYM3bN5IpmgmfIJgwzB+WbL8+jDxud96950ZX3xOIyBTXw1VUbp37WaOgKTrOkSIvKKc3JyefXsXhBG5Orjd8BzHBZkYQrh6+S/Uz3f/wQP9Bt5HjC4kSXpv4jv39buPMqDZ3WTD5k1Dhj3hC8p1zM2Zx0GW5UcefPi1l18hj5HttjncmNnogud5Psw8+udfu/oOuJd+JwLPsyRfJEKxsbEbV62lEYl+XbPq8aeeDA0nTcxGt67f5OYDPnrsaK97+5KSkiS98cpr1NsJIdS9d8+z587yPK+qSueOnWd/MStcPRHsdcId6gzDcK8Aouc9RbGmIDCLzLxeL4mUFi5xXLj6dZMOy7KCEHNuYrMtKwrDMKGefuaS1GjVYhFGx0FWFIxxuEoiCodjhqbrQNdB0I23zJVrpAuEdWRFsWzCVFUld0vMERFZBNOIrjsXdg69SczVoogY6mxASCssTWRQcxcios0lXA5RKZug4xAaeMUMh0oiEgmGm3WcvDYtU6gcTMGqyLKDxMnZNURVVRrYi2UY85ZI13XTrGM4EOZgo8jzvCRJttZqDFMsuWR5nGg0TSNZARCCHMeZZ51CWWXwjXpNmSUZR1tvMzwejyRLPC8AYkhUPM95GRuYIoTi4uIeGvSArUEaQjDRZF+XlZ31y6pVXDDQ5OEjh2mXWJZ9cOAgsocwdL1p4ybmerbt2H7q9ClSOCBJNMmKBRDC3j3vSg5GU88vyF/5y8/kf8MwWqakNG/WnPzECBG/EJtu8/y2HdttJ2QDQlmSnx46TLBLuq4oyvKfV5CjE8/zfx/9Z+78n2yIRCihcuXePXvRK/sPHth3YL9QmCcR9OnVOy7OJiWFYRgd23cg7iXEfNEsDmhQv8HTQ4dRj5zNv20mmSVZlg1Ige/n/siFxPe0EgaRrutPDXmSiEY1TZMVZc6P3xPCEMYFBQUuj3huWScxIXHSW65EYalpaaOee5aaAHs8AvVFZ1n2jVcnhLNt+/b77+YvWmBO4GjLOrquP/P0SGp7cOny5RU/ryQlNU3r3rVbOM25GcQPa+4Cm+yEsiwP6HfvN2G2h4FA4JfVvxK29gjCzt93bv5tix2RWtPGTcyss2rt6nfee5dI8zDGbVq3sWUdRdMeGDCoT++7bVtv1qTph+++T38++fRTp06fJqyTm5v7wvhxJW6LNFW9qeVNG1etpVfenfzBK6+/RsWM/vDhOC0oe5Egy7IxMTZhKAlkWQ7HOl6vN1wCRwvMG3aL241L5ZpDAkc2JLOkGVLx5sI5bOu6YOmIIAgxMTHkcIQxDhdSiXGdvAcUt2xkGMZNIh+B5y2bd4ZhKGER4f+H9KkCVyFchWZyH/q7RLj0m8MYa7pGc0eaE4OB4jExSIaOQlmRqjoEwUC4mM8Kz/NRZBYiLnwlejSHxowyoEGjPFmcocxRbaIIyvRfwYl1Jr05cdxzL5DEhSRNV2laIjL7wU8OIS9e07TWt9722suvhJYkCRy/+HQGPTpt3Lxp8vSpRHfj8Xheeu2V2JgYAIABjarJVX9duoLs3xGENWvWDK2Q4IZG16/9eRXtxcxZX6745edwUplwSEhIWDp/EUbI2YUFI0xSD1E8+sDD3TrdTmR9AOOaNYrC9DVr2nTdL6tpaKZfV6/6Zs5sr9eLMfb5fF98OiMuthxzvEUNJ9a57tqw0SSjA8Z4z769OJid1db5iBQTeOHWVjdTufCZs2fpMZtl2SN/HyE/SarRlimuwjTF+GPM1p/VqlaLQo0q8HxKMN1mRKhRvUaNMFEdY2NizYTNWzh/x+87C5MaxcWFs/L5z/HvKVoJ6IJFtEjhimGAVU3zB1nHIvGkD7IlOWw74N90UokINFITQsjr8ZQmGUW5ouxZh+M4GpYMhDhA0RNQqB7KsiCaeSI6LboziPJSD3Knubn/drfhMA7WkuWWIMwN3LKObuhnz54jCRwRRokJiWbvzHOpqWSjhzG+mJ7epHFj2uHMzMys7GwyHAzDNLyuIc+TyKBaQkLCsRPHqVo4Ly+P8gGE8J9jR6nc9uLFi+GUWZqmnTh50pZmDHC9OnXpPKcoSmpaKtFMIYxEUWzauIkoFurAz5w9S+YhhmHy8/NpnQijWjVqUv9ICOGZs2fDhdwOB4RRUpWkcN6lsiKnpaVRlZlZaY8QOnb8WHyc/cpeELAPLvnvwC3rXLp0qVuvO0m4AkmSnnt27CsvvkTvDh05fP+B/STk9s03tdq8psjhaOJ7kz6bOYMY4/E8P//7H2lazS3btrbr0pHKP9hgODCO4/Ly83rd24eesJgwwWN4nj9/4cLtPe3NFyGEW9ZuvO7aQlvYI//83bNvbxqG8tOPpr0+fhO5ZRhG2y4d0i9d4jhO9Hq3/76T1inJ0txvf7ijazfyMys7u0ffXm4C/5ghSdIbr0wYNWKk7d0DBw/efd899ExAx4FlWUVR+g0aEE4DGhp74N9EBAsWWTWIN6tl4By8TS3dNi9SJLRCuMXIfVJjl2dsQjn15DWTZdn3mD15QztLKomIdZzLmwkLxVV7Vr9KyarA1Y/IEjgaELIMEwgENL2YvEtWlIAUMAxD1azpCC0wi+d5ng8EAnRa8nq99MvDxdMyukfUnnIOMC8KFvWCRVhqzizpHmbNP1FEmE+UPp/PzQxnGTGe54mzRyhCl4VAIBBpc8A961SqVOm1l8YjjBnA6IZ+a3EL+2FDnryccZljOYigOWW3GQzDIIQ+/vR/MbExAABDNzwez8TX3xT4wje98tdfDv99mCSLiPHHjB7xTGig+BLx+64/Nv+2pQy5RxCEBYsW7tq9i/yUJJmq9HVdb3VTq+5dirwX5i6YZ5s8JRTfzJl9JSuLJLK8cOEifUTV9bvv6k1TDmq6Nmv2NwGpBAd1Eh/zuVHP0gABe/bvXbN+nSdkHDiOu3T50kefTCM/dU2P8fvffuMt8hYwRrPmzM7JyXHzAbhO4BgXP3L4iHB3zbERHYAQmvHlTBy00+vbq/f3pmDgx04c339wP4lW5PP5nhs1JgqJhiAI6zasL0vW4YUly5fSzRDDMEXh5Q0jpXmLZ0zRQDdv3XLm7Bk3rPPlN7OOHj9OXi1rChes6XrPO3v0pZpzDH6c91NBoMC5NoRQXGzc6JGj6JW5839auepXW9bJyMj48KMp5GeBFJj+wZShQ56kBRYuXZIVJhqEBf+2SNB8nrIMsXmvijGWZCkKdW50bqnOcDjFWGSV7sXTJC1jKIszxX1rJFlyaWCKMTY702iaFu67Y1mWDiwufo6h+eTcoGKbXIEo8W/MOrZRNm25O1yozjKnxFI/wzAYRNxuiYVpAYfOgnKzcTZ3x2UTTNDTyM1QOLHOC+PH7fjjd6/HAw1Yq1atH2d/R5fA+QsXTPv0E6Ichgb89quvachtC0YNH/Hogw+FhsTGGFnWozdfnfDCmLEMw5Joj+azzKq1a96a9LZFF22L3NzccMZiTW5ovGPTVjI6CKPv5/7YunMHn+jFGHg8wqwZX1aKj49IRowxig/jv20YxrXXXPPtl9/QkktXLm/dqT3pAsbgg3ferZpclRBz4NCB4aNGlq1w7957+nXs0JFK6oePGkFjzpvh8/lmfv3VTwvnE6pYlp324ZQqVaowgMEY+Ryj0jixzvkLF44dPyZ6xdAoa9k52UePH4vx+wEAhmE4GKgnJiYmlhwZFAAAkpOTbSOrAwDy8vJoc85wiIDn9Xob1K9Pf6qqeuz4Mb/PR3bldevUDWfIHAVIXNL69eqZrxw7foxaCdasUZNm8srKyirzWTY+Lt4cao2YcIQWYxkm80rm5cuXCVUcz9WuWbO6Y95GCifWoZkEQ63ticqacHH5+XzYNldWYBiGJp3keT66pB4OCH1VtAsWV+XocjSVkhgKjuWI4J4I9w3XBgVR7nUghIqqEHdGwzCobKacYG7OAotbqgEhNLnwuec2r6d8lUGGYSiqQq0EzYTxPK8ErQQVVbFoRYhRorOyhUgmo/PsoaHHCeu4H7EoWad2rVpdOnQi0ggI4T/Hj2ZmXQmdeyBC19SvX61qNfITY7z/4AGiY0cIJSYkNGpYFCrxxMmTmVcyiVGiIAgpzVvQpad6tWq0OQsURTlw6CD5HyFUt3ad2rVq0Z9///N3+qV00lx8XHyTxo1tu4MQ+n3XH8T0DCFUJTGxYZjcx7qu7z94gBzCEULVq1U3r0oOqF+vXudgFzDGh48cTjufRgi7cPFi5w4dC+PrKEr1atXoUyzLtrmtdW5errOgBUJYqVKl3//8gxRDCNWoUaNeHfskm8UeRKhB/QY1qlcHQZeVg4cOnYk7SwirXLnyDWH8wUHUrHN3r7vv7lXk8NGtV4+9+/aG2h0HJGnaB5OpSzOEcMiwoUTeqijKXT16/Dj7e1r4w6lTFixe6PP5IITJScm7tu2k++jOHTt17tjJlpKL6eltOrcv/GQVZWD//s+OKJKMdb6z66HDh4n9ctvWbX5esjy0BoZhdF1/bOgQKqvsd3ef2V9+bdtcdk5O/4cGKbLCMAxJ4PjhpLCZwM0YdN/AQfcNpD/bde149OgxQliXTp2Xzl9k+5QoirM+/8JN/VnZWS1ua6VrOjFtGDVy1Duvv1niU4qiPPbwI0MGP06v3NaxHfGGU1Sl++3dFvxg42VGUDaHc0EQbPNCwJAU0STjAZlaLXoGUgnJROH+uGHZoYfaE4qiSLZrzhb1tEXsaF3FMIzoFUkgTuRo6OgMj+ChhJWJC6mmaaJX5FiOTBgRpG82jRhCyOPxFL4gpgQfhAqRYAWixL+tiJBlOSAFeF5QZNkyQxgQknyOEBpRqCAILNOAqqoBKSAIHjUksAZCiOrtmUgU1JIkkUAZkiRF7WOkmAgrE+WJKIok+iTDMJLJHoHAvFUyJ3AMBAJRt/6vsg7Lsu+8OVGSAgzDQggLAgVjXnze4yn0rbkpJaVLx44cx5PII1FkOvN4PKvXrklLSyM/EUJDH3/C4/GyLIsQlGR57LgXBIEHAKiadv11Db+aMZPneACAYejvTf4gNy+vRLVffFzc9MkfkeBFBjQaXdfIuTzFmvVrV61ZHfShBiOfGi4IHkJYQJLGjns+dO3DCHtF7/gXX4rxF5q3Hjh08Js5s202BhD5RHHahx+R8BWGYVzJuvLsi8/ROMvnUgv1+YZh1KldZ+yoZ8l1wzBucudPEop/m3V6m6J4btu547mXXiDxqgNSYNHc+eYwkVGA5/kDhw7t2buX/DQg3LPjz7p1CjMqHjpyeOy454n3f4EUmPXZzPsHFCn8p3/6SU5ubolNiKJ4b99+UdC2d/++r+fMJkyAMd73++4aNarTW2PHPW8OoEFAQjM9N3oMZZ2z587SSszQDaNenbrvmAJ3zvnhu6/nzI4NlqRudAihhISEAffeF0UXLPi3FywzDMPw+/xEb1BiQD+XEHheMEX1Mi8ouq77fYXR2hHGZi23qqrlpDUrIkwQzJ01h+MkhIWKHhBClmWU4zhaSbHKDcPrLRaGEmNsWxKUXVahcmEdSpwzleQsQGUkZfLyzHo7Swbe0BhE9P+ryv6XdoEMDhu+CxaYexGdfD+icYiSdXRd13SNepeZWcRsDsKyHMY4IAVC/dAwwLqux8XGiT4RAMCxXJmcUT0eD900IAgVRQlIEmnbbH/JAKCqKg3J7n7WMdtxYoAFXogq+2z4+gHwer1kKBBCMTExAUniBQ/pgoPxLsa4oKCgyNowmOCyRGi6rgdfZUQfcJRv66cF896d/CHNn5uXn0dGUNO0lOYtfphdaPuHMf7si5k3t20dOnOqqtKhXftd238PJj/EsbGuYnw6QJblJx8fMuKp4YW/MRgy/MkTp04RPYkBDfqafT7f5OlTP5nxWfBRnJuX58azIis7u/e9fRRVZQAjK/LDDzz0apg801F34c1XX+/buzehX1aUBx97JDsnm6iZNF2zXYN4ns/IzOh8Z1eq+VdVxU24GQDAjC9nfvHVl7Rwbl6uy284StaRZTkjM4Oqss2DbkktiRDKyMwIPWwriqIoShQ5Ex1AdODm1vPy8zMzM6malk7IDMMUFBTk43xa0qVHDkIo88oV4oclyXJBQQmmn5ECYxwXG0u74FOUnJyczMxM6skUbk0hhNGfDMu4DJkrSZL5BbmP/hF9Fr5wrkOhM55tyUhdmVwiVJ4Rjs6o9zfUD6vEFIfRwbz6mzMquiEsiuacvcAc4MQ6qqbJsowRNgzDssoahiHLcqjPM011TKHrOsmTaCkZGvz2X4au67aGFrIjYV6vV1EU0iNZlp3d5os1ZxSNQ2h8HVmWCzVoslP6GcuZ0QE8z4dTkoQ609i/IFVxji/mxDod2rZLqFxJ4D0QwapJyebaGzVsOKj/gFBDBcMwrmlQLCdKixubD7QrqeuaJdrI3n370i6klcj+EKJ2bdokJrgyHwsHA8KWLVLq2umWNV27uXgmvd1791y4eJHjWIyxpul39+oNIWQAo2pa5cqVV/zyM/GiBwA4+BI0vaEJHQcMcKwpRUhSlaSB9/UnUS9VTa1X114VDyGsXatWyxauJHhnzp45cPhQqJkKiTr465pVheNgQK/Xa/+CDK1Zk2YOTbjNc/4v4Mmnh81fvNBf0uZOVpS1K3+l2SvPnD3b+c6uhK0lSRr3/AvPjx5LC3fv3ePvf/4J/f4KJOnz6Z/07+dKMjb4yceXrFzhF0UIYc0aNQ7s2ktvzVs4/4kRw2ODGwXqwqfreuMbblj382o39TtAkqT2XTtnXsnkOE6W5YH3Dfjko2luHpw7/6dnx70Qa6fPQQjRNaRAkqZ/MNnsTOMe/6VI0AKv1xvjt5dimcGybOl3GExIPpiSCQumzFFVlarZEUIxfn/UGrdI4V5qGp0zTUS4ikRhFfj/hato1tE0TZILZXSgeFQUA0I9OEnIimJegLweL93lSbI1s6SiKJIse0K2w5LslMDRAoftl2EYkizZHBdCwlD+t1BV1VayL8lS1OdcJ9aZPO2jfQf2hzqflgk0XW/V8qbnRo+hV8aOGv3AwEEkUGNBQf4L418i4hNN07p26TJkcDB7CoTzFy34aPpUQRAMCBMSEuZ/P5eGoWxQfJM+9YMpBQUFobmYIIR//rXrgcceEV3Igg8dORxOZNzt9m7LFywJ5S2MUF5+/qNPPs6xLABAUdUHB95/d6/etMBLr71y4eKF0G2soqojnnq6QztXqfCmfjJ99949HkGAECUlJU1+931bLjcM492J79SvVz/0FoRw7/59Dwx+ODQcp6brKc1bvDj2+XCtO7HOrt1/rdu4Puq8c85QFAUUX2WbNG7SJBj6X5Ylkh6BxD2tVbNW5w4dacnPvvh805bNXq+XhKH8ZErYneMtrW4Od2v9xg2/rF4V40LkKng8XJgpqmaNGuZYpGacO3du6Ihh5F0GJOm2m4sFeNi6feux48dt9+99e/cpkSSC3Xt2/7pmtSiKxJQi3K4FIdT2ttZmM3Az/tj15y+rV4U6KilqCYZETqxDbA3LiXWAYwxlpbhwyLI95HleFEUSVCVqFRLLsj5RLKuk36HQdF0URS6Y2coi3SeGtqGsE2qS64DCFySKhmE4m+Q6SGhIxDSbcSjJwDSCvU4ZeCoxgOdctWgZPgeld9RLNULIMAw3nbIIvl12wQLL1gpCaJs/JaLkYqQSAufDl3t2pEnESqzT7ShwHBcucE4kwBmZmeEIysnJkZXCDW9ubq7ZX1qSpPRL6bQkjW3OMIxhGOZbYRvG2OPxVEksCp1ZuXLlOrXr2IYoDCEsWw4GD0QIpV04T9JFY4xj/DHhfIfNYBgmNy+viE4MkpKSZFnmQ/zXJEV2f9RPSkqqU7uO1+slqZAdWr98+TJRF2KMBcFjDiFqQfVq1QmfqZqanGTvjEvginUMw6hVs9bGVWtLKVAxDKNLj+5p59NsdbOvv/3W0uVLxeDmwzAM0pwoir+uWb16XVEyFQghmUt5nk87f75Dty4lNq2p6q233Lrwx3n0ygvPjn1u9Bg3U9bTo0euXPWrTxQ5jruSldWtV2Eea1mWhwx+fOKEN0qswefzzfr262++m01+YozXrPi1Xl0bWTYGINy+KhST3/0AYUy7EE7jLQjCkyOG0eQ9zZs1X7l4qU3TGHMct+CHubVr1SaUOAfXdTvrEDfbUiosnR83DEPTdRqh3VyYJCO2rQdj7MYwWwvRWLnX+FnIps2F1ukAmpgYAEBclUtvn+S+C5ROXdedw78LglD2RhfkvOO+vG0NDnedkwY6RwAtsekydIyn9URUp6Xkv6z/cU9zuZt6lQdUTZMkiYaccWmpZIGu6+ZJKLq4kBaYv21MElliDACQQjTn7uHyZBdqm+yyfvdhGHVdJ9aSJNJFubPOocOHdv75R4kuhrphtG/TtvEN9p7eFtzZrXv1atXIeVVVlYVLFpsTBriBYRg339TKnG1k2YplNFa8BTv/+P3QkcNuvCRPnznDB8MM+P3+Rx96hLxCXdcTExK+mv01qQRC2Kf33c5bS4of5/1UJTGBPFWzZs2ed/Sgt7bt3P7PP/+QVUPTdBrem+f5k6dOfvv9nHB1mvHHrj9dOoC2ua31syNHCR4PwJhhWdvcgLaIknW2bP1t3GuvxMRYvTosCAQC0ydPcck6A+69jzp5qKq6/OeVmqZFxDqapt3epYs5geOO33dkZGbass6S5cs+/+oLN8cZ0eslDI0QiouNNe+L5y2c/8TTw8g4qIqS0iLFDeswDDN52hSSNltVlM4dO5lZZ+GSxd98O7swkSUAvmBGRUEQDhw+tGvP7hLrByTbXpjgtxZ0v71r99u7llwuBFGyDklH6CZWUnTxU4qUWRHCsmV2zjgcExNToo2HBRhjq+Y8OA58JEaDdDnmOc6yeHk9nnCJLHmO410f3ct7M1WhOa9AlLiKtskWaLqmaRr5jp1TuZrhIIYOPeNommYb7sl9cw4g9Ze4sdWKx2YPha7rdOvqQJhFSGExN6aVlNice1ylrBMfF79s/mIEEXEOWb9x4wdTJ5co+RVF8af58zZu2kSvUF9rj8fzz9GjffoX+vzKinL/gIGb16y3XWL+2LVrwsTXS6m8q1unzrqfVznneQQAYBTWiwgh5Pf7f5w9Jy4YFXD7zh1vTXo79HQGIayaXHXW519Qdvn5158/nvEZGTFd1/837ePrrrkWAIAxvnT5Uq9+fUhJWVGeHvpUdK7QVynrcBzXNKhFBwCcOHnSzTGYZdmL6elp58/TK1SMyTBMQArs3ruHXC+QpCGPDm5xY3PbejKvXCm9d63X670xmIw9arAs26J5C+pkfjH9oi1hRM1itvXev38/LYkxbnz9DTQ+14mTvr/27CZfVIEk3dunb3S0XaWsY4H7OdbBL8QcncnrqGUs85CUpYGmaZR1HAjDxaO1W0JbmtcywzA8Hg8p6TWM6FxwwP8X1nFQVrtc4wEADMu6FHVEvdFxH0vLAQY0yCYJIaTruiWzpDncJM/zZqdEM9nERE4oFA4V23LxPK9pGpmTNE2LOkrEVco6EMITp04ihMhOIfV8qu2mBGPs9XrNcqMrVzIvXb5MCmOMr2/UyBN0E5Fl+czZM7aCIozxiVMnDcMg986cPROFDJphmBOnTkbKdgjjmJgYc8jIOrXqpLRo4fWKGCFRFI8eO+b3+xkAEMI5ubkpLVqIwXAqaWmp+QUFRLeg6/qhI4f5QvMgrGpaSosWJPCKruvnL5xnSFB6jC+mp7do3pzjeACArMiWWNUnT53UNJ1hAMI4NiaWhpgJxVXKOnn5eX369ysoKKBJQ233yMTta9WylfTKjC9mvvXu20TQhxD6+vOvaITRA4cO9ujTy9YkStO0QQ8/cPHSJT7onxvFHtnj8Yx+fmykyilFVTq177ho7nx6ZeyoZ2noJE3Tbm7XOuNKJs9xkiwNum/gptXrackhw55ctXYNMSjLvJLZs2+hAWtACoweMWqzqWSvfn127dnt9XhUTUtp3mLtylW2xCCEHh7y2OmzZwSel1W5e5duP835IRzlVynrAACIbrnEr9/yqiy7SPPmoATDJZ4XeD7qhZ8giscFKDibzVPCBN5quWDpO53wQktyHCfwPM/zqCQrRNIcz/POhIEKkWAFokb08XXMWf/CIRAIOFuHuIRhGGqxPIlemlQ21BwpEAiQjxHCYha7Ho8nEAiQQPaBQLG8dl6vt0xMMhRFgcFpjy2u/Nd1XbOzK3IOQ+n3+4vbthabBnRDDwQCMOS4LgUCFlceRVECUkA3DE1TZccMm+4RJeu0b9f+w0nvudGct7m1dXRNFFWi661a3tSrR0965Yd5P50+c5rneWK2996UDwtLalp8fPwHQcIQxj8tnKdrOstx0DC8ove9tyeR0dcN42J6+sT3JpHzCzQMuq+KGoZhPPXE0FpBB4nMK1lffP0l9SPu2uX2dq3b2DwFIcb47fcm8XZOS4auS5JE1Z+H/j5S1Fldb31r67at24YKxHXDaNkixXxl+NBh/frew7EsRMilbr9ERMk6LW5sHk6eVuYwDKNpkyZPPTGUXtn025YTJ0+QnVBObu70/31Mrgck6a0Jr48ZNpqW7Ni9C43W3r5du58XF0VrH//6a/+bOaPQmYYBPtFtutRwgBDeP2Bg4+tvID/Tzp+fOasw0Lqu621va2Pughl79+/rfEdXewsehvGJIjW6OH7i+KHDh8gdSZZXLf+5fZu2bmi7t+89kXXGBa7ebbIZDnkSGYZxMJzwer1+v18QBI7jLNZPLMvG+P2Ras6dYQ4lYwkr47Aq6bru99uEoQwFx3G0s8SkP1pKywARsE7pdwPllPvITbI727RybnLNAUdXHnMlDvWX2IqZEpcGoP95iJIIWAdCWMrdQJmEtw0FPUNSfzl6i4asCo3A5T6alYXDIITmJmgltpHLzLfC6cWIK4I5x3s4tjAHhCPesUV1MsAcAc5SSXlEH3NryZCent6lR7eI8hvaAWdkZpRSdmKGYRj169WjYiuM8bIVK27t0JYcbSCE0z6cUrNGTYYBGAPiPEXx/LNjhz3xpJuJcPzrr63ftFH0ejmOy8rO7t67J3lKVpTePe/atXVHMFYXqFa1Kn2qXr162zZspoQtXLqYEmaGpqnNb2z++5ZtlJL3pny4ZNnS0PVLUZSed/SY+PobtM4Pp0556dXxxA+rerUaC3/8iY7t4mVL3psymSzHuq7N+Wr29Y3cBpZ3CVeswzCMbuhnzp4tg/Z4vgyXLYyxIAjEb4iAYZjTZ06TDQExRaB5Ei1IqFzZZcZGkuSR/A8hPHuucBwkWdY0rU5te1G9wPNmwjDGlDAzVFWtW6euuZK42NhwK6/f7zfXmZeXd/rMaeI4rOvFFLrkFjFf1DTNHOG7rBCBH1aZxDUuc4SOMnVxIqEOyrwJs/Yxos/A1vcqdBvgYO8RGmST1hmaYZPesoQeLys4cYOmaQ4xnksJRVFsRWQExARYURSWY5UQoRkhDAOsa7rleyIRM1mOBQBAA5bJXlLXiVuCTRfcCzzNhJmhKqpFfFfYHGsTuNM6DrquKApggKFbM/dCCBVF4TgWAKCpGsJuzY/IsPMCX2KcUCfWaZmSAhzjUZQGmqalNA8rGRIEoVOHjrIssyyrqqrFp+KmljcJguDxeAzDqFWzpvlW/fr1u3ftRjNLlkmotubNbiyQJG/IOCiq6pDf0IJrGlxDCTND0zSLRVjjGxp379otVE2rqmqzpk3NV1KaN9d13ePxQAiTkpLMU0vtWrXvCDan63p8bMmO8QAAhmHatm5z7TXXcBynaRphgLCF//MzXgX+n6JC/VmBKFHBOhWIEhWsU4EoUcE6FYgSFaxTgShRwToViBIVrFOBKFHBOhWIEv8HzA+QTFmnmcYAAAAASUVORK5CYII=';

export function TicketScreen({ property, booking, goBack, userName = 'Benedict', remoteBookingId }: GuestBaseProps) {
  const [downloading, setDownloading] = useState(false);
  const [remoteTicket, setRemoteTicket] = useState<{ booking: Record<string, unknown>; qrCodeDataUrl: string; qrPayload: string } | null>(null);
  useEffect(() => {
    if (!isBackendMode() || !remoteBookingId) return;
    let current = true;
    bookinnApi.bookings.ticket(remoteBookingId).then((result) => { if (current) setRemoteTicket(result.ticket); }).catch((error) => { if (current) showAppToast({ title: 'Ticket unavailable', message: userFacingError(error, 'Your booking ticket could not be loaded. Please try again.'), kind: 'error' }); });
    return () => { current = false; };
  }, [remoteBookingId]);
  const snapshot = remoteTicket?.booking || {};
  const reference = String(snapshot.reference || snapshot.booking_reference || `DEMO-${Date.now().toString().slice(-8)}`);
  const checkIn = String(snapshot.checkIn || booking.checkIn);
  const checkOut = String(snapshot.checkOut || booking.checkOut);
  const guestCount = Number(snapshot.guests || booking.guests);
  const roomName = String(snapshot.roomTypeName || 'Selected accommodation');
  const qrSource = remoteTicket?.qrCodeDataUrl || TICKET_QR_DATA;
  const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char] || char));
  const downloadTicket = async () => {
    setDownloading(true);
    try {
      const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"/><style>body{font-family:Arial,sans-serif;color:#1c2822;padding:28px}h1{font-size:22px}.brand{color:#34c984;font-weight:bold;letter-spacing:2px}.qr{font-size:13px;border:1px dashed #aaa;padding:24px;text-align:center;margin:28px 0}.row{display:flex;justify-content:space-between;padding:12px 0;border-bottom:1px solid #eee}.muted{color:#6b756f;font-size:12px}</style></head><body><div class="brand">BOOKINN</div><h1>${escapeHtml(property.name)}</h1><div class="muted">${escapeHtml(property.area)}</div><div class="qr"><img alt="BookInn ticket QR code" src="${qrSource}" style="width:190px;height:190px;display:block;margin:0 auto 12px"/>${escapeHtml(reference)}</div><div class="row"><b>Name</b><span>${escapeHtml(userName)}</span></div><div class="row"><b>Room</b><span>${escapeHtml(roomName)}</span></div><div class="row"><b>Date</b><span>${new Date().toLocaleDateString()}</span></div><div class="row"><b>Check in</b><span>${escapeHtml(checkIn)}</span></div><div class="row"><b>Check out</b><span>${escapeHtml(checkOut)}</span></div><div class="row"><b>Guest</b><span>${guestCount} guests</span></div><p class="muted">Keep this ticket for your stay. Booking reference: ${escapeHtml(reference)}</p></body></html>`;
      const file = await Print.printToFileAsync({ html });
      const available = await Sharing.isAvailableAsync();
      if (available) await Sharing.shareAsync(file.uri, { mimeType: 'application/pdf', dialogTitle: 'Download BookInn ticket' });
      else await Print.printAsync({ html });
    } catch {
      await Share.share({ message: `BookInn ticket\n${property.name}\nRoom: ${roomName}\nReference: ${reference}\nCheck in: ${checkIn}\nCheck out: ${checkOut}\nGuests: ${guestCount}` });
    } finally { setDownloading(false); }
  };
  return (
    <ScreenShell>
      <TopBar title="Ticket" onBack={goBack} titleStyle={{fontFamily: 'CeraPro-Medium'}}/>
      <View style={styles.ticketCenter}><AppText size={20} weight="800" style={{fontFamily: 'CeraPro-Medium'}}>{property.name}</AppText><AppText size={11} color={theme.colors.muted} style={{fontFamily: 'CeraPro-Medium'}}>{property.area}</AppText><View style={styles.qrMock}><Image source={{ uri: qrSource }} style={styles.qrImage} resizeMode="contain" /><View style={styles.qrLogo}><Ionicons name="home" color="#FFFFFF" size={15} /></View></View><AppText size={11} color={theme.colors.muted}>Booking reference · {reference}</AppText>{!remoteTicket && isBackendMode() && remoteBookingId ? <AppText size={9} color={theme.colors.muted}>Loading secure ticket QR…</AppText> : null}</View>
      <SurfaceCard style={{ marginTop: 18 }}>
        <View style={styles.costRow}><AppText size={12} weight="700">Name</AppText><AppText size={11} color={theme.colors.muted}>{userName}</AppText></View>
        <View style={styles.costRow}><AppText size={12} weight="700">Room</AppText><AppText size={11} color={theme.colors.muted}>{roomName}</AppText></View>
        <View style={styles.costRow}><AppText size={12} weight="700">Date</AppText><AppText size={11} color={theme.colors.muted}>{new Date().toLocaleDateString()}</AppText></View>
        <View style={styles.costRow}><AppText size={12} weight="700">Check in</AppText><AppText size={11} color={theme.colors.muted}>{checkIn}</AppText></View>
        <View style={styles.costRow}><AppText size={12} weight="700">Check out</AppText><AppText size={11} color={theme.colors.muted}>{checkOut}</AppText></View>
        <View style={styles.costRow}><AppText size={12} weight="700">Guest</AppText><AppText size={11} color={theme.colors.muted}>{guestCount} guests</AppText></View>
      </SurfaceCard>
      <PrimaryButton title={downloading ? 'Preparing ticket...' : 'Download ticket'} disabled={downloading || (isBackendMode() && !!remoteBookingId && !remoteTicket)} onPress={downloadTicket} style={{ marginTop: 18 }} />
    </ScreenShell>
  );
}

export function ReviewScreen({ property, navigate, goBack, canReview = false, onReviewSubmitted }: GuestBaseProps) {
  const [rating, setRating] = useState(5);
  const [review, setReview] = useState('');
  const [sent, setSent] = useState(false);
  const [saving, setSaving] = useState(false);
  const setError = (message: string) => notifyGuestError('Review not submitted', message);
  const submit = async () => {
    setError(''); setSaving(true);
    try { await onReviewSubmitted?.(rating, review.trim()); setSent(true); showAppToast({ title: 'Review submitted', message: 'Thank you for sharing your experience.', kind: 'success' }); }
    catch (e) { setError(userFacingError(e, 'Your review could not be submitted. Please try again.')); }
    finally { setSaving(false); }
  };
  if (!canReview && !sent) {
    return <ScreenShell><TopBar title="Rate this property" onBack={goBack} /><View style={styles.emptyState}><View style={styles.bigIcon}><Ionicons name="lock-closed-outline" size={30} color={theme.colors.primaryDark} /></View><AppText size={16} weight="800" center style={{ marginTop: 14 }}>Review not available yet</AppText><AppText size={11} color={theme.colors.muted} center style={{ marginTop: 7, maxWidth: 270 }}>You can review this property only after you have booked it and your checkout date has passed. We will notify you when it is time.</AppText><PrimaryButton title="Back to property" secondary onPress={() => navigate('property')} style={{ marginTop: 18, minWidth: 170 }} /></View></ScreenShell>;
  }
  return (
    <ScreenShell>
      <TopBar title="Rate this property" onBack={goBack} />
      <Image source={propertyImageSource(property)} style={styles.reviewImage} />
      <AppText size={18} weight="800" center style={{ marginTop: 14 }}>{property.name}</AppText>
      <AppText size={11} color={theme.colors.muted} center>{property.area}</AppText>
      <AppText size={14} weight="700" center style={{ marginTop: 27 }}>Please give your rating and review</AppText>
      <View style={styles.ratingStars}>{[1, 2, 3, 4, 5].map((n) => <Pressable key={n} onPress={() => setRating(n)}><Ionicons name={n <= rating ? 'star' : 'star-outline'} size={34} color={theme.colors.yellow} /></Pressable>)}</View>
      <View style={styles.reviewInput}><TextInput value={review} onChangeText={setReview} placeholder="Short description..." placeholderTextColor={theme.colors.muted} multiline textAlignVertical="top" style={{ fontSize: 13, color: theme.colors.ink, minHeight: 140 }} /></View>
      <View style={{ flexDirection: 'row', gap: 12, marginTop: 22 }}><PrimaryButton title="Later" secondary onPress={() => navigate('notifications')} style={{ flex: 1 }} /><PrimaryButton title={saving ? 'Submitting...' : 'Rate'} disabled={!review.trim() || saving || sent} onPress={submit} style={{ flex: 1 }} /></View>
    </ScreenShell>
  );
}

export function ReviewsScreen({ property, goBack }: Pick<GuestBaseProps, 'property' | 'goBack'>) {
  const [reviews, setReviews] = useState<Array<{ id?: string; guest_name?: string; created_at?: string; body: string; rating: number }>>([]);
  const [loading, setLoading] = useState(true);
  const [ratingFilter, setRatingFilter] = useState<number | null>(null);
  useEffect(() => {
    let current = true;
    if (isBackendMode()) {
      bookinnApi.reviews.property(property.id).then((response: any) => { if (current) setReviews(response.reviews || []); }).catch(() => { if (current) setReviews([]); }).finally(() => { if (current) setLoading(false); });
    } else {
      setReviews([
        { guest_name: 'John D.', created_at: '2026-03-10', body: "I've been consistently impressed with the quality of service provided by the host. The space was clean, comfortable and very welcoming.", rating: 5 },
        { guest_name: 'Ama K.', created_at: '2026-02-12', body: 'A lovely, quiet place with friendly service and easy access to nearby shops. I would happily stay here again.', rating: 5 },
        { guest_name: 'Michael A.', created_at: '2026-01-22', body: 'The room was comfortable and the location was convenient. Communication with the host was helpful.', rating: 4 },
      ]);
      setLoading(false);
    }
    return () => { current = false; };
  }, [property.id]);
  const visible = ratingFilter ? reviews.filter((item) => item.rating === ratingFilter) : reviews;
  return <ScreenShell><TopBar title="Testimonials & Reviews" onBack={goBack} titleStyle={{fontFamily: 'CeraPro-Medium'}}/><View style={styles.reviewFilterRow}><Chip label="All" active={ratingFilter === null} onPress={() => setRatingFilter(null)} />{[5,4,3,2,1].map((rating) => <Chip key={rating} label={`${rating} ★`} active={ratingFilter === rating} onPress={() => setRatingFilter(rating)} />)}</View><View style={styles.costRow}><AppText size={12} color={theme.colors.muted}>{reviews.length} reviews for {property.name}</AppText><AppText size={10} color={theme.colors.muted}>{property.rating.toFixed(1)} ★</AppText></View>{loading ? <AppText size={11} color={theme.colors.muted} style={{ marginTop: 14 }}>Loading reviews…</AppText> : visible.map((item, index) => <SurfaceCard key={item.id || `${item.guest_name}-${index}`} style={{ marginTop: 10, padding: 13 }}><View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><View style={{ flexDirection: 'row', gap: 3 }}>{[1,2,3,4,5].map((star) => <Ionicons key={star} name={star <= item.rating ? 'star' : 'star-outline'} size={12} color={theme.colors.yellow} />)}</View><AppText size={9} color={theme.colors.muted}>{item.created_at ? new Date(item.created_at).toLocaleDateString() : ''}</AppText></View><AppText size={11} color={theme.colors.inkSoft} style={{ marginTop: 9, lineHeight: 17 }}>“{item.body}”</AppText><View style={styles.reviewAuthor}><View style={styles.reviewAvatar}><AppText size={10} weight="800" color="#FFFFFF">{(item.guest_name || 'Guest').slice(0,1)}</AppText></View><AppText size={11} weight="700">{item.guest_name || 'Verified guest'}</AppText></View></SurfaceCard>)}{!loading && !visible.length ? <View style={styles.emptyState}><AppText size={12} color={theme.colors.muted}>No reviews yet for this rating filter.</AppText></View> : null}</ScreenShell>;
}

export function NotificationsScreen({ goBack, reviewRequests = [], onStartReview, remoteNotifications = [], onNotificationPress }: Pick<GuestBaseProps, 'goBack'> & { reviewRequests?: ReviewRequest[]; onStartReview: (request: ReviewRequest) => void; remoteNotifications?: Array<Record<string, unknown>>; onNotificationPress?: (notification: Record<string, unknown>) => void }) {
  const items = [...remoteNotifications].sort((a, b) => new Date(String(b.created_at || 0)).getTime() - new Date(String(a.created_at || 0)).getTime());
  return <ScreenShell><TopBar title="Notifications" onBack={goBack} />
    {reviewRequests.map((request) => <Pressable key={`review-${request.id}`} onPress={() => onStartReview(request)}><SurfaceCard style={{ padding: 13, marginBottom: 10 }}><View style={styles.notificationCardTop}><View style={styles.notificationBellSmall}><Ionicons name="star" size={17} color={theme.colors.primaryDark} /></View><View style={{ flex: 1 }}><AppText size={12} weight="700">How was your stay at {request.property.name}?</AppText><AppText size={10} color={theme.colors.muted}>Your checkout date was {request.checkOut}. Tap to leave a verified review.</AppText></View><View style={styles.unreadMark} /></View><AppText size={10} color={theme.colors.primaryDark} weight="700" style={{ marginTop: 12 }}>Rate this property  ›</AppText></SurfaceCard></Pressable>)}
    {items.map((item) => {
      const content = <SurfaceCard style={{ padding: 13, marginBottom: 9, opacity: item.read_at ? 0.75 : 1 }}><View style={styles.notificationCardTop}><View style={styles.notificationBellSmall}><Ionicons name={item.category === 'new_message' ? 'chatbubble-outline' : item.category === 'payment_received' ? 'wallet-outline' : 'notifications-outline'} size={17} color={theme.colors.primaryDark} /></View><View style={{ flex: 1 }}><AppText size={12} weight="700">{String(item.title || 'BookInn notification')}</AppText><AppText size={10} color={theme.colors.muted}>{String(item.body || '')}</AppText><AppText size={9} color={theme.colors.muted} style={{ marginTop: 5 }}>{item.created_at ? new Date(String(item.created_at)).toLocaleString() : ''}</AppText></View>{!item.read_at ? <View style={styles.unreadMark} /> : null}</View></SurfaceCard>;
      return onNotificationPress ? <Pressable key={String(item.id)} onPress={() => onNotificationPress(item)} accessibilityRole="button">{content}</Pressable> : <View key={String(item.id)}>{content}</View>;
    })}
    {!reviewRequests.length && !items.length ? <View style={styles.emptyState}><View style={styles.bigIcon}><Ionicons name="notifications-outline" size={30} color={theme.colors.primaryDark} /></View><AppText size={15} weight="800" style={{ marginTop: 14 }}>You're all caught up</AppText><AppText size={11} color={theme.colors.muted} center style={{ marginTop: 6, maxWidth: 260 }}>There are no new notifications. A verified review request will appear here only after a booked stay has passed its checkout date.</AppText></View> : null}
  </ScreenShell>;
}

export function BookmarksScreen({ navigate, goBack, onSelectProperty, savedIds, onToggleSave, availableProperties = properties }: Pick<GuestBaseProps, 'navigate' | 'goBack' | 'onSelectProperty' | 'savedIds' | 'onToggleSave' | 'availableProperties'>) {
  const saved = availableProperties.filter((p) => savedIds.includes(p.id));
  return (
    <ScreenShell bottom>
      <TopBar title="Bookmarks" onBack={goBack} titleStyle={{ fontFamily: 'CeraPro-Medium' }} />
      <AppText size={12} color={theme.colors.muted} style={{ marginBottom: 16 }}>{saved.length} saved properties</AppText>
      {saved.length ? saved.map((p) => <PropertyCard key={p.id} property={p} horizontal={false} onPress={() => { onSelectProperty(p); navigate('property'); }} saved onSave={() => onToggleSave(p.id)} />) : (
        <View style={styles.emptyState}><View style={styles.bigIcon}><Ionicons name="bookmark-outline" size={32} color={theme.colors.primaryDark} /></View><AppText size={17} weight="800" style={{ marginTop: 16 }}>No saved stays yet</AppText><AppText size={12} color={theme.colors.muted} center style={{ marginTop: 6, maxWidth: 240 }}>Tap the bookmark icon on any property to keep it here.</AppText><PrimaryButton title="Explore stays" onPress={() => navigate('search')} style={{ marginTop: 20, minWidth: 170 }} /></View>
      )}
      <PageFooterSpace />
    </ScreenShell>
  );
}

export function GuestBookingsScreen({ navigate, goBack, onSelectProperty, remoteBookings = [], remoteMode = false, onViewBookingTicket, onCancelBooking, availableProperties = properties }: Pick<GuestBaseProps, 'navigate' | 'goBack' | 'onSelectProperty' | 'remoteBookings' | 'remoteMode' | 'onViewBookingTicket' | 'onCancelBooking' | 'availableProperties'>) {
  const [tab, setTab] = useState('Upcoming');
  const localRows = [
    { id: 'demo-booking', propertyName: 'Zolindia Vine', area: 'Community 26, Tema', status: 'confirmed', checkIn: '2026-03-12', checkOut: '2026-03-16', amount: '₵2,025' },
  ];
  const rows = remoteMode
    ? remoteBookings.map((row) => ({
        id: String(row.id),
        propertyId: String(row.propertyId || row.property_id || ''),
        propertyName: String(row.propertyName || row.property_name_snapshot || row.property_name || 'BookInn property'),
        area: String(row.propertyAddress || row.property_address_snapshot || row.address || ''),
        status: String(row.status || ''),
        checkIn: String(row.checkIn || row.check_in || ''),
        checkOut: String(row.checkOut || row.check_out || ''),
        amount: `₵${Number(row.total ?? row.total_amount ?? 0).toLocaleString()}`,
      }))
    : localRows;
  const filtered = rows.filter((row) => tab === 'Upcoming' ? ['pending_payment','confirmed','checked_in','pending'].includes(row.status) : tab === 'Completed' ? ['completed','refunded'].includes(row.status) : ['cancelled','expired'].includes(row.status));
  return (
    <ScreenShell bottom>
      <TopBar title="My bookings" onBack={goBack} titleStyle={{ fontFamily: 'CeraPro-Medium' }} right={<Pressable onPress={() => navigate('help')}><Ionicons name="help-circle-outline" size={21} /></Pressable>} />
      <View style={styles.roleRow}>{['Upcoming', 'Completed', 'Cancelled'].map((t) => <Chip key={t} label={t} active={tab === t} onPress={() => setTab(t)} />)}</View>
      {filtered.map((row) => <SurfaceCard key={row.id} style={{ marginTop: 12, padding: 12 }}>
        <View style={styles.bookingCardRow}><View style={{ flex: 1 }}><AppText size={15} weight="700">{row.propertyName}</AppText><AppText size={11} color={theme.colors.muted}>{row.area}</AppText></View><View style={styles.statusPill}><AppText size={10} color={theme.colors.primaryDark} weight="700">{row.status.replaceAll('_',' ')}</AppText></View></View>
        <Divider />
        <View style={styles.costRow}><AppText size={11} color={theme.colors.muted}>Check in</AppText><AppText size={11} weight="600">{row.checkIn ? new Date(row.checkIn).toLocaleDateString() : '—'}</AppText></View>
        <View style={styles.costRow}><AppText size={11} color={theme.colors.muted}>Check out</AppText><AppText size={11} weight="600">{row.checkOut ? new Date(row.checkOut).toLocaleDateString() : '—'}</AppText></View>
        <View style={styles.costRow}><AppText size={11} color={theme.colors.muted}>Booking total</AppText><AppText size={12} weight="800" color={theme.colors.primaryDark}>{row.amount}</AppText></View>
        <View style={{ flexDirection: 'row', gap: 9, marginTop: 14 }}>
          {['confirmed','checked_in','completed'].includes(row.status) ? <PrimaryButton title="View ticket" onPress={() => onViewBookingTicket ? onViewBookingTicket(row.id) : navigate('ticket')} style={{ flex: 1 }} /> : null}
          {tab === 'Upcoming' && row.status === 'pending_payment' && remoteMode && onCancelBooking ? <PrimaryButton title="Release unpaid hold" secondary onPress={() => Alert.alert('Release this reservation?', 'This will cancel the unpaid hold and return the room units to availability.', [{ text: 'Keep hold', style: 'cancel' }, { text: 'Release hold', style: 'destructive', onPress: () => { void Promise.resolve(onCancelBooking(row.id)).then(() => showAppToast({ title: 'Hold released', message: 'The unpaid reservation has been cancelled.', kind: 'success' })).catch((error) => showAppToast({ title: 'Unable to release hold', message: userFacingError(error, 'We could not release this reservation. Please try again.'), kind: 'error' })); } }])} style={{ flex: 1 }} /> : null}
          {tab === 'Upcoming' ? <PrimaryButton title="Property" secondary onPress={() => { const match = availableProperties.find((item) => item.id === (row as any).propertyId || item.name === row.propertyName); if (match) onSelectProperty(match); navigate('property'); }} style={{ flex: 1 }} /> : null}
        </View>
      </SurfaceCard>)}
      {!filtered.length ? <View style={styles.emptyState}><Ionicons name="calendar-outline" size={38} color={theme.colors.muted} /><AppText size={14} weight="700" style={{ marginTop: 12 }}>No {tab.toLowerCase()} bookings</AppText><AppText size={10} color={theme.colors.muted} style={{ marginTop: 5 }}>{remoteMode ? 'Your live BookInn reservations will appear here.' : ''}</AppText></View> : null}
      <PageFooterSpace />
    </ScreenShell>
  );
}

export function ProfileScreen({ navigate, goBack, userName, userEmail = 'guest@bookinn.demo', hasHostAccess = false, onSetRole, onSignOut }: Pick<GuestBaseProps, 'navigate' | 'goBack' | 'userName' | 'userEmail' | 'hasHostAccess' | 'onSetRole' | 'onSignOut'>) {
  const items: { icon: keyof typeof Ionicons.glyphMap; label: string; screen: ScreenName }[] = [
    { icon: 'person-circle-outline', label: 'Personal details', screen: 'personalDetails' },
    { icon: 'chatbubble-ellipses-outline', label: 'Messages', screen: 'messages' },
    { icon: 'time-outline', label: 'Travel history', screen: 'travelHistory' },
    { icon: 'settings-outline', label: 'General settings', screen: 'settings' },
    { icon: 'card-outline', label: 'Payment details', screen: 'paymentDetails' },
    { icon: 'help-circle-outline', label: 'Help and support', screen: 'help' },
  ];
  return (
    <ScreenShell bottom>
      <TopBar title="Profile" onBack={goBack} titleStyle={{ fontFamily: 'CeraPro-Medium' }} right={<Pressable onPress={() => navigate('settings')}><Ionicons name="settings-outline" size={20} /></Pressable>} />
      <View style={styles.profileHero}><View style={styles.profileAvatar}><AppText size={29} color="#FFFFFF" weight="800" style={{fontFamily: 'CeraPro-Medium'}}>{userName.slice(0, 1).toUpperCase()}</AppText></View><AppText size={20} weight="800" style={{ marginTop: 12, fontFamily: 'CeraPro-Medium' }}>{userName}</AppText><AppText size={12} color={theme.colors.muted} style={{fontFamily: 'CeraPro-Medium'}}>{userEmail}</AppText></View>
      <SurfaceCard style={{ padding: 4 }}>{items.map((item) => <Pressable key={item.label} onPress={() => navigate(item.screen)} style={styles.profileMenuItem}><Ionicons name={item.icon} size={21} color={theme.colors.inkSoft} /><AppText size={13} weight="600" style={{ flex: 1 }}>{item.label}</AppText><Ionicons name="chevron-forward" size={17} color={theme.colors.muted} /></Pressable>)}</SurfaceCard>
      {hasHostAccess ? <><SectionHeading title="Property owner tools" /><Pressable style={styles.switchHost} onPress={() => { onSetRole('host'); navigate('hostDashboard'); }}><View style={{ flex: 1 }}><AppText size={14} weight="700">Switch to host dashboard</AppText><AppText size={11} color={theme.colors.muted}>Your host application has been approved</AppText></View><Ionicons name="arrow-forward-circle" size={25} color={theme.colors.primaryDark} /></Pressable></> : <><SectionHeading title="For property owners" /><View style={styles.ownerInfo}><Ionicons name="home-outline" size={21} color={theme.colors.primaryDark} /><View style={{ flex: 1 }}><AppText size={12} weight="700">List your property on BookInn</AppText><AppText size={10} color={theme.colors.muted}>Owner applications and verification are handled on the BookInn website.</AppText></View></View></>}
      <Pressable style={{ alignSelf: 'center', marginTop: 22 }} onPress={() => { if (onSignOut) void onSignOut(); else navigate('signin'); }}><AppText size={12} weight="700" color={theme.colors.danger}>Sign out</AppText></Pressable>
      <PageFooterSpace />
    </ScreenShell>
  );
}

export function AccountMenuScreen({ title, navigate, goBack, userName = 'Benedict', userEmail = 'guest@bookinn.demo', onSaveProfile, remoteMode = false, remoteStays = [] }: { title: string; navigate: (screen: ScreenName) => void; goBack: () => void; userName?: string; userEmail?: string; onSaveProfile?: (name: string, phone: string) => void | Promise<void>; remoteMode?: boolean; remoteStays?: Array<Record<string, unknown>> }) {
  const [toggle, setToggle] = useState(true);
  const [name, setName] = useState(userName);
  const [email, setEmail] = useState(userEmail);
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);
  let body: React.ReactNode;
  if (title === 'Personal details') {
    body = <><InputField label="Full name" value={name} onChangeText={setName} icon="person-outline" /><InputField label="Email address" value={email} onChangeText={setEmail} icon="mail-outline" editable={false} /><InputField label="Phone number" value={phone} onChangeText={setPhone} icon="call-outline" keyboardType="phone-pad" /><PrimaryButton title={saving ? 'Saving...' : 'Save changes'} loading={saving} onPress={() => { setSaving(true); Promise.resolve(onSaveProfile?.(name, phone)).then(() => showAppToast({ title: 'Profile updated', message: 'Your profile details have been saved.', kind: 'success' })).catch((error) => showAppToast({ title: 'Unable to save profile', message: userFacingError(error, 'We could not save your profile. Please try again.'), kind: 'error' })).finally(() => setSaving(false)); }} /></>;
  } else if (title === 'Travel history') {
    body = <>{remoteMode ? (remoteStays.length ? remoteStays.map((stay) => <SurfaceCard key={String(stay.id)} style={{ marginBottom: 10 }}><View style={styles.costRow}><AppText size={12} weight="700">{String(stay.property_name || 'BookInn property')}</AppText><AppText size={10} color={theme.colors.primaryDark}>{String(stay.status || '').replaceAll('_', ' ')}</AppText></View><AppText size={11} color={theme.colors.muted}>{String(stay.check_in || '')} – {String(stay.check_out || '')}</AppText><AppText size={10} color={theme.colors.muted}>{String(stay.room_type || '')} · {stay.total_amount ? `₵${Number(stay.total_amount).toLocaleString()}` : ''}</AppText></SurfaceCard>) : <SurfaceCard><AppText size={11} color={theme.colors.muted}>Your completed and past reservations will appear here after you stay.</AppText></SurfaceCard>) : <SurfaceCard><View style={styles.costRow}><AppText size={12} weight="700">Zolindia Vine</AppText><AppText size={10} color={theme.colors.primaryDark}>Completed</AppText></View><AppText size={11} color={theme.colors.muted}>Tema · March 12–16, 2026</AppText><Divider /><View style={styles.costRow}><AppText size={12} weight="700">Sena Hotel</AppText><AppText size={10} color={theme.colors.primaryDark}>Completed</AppText></View><AppText size={11} color={theme.colors.muted}>Tema · January 08–10, 2026</AppText></SurfaceCard>}</>;
  } else if (title === 'General settings') {
    body = <SurfaceCard>{['Push notifications', 'Booking updates', 'Promotional emails', 'Biometric login'].map((item) => <Pressable key={item} style={styles.paymentOption} onPress={() => setToggle(!toggle)}><AppText size={12} weight="600" style={{ flex: 1 }}>{item}</AppText><View style={[styles.fakeSwitch, toggle && styles.fakeSwitchOn]}><View style={[styles.fakeSwitchKnob, toggle && styles.fakeSwitchKnobOn]} /></View></Pressable>)}</SurfaceCard>;
  } else if (title === 'Payment details') {
    body = <><SurfaceCard>{paymentMethods.map((m) => <View key={m} style={styles.paymentOption}><Ionicons name="card-outline" size={19} color={theme.colors.inkSoft} /><AppText size={12} weight="600" style={{ flex: 1, marginLeft: 10 }}>{m}</AppText><AppText size={10} color={theme.colors.muted}>Add</AppText></View>)}</SurfaceCard><PrimaryButton title="Add payment method" onPress={() => {}} style={{ marginTop: 15 }} /></>;
  } else {
    body = <><SurfaceCard><AppText size={14} weight="700">How can we help?</AppText><AppText size={12} color={theme.colors.muted} style={{ marginTop: 5 }}>Find answers about booking, payments, cancellations and hosting.</AppText></SurfaceCard>{['Booking help', 'Payment support', 'Change or cancel a reservation', 'Contact BookInn support'].map((item) => <Pressable key={item} style={styles.helpItem}><AppText size={13} weight="600" style={{ flex: 1 }}>{item}</AppText><Ionicons name="chevron-forward" size={17} color={theme.colors.muted} /></Pressable>)}</>;
  }
  return <ScreenShell><TopBar title={title} onBack={goBack} titleStyle={{ fontFamily: 'CeraPro-Medium' }} />{body}</ScreenShell>;
}


export function GalleryScreen({ property, goBack }: Pick<GuestBaseProps, 'property' | 'goBack'>) {
  const images: ImageSourcePropType[] = property.photos?.length ? property.photos.map((uri: string) => ({ uri })) : [propertyImages[property.image], propertyImages[1 - property.image], propertyImages[property.image], propertyImages[1 - property.image]];
  return (
    <ScreenShell>
      <TopBar title="Gallery" onBack={goBack} />
      <View style={styles.galleryGrid}>
        {images.map((source: ImageSourcePropType, index: number) => <Image key={index} source={source} style={styles.galleryGridImage} resizeMode="cover" />)}
      </View>
      <AppText size={10} color={theme.colors.muted} center style={{ marginTop: 12 }}>Property photos · {property.name}</AppText>
    </ScreenShell>
  );
}

export function LocationScreen({ property, goBack }: Pick<GuestBaseProps, 'property' | 'goBack'>) {
  const hasCoordinates = Number.isFinite(property.latitude) && Number.isFinite(property.longitude);
  return (
    <ScreenShell scroll={false} contentStyle={{ paddingBottom: 16 }}>
      <TopBar title="Location" onBack={goBack} />
      <View style={[styles.mapPlaceholder, { flex: 1, minHeight: 420, overflow: 'hidden' }]}>
        <OpenStreetMapView
          style={StyleSheet.absoluteFill}
          center={{ latitude: hasCoordinates ? Number(property.latitude) : 5.6037, longitude: hasCoordinates ? Number(property.longitude) : -0.1870 }}
          markers={hasCoordinates ? [{ id: property.id, latitude: Number(property.latitude), longitude: Number(property.longitude), title: property.name, description: property.location }] : []}
          zoom={15}
        />
        {!hasCoordinates ? <View style={styles.mapProviderCaption}><AppText size={10} color="#6F8280">Exact property pin will appear when the host adds a verified map location.</AppText></View> : null}
      </View>
      <SurfaceCard style={{ marginTop: 14 }}>
        <AppText size={14} weight="700">{property.name}</AppText>
        <AppText size={11} color={theme.colors.muted} style={{ marginTop: 3 }}>{property.location}</AppText>
        <AppText size={10} color={theme.colors.muted} style={{ marginTop: 9 }}>{hasCoordinates ? 'Property coordinates supplied by the host. Map data © OpenStreetMap contributors.' : 'The map is live, but this listing does not yet have exact coordinates. Map data © OpenStreetMap contributors.'}</AppText>
      </SurfaceCard>
    </ScreenShell>
  );
}

export const guestBottomTabs = (active: 'home' | 'bookmarks' | 'bookings' | 'profile', navigate: (screen: ScreenName) => void) => <BottomTabs active={active} navigate={navigate} />;

const styles = StyleSheet.create({
  stickyHomeHeader: { paddingHorizontal: 18, paddingTop: 10, backgroundColor: '#FCFDFC', zIndex: 20, borderBottomWidth: 1, borderBottomColor: '#EFF3F0' },
  homeFeed: { paddingHorizontal: 18, paddingTop: 7 },
  homeStatusBanner: { flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 13, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: '#FFF5F3', borderRadius: 12, borderWidth: 1, borderColor: '#F5D9D4' },
  notificationButtonBare: { width: 36, height: 42, alignItems: 'center', justifyContent: 'center', position: 'relative' },
  notificationCount: { position: 'absolute', top: 2, right: 0, minWidth: 17, height: 17, paddingHorizontal: 4, borderRadius: 9, backgroundColor: theme.colors.primary, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#FFFFFF' },
  rememberCheck: { width: 12, height: 12, borderWidth: 1, borderColor: '#B9C3BE', borderRadius: 3 },
  searchMapScreen: { flex: 1, backgroundColor: '#E9F0EE' },
  searchMapHeader: { paddingHorizontal: 16, paddingBottom: 10, backgroundColor: '#FFFFFF', zIndex: 3 },
  searchHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12},
  searchBackButton: { width: 38, height: 48, alignItems: 'center', justifyContent: 'center' },
  searchBarInline: { flex: 1 },
  searchFilterButton: { paddingLeft: 8 },
  mapCanvas: { flex: 1, minHeight: 220, backgroundColor: '#E6ECEB', overflow: 'hidden', position: 'relative' },
  mapGridRoad1: { position: 'absolute', width: '150%', height: 30, backgroundColor: '#FFFFFF', top: '30%', left: '-20%', transform: [{ rotate: '-23deg' }] },
  mapGridRoad2: { position: 'absolute', width: '150%', height: 24, backgroundColor: '#FFFFFF', top: '66%', left: '-18%', transform: [{ rotate: '28deg' }] },
  mapGridRoad3: { position: 'absolute', width: 25, height: '140%', backgroundColor: '#FFFFFF', top: '-20%', left: '64%', transform: [{ rotate: '17deg' }] },
  mapGridRoad4: { position: 'absolute', width: 18, height: '140%', backgroundColor: '#FFFFFF', top: '-20%', left: '26%', transform: [{ rotate: '-38deg' }] },
  mapStreetLabel: { position: 'absolute', backgroundColor: 'rgba(255,255,255,0.55)', paddingHorizontal: 4, paddingVertical: 2, borderRadius: 4 },
  mapPricePin: { position: 'absolute', paddingHorizontal: 10, paddingVertical: 6, backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: '#D7DEDB', elevation: 2 },
  mapProviderCaption: { position: 'absolute', left: 12, bottom: 12, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(255,255,255,0.75)', borderRadius: 12, paddingHorizontal: 8, paddingVertical: 5 },
  resultsSheet: { maxHeight: '62%', minHeight: '48%', backgroundColor: '#FFFFFF', borderTopLeftRadius: 25, borderTopRightRadius: 25, paddingHorizontal: 15, paddingTop: 9, marginTop: -24, elevation: 12, shadowColor: '#000000', shadowOpacity: 0.13, shadowRadius: 16, shadowOffset: { width: 0, height: -5 } },
  sheetHandle: { alignSelf: 'center', width: 38, height: 4, borderRadius: 5, backgroundColor: '#D5DAD8', marginBottom: 12 },
  resultHeaderSheet: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  kindOptions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 5 },
  kindOption: { paddingVertical: 8, paddingHorizontal: 9, borderRadius: 7, backgroundColor: 'transparent' },
  kindOptionActive: { backgroundColor: '#EF7F8A' },
  rangeLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 7 },
  rangeTrack: { height: 4, backgroundColor: '#D8F2E5', borderRadius: 4, marginTop: 14, marginBottom: 11, position: 'relative' },
  rangeActive: { position: 'absolute', top: 0, bottom: 0, backgroundColor: theme.colors.primary, borderRadius: 4 },
  rangeKnob: { position: 'absolute', top: -5, width: 14, height: 14, borderRadius: 8, backgroundColor: '#FFFFFF', borderWidth: 2, borderColor: theme.colors.primary },
  ratingValue: { alignItems: 'center', marginTop: 1 },
  ratingChoices: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 0 },
  amenitiesFilterGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  amenityFilterChip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 18, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: theme.colors.border },
  amenityFilterChipActive: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  calendarArrow: { width: 29, height: 29, alignItems: 'center', justifyContent: 'center' },
  calendarRangeMiddle: { backgroundColor: '#DDF7EA', borderRadius: 0 },
  calendarDayDisabled: { opacity: 0.8 },
  calendarLegend: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 10, justifyContent: 'center' },
  legendDotSmall: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#CBEFE0', marginLeft: 7 },
  bookingEstimateSheet: { minHeight: 79, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 18, paddingVertical: 12, backgroundColor: '#FFFFFF', borderTopLeftRadius: 18, borderTopRightRadius: 18, borderTopWidth: 1, borderColor: theme.colors.border, elevation: 12 },
  successModalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.36)', alignItems: 'center', justifyContent: 'center', padding: 25 },
  successModalCard: { width: '100%', maxWidth: 340, backgroundColor: '#FFFFFF', borderRadius: 22, minHeight: 250, alignItems: 'center', justifyContent: 'center', padding: 22, elevation: 15 },
  successCircleSmall: { width: 83, height: 83, borderRadius: 42, backgroundColor: theme.colors.primary, alignItems: 'center', justifyContent: 'center', shadowColor: theme.colors.primary, shadowOpacity: 0.23, shadowRadius: 10, elevation: 4 },
  reviewFilterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 12 },
  reviewAuthor: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  reviewAvatar: { width: 28, height: 28, borderRadius: 16, backgroundColor: '#B18A6C', alignItems: 'center', justifyContent: 'center' },
  notificationCardTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  notificationBellSmall: { width: 34, height: 34, borderRadius: 17, backgroundColor: theme.colors.primaryPale, alignItems: 'center', justifyContent: 'center' },
  unreadMark: { width: 7, height: 7, borderRadius: 4, backgroundColor: theme.colors.primary },
  ownerInfo: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 13, borderRadius: 14, backgroundColor: theme.colors.primaryPale },
  onboardingWrap: { flexGrow: 1, justifyContent: 'space-between', paddingTop: 26, paddingBottom: 25 },
  logoCenter: { alignItems: 'center', justifyContent: 'center', minHeight: 75 },
  logo: { width: 142, height: 56 },
  onboardingArtWrap: { flex: 1, minHeight: 210, alignItems: 'center', justifyContent: 'center', marginVertical: 18 },
  onboardingArt: { width: '110%', height: '100%', maxHeight: 400 },
  onboardingText: { alignItems: 'center', paddingHorizontal: 15, marginTop: 5 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginTop: 22 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#CDEFE0' },
  dotActive: { width: 18, backgroundColor: theme.colors.primary },
  onboardingActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 25 },
  authContent: { paddingBottom: 34 },
  authHero: { alignItems: 'flex-start', marginTop: 12, marginBottom: 27 },
  authLogo: { width: 120, height: 42, alignSelf: 'flex-start' },
  authHeroSmall: { marginTop: 10, marginBottom: 24, gap: 4 },
  roleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 18 },
  authOptions: { flexDirection: 'row', justifyContent: 'space-between', marginTop: -1, marginBottom: 20 },
  authFoot: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 30 },
  orRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 22, marginTop: 60},
  orLine: { height: 1, flex: 1, backgroundColor: theme.colors.border },
  socialRow: { flexDirection: 'row', justifyContent: 'center', gap: 20 },
  socialButton: { width: 66, height: 48, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: '#FFFFFF', borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  bigIcon: { width: 74, height: 74, borderRadius: 26, backgroundColor: theme.colors.primaryPale, alignItems: 'center', justifyContent: 'center' },
  homeHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  notificationButton: { width: 42, height: 42, borderRadius: 14, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: theme.colors.border },
  notificationDot: { position: 'absolute', top: 8, right: 9, width: 7, height: 7, borderRadius: 4, backgroundColor: theme.colors.primary },
  searchBar: { minHeight: 48, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: theme.colors.border, borderRadius: 14, paddingHorizontal: 15, flexDirection: 'row', alignItems: 'center', gap: 10 },
  homePromo: { backgroundColor: '#253A30', borderRadius: 20, padding: 17, minHeight: 154, flexDirection: 'row', alignItems: 'center', overflow: 'hidden', marginTop: 4 },
  promoLink: { backgroundColor: '#FFFFFF', borderRadius: 30, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 8, marginTop: 13 },
  promoArt: { width: '42%', height: 135, marginRight: -8 },
  categoryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  categoryTile: { flex: 1, minWidth: '21%', alignItems: 'center', gap: 7, backgroundColor: '#FFFFFF', borderRadius: 15, paddingVertical: 14, borderWidth: 1, borderColor: theme.colors.border },
  categoryIcon: { width: 43, height: 43, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  resultHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginVertical: 17 },
  sortButton: { borderWidth: 1, borderColor: theme.colors.border, borderRadius: 10, backgroundColor: '#FFFFFF', paddingHorizontal: 11, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 6 },
  mapPlaceholder: { height: 430, borderRadius: 18, overflow: 'hidden', backgroundColor: '#E9F0EE', position: 'relative', borderWidth: 1, borderColor: theme.colors.border },
  mapRoadA: { position: 'absolute', width: '140%', height: 26, backgroundColor: '#FFFFFF', top: '36%', left: '-20%', transform: [{ rotate: '-24deg' }] },
  mapRoadB: { position: 'absolute', width: '130%', height: 20, backgroundColor: '#FFFFFF', top: '61%', left: '-10%', transform: [{ rotate: '34deg' }] },
  mapRoadC: { position: 'absolute', width: 18, height: '120%', backgroundColor: '#FFFFFF', top: '-10%', left: '68%', transform: [{ rotate: '21deg' }] },
  mapPin: { position: 'absolute', alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 8, padding: 5 },
  filterLabel: { marginBottom: 10, marginTop: 17 },
  selectBox: { height: 48, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: theme.colors.border, borderRadius: 12, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center' },
  wrapChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  detailHero: { height: 265, position: 'relative' },
  detailHeroImage: { width: '100%', height: '100%' },
  detailHeroActions: { position: 'absolute', top: 17, left: 18, right: 18, flexDirection: 'row', justifyContent: 'space-between' },
  heroCircle: { width: 39, height: 39, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.95)', alignItems: 'center', justifyContent: 'center' },
  detailTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  availabilityPill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: theme.colors.primaryPale, paddingVertical: 7, paddingHorizontal: 10, borderRadius: 30 },
  availableDot: { width: 6, height: 6, borderRadius: 4, backgroundColor: theme.colors.primaryDark },
  detailMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 9 },
  hostRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 38, height: 38, borderRadius: 20, backgroundColor: '#B18A6C', alignItems: 'center', justifyContent: 'center' },
  messageButton: { width: 38, height: 38, borderRadius: 12, borderWidth: 1, borderColor: theme.colors.border, alignItems: 'center', justifyContent: 'center' },
  galleryRow: { flexDirection: 'row', gap: 8 },
  galleryImage: { flex: 1, height: 100, borderRadius: 12, overflow: 'hidden' },
  galleryMore: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#253A30' },
  costRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginVertical: 5, gap: 10 },
  galleryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  galleryGridImage: { width: '48%', height: 150, borderRadius: 13 },
  mapDetail: { height: 150, borderRadius: 16, overflow: 'hidden', backgroundColor: '#E8EFED', position: 'relative' },
  detailMapPin: { position: 'absolute', top: '36%', left: '52%' },
  amenityGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  amenityItem: { flexDirection: 'row', alignItems: 'center', gap: 7, width: '46%', minHeight: 28 },
  detailBookBar: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: theme.colors.border, minHeight: 80, paddingHorizontal: 18, paddingVertical: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  calendarHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  calendarGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  calendarTextCell: { width: `${100 / 7}%`, height: 28, textAlign: 'center' },
  calendarButtonCell: { width: `${100 / 7}%`, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 20 },
  calendarDayActive: { backgroundColor: theme.colors.primary, borderRadius: 24 },
  guestCounter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 25, paddingVertical: 12 },
  counterButton: { width: 30, height: 30, borderRadius: 9, backgroundColor: theme.colors.primary, alignItems: 'center', justifyContent: 'center' },
  bookingSummary: { flexDirection: 'row', gap: 12, padding: 10, alignItems: 'center' },
  summaryImage: { width: 96, height: 76, borderRadius: 12 },
  paymentOption: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1, borderBottomColor: '#F0F3F1' },
  paymentIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.background },
  radio: { width: 19, height: 19, borderRadius: 10, borderWidth: 1.5, borderColor: theme.colors.border, alignItems: 'center', justifyContent: 'center' },
  radioSelected: { borderColor: theme.colors.primaryDark },
  radioDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: theme.colors.primaryDark },
  successWrap: { alignItems: 'center', paddingHorizontal: 20 },
  successCircle: { width: 120, height: 120, borderRadius: 60, backgroundColor: theme.colors.primary, alignItems: 'center', justifyContent: 'center', shadowColor: theme.colors.primary, shadowOpacity: 0.24, shadowRadius: 18, elevation: 5 },
  ticketCenter: { alignItems: 'center', paddingTop: 10 },
  qrMock: { width: 210, height: 210, marginTop: 24, marginBottom: 13, borderRadius: 18, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: theme.colors.border, position: 'relative' },
  qrImage: { width: 184, height: 184 },
  qrLogo: { position: 'absolute', top: 88, left: 88, width: 34, height: 34, borderRadius: 10, backgroundColor: theme.colors.primary, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: '#FFFFFF' },
  reviewImage: { width: '100%', height: 185, borderRadius: 18 },
  ratingStars: { flexDirection: 'row', justifyContent: 'center', gap: 10, marginVertical: 22 },
  reviewInput: { minHeight: 160, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: '#FFFFFF', borderRadius: 14, padding: 14 },
  emptyState: { alignItems: 'center', justifyContent: 'center', paddingVertical: 65 },
  bookingCardImage: { width: '100%', height: 160, borderRadius: 13, marginBottom: 12 },
  bookingCardRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  statusPill: { backgroundColor: theme.colors.primaryPale, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 20 },
  profileHero: { alignItems: 'center', paddingVertical: 18, marginBottom: 18 },
  profileAvatar: { width: 110, height: 110, borderRadius: 55, backgroundColor: '#B1846B', alignItems: 'center', justifyContent: 'center', borderWidth: 5, borderColor: '#FFFFFF' },
  memberBadge: { backgroundColor: theme.colors.primaryPale, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 6, marginTop: 10 },
  profileMenuItem: { minHeight: 53, flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: '#F0F3F1' },
  switchHost: { backgroundColor: '#FFFFFF', borderRadius: 15, padding: 15, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: theme.colors.border },
  fakeSwitch: { width: 42, height: 24, backgroundColor: '#D9E0DC', borderRadius: 20, justifyContent: 'center', paddingHorizontal: 3 },
  fakeSwitchOn: { backgroundColor: theme.colors.primary },
  fakeSwitchKnob: { width: 18, height: 18, borderRadius: 9, backgroundColor: '#FFFFFF' },
  fakeSwitchKnobOn: { alignSelf: 'flex-end' },
  helpItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  bookingDateChoice: { flex: 1, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: '#FFFFFF', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 9 },
  bookingDateChoiceActive: { borderColor: theme.colors.primary, backgroundColor: '#F4FCF8' },
  bookingDateValue: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4, marginTop: 4 },
  roomChoiceCard: { borderWidth: 1, borderColor: theme.colors.border, borderRadius: 14, backgroundColor: '#FFFFFF', padding: 11, marginBottom: 10 },
  roomChoiceCardActive: { borderWidth: 1.6, borderColor: theme.colors.primary, backgroundColor: '#F4FCF8' },
  roomChoiceTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  roomChoiceImage: { width: 82, height: 76, borderRadius: 10, backgroundColor: '#EFF4F1' },
  roomSelectCircle: { width: 21, height: 21, borderRadius: 11, borderWidth: 1.5, borderColor: '#C5D0CA', alignItems: 'center', justifyContent: 'center' },
  roomSelectCircleActive: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  roomPriceLine: { flexDirection: 'row', alignItems: 'baseline', gap: 5, marginTop: 8 },
  roomAmenities: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  roomAmenityChip: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#F3F8F5', borderRadius: 10, paddingHorizontal: 7, paddingVertical: 5 },
  roomGalleryThumb: { width: 70, height: 58, borderRadius: 8 },

});
