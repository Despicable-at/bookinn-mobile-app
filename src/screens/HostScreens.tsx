import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Image,
  Modal,
  Pressable,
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
import type { ScreenName, UserRole } from '../types';
import {
  AppText,
  Chip,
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
} from '../components/UI';

export type HostProps = {
  navigate: (screen: ScreenName) => void;
  goBack: () => void;
  currentRole: UserRole;
  userName: string;
  userEmail?: string;
  onSetRole?: (role: UserRole) => void;
};

export function HostDashboardScreen({ navigate, currentRole, userName }: HostProps) {
  const isAdmin = currentRole === 'admin';
  const [period, setPeriod] = useState('Monthly');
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
    { label: 'Messages', icon: 'mail-outline', screen: 'messages' },
    { label: 'My listings', icon: 'home-outline', screen: 'hostListings' },
  ];
  const openDrawerItem = (destination: ScreenName) => { setMenuOpen(false); navigate(destination); };
  return (
    <ScreenShell bottom>
      <View style={styles.dashHeader}>
        <Pressable style={styles.menuBtn} onPress={() => setMenuOpen(true)} accessibilityRole="button" accessibilityLabel="Open navigation menu"><Ionicons name="menu-outline" size={24} color={theme.colors.ink} /></Pressable>
        <View style={{ flex: 1 }}><AppText size={17} weight="800">Dashboard</AppText></View>
        <Pressable style={styles.notificationButton} onPress={() => navigate('messages')} accessibilityLabel="Notifications"><Ionicons name="notifications-outline" size={20} color={theme.colors.ink} /><View style={styles.notificationBadge}><AppText size={8} weight="800" color="#FFFFFF">12</AppText></View></Pressable>
      </View>
      <View style={styles.welcomeLine}><View><AppText size={12} color={theme.colors.muted}>Welcome {isAdmin ? 'Administrator' : userName}!</AppText></View><View style={styles.hostAvatar}><AppText size={13} weight="800" color="#FFFFFF">{isAdmin ? 'A' : userName.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase()}</AppText></View></View>
      <View style={styles.statsGrid}>
        {isAdmin ? <>
          <StatCard label="Units" value="186" icon="home-city-outline" change="Available listings" />
          <StatCard label="Bookings" value="386" icon="calendar-check-outline" change="This month" />
        </> : <>
          <StatCard label="Units" value="10" icon="home-city-outline" change="Total units available" />
          <StatCard label="Booking" value="3" icon="calendar-check-outline" change="This month" />
        </>}
      </View>
      {isAdmin ? <SurfaceCard style={{ marginTop: 15, padding: 13 }}><AppText size={14} weight="700">Administration</AppText><View style={styles.adminActions}>{[['Property approvals', 'adminApprovals', 'checkmark-done-outline'], ['User management', 'adminUsers', 'people-outline'], ['Bookings', 'adminBookings', 'calendar-outline']].map(([label, destination, icon]) => <Pressable key={label} style={styles.adminAction} onPress={() => navigate(destination as ScreenName)}><Ionicons name={icon as keyof typeof Ionicons.glyphMap} size={19} color={theme.colors.primaryDark} /><AppText size={10} weight="600" center>{label}</AppText></Pressable>)}</View></SurfaceCard> : null}
      <SurfaceCard style={{ marginTop: 14 }}>
        <View style={styles.chartHeading}><View><AppText size={15} weight="700">Revenue Overview</AppText><AppText size={10} color={theme.colors.muted}>Your earnings at a glance</AppText></View><Pressable style={styles.monthSelect} onPress={() => setPeriod(period === 'Monthly' ? 'Weekly' : 'Monthly')}><Ionicons name="calendar-outline" size={13} color={theme.colors.muted} /><AppText size={10} weight="600">{period}</AppText><Ionicons name="chevron-down" size={13} /></Pressable></View>
        <View style={styles.revenueRow}><AppText size={24} weight="800" color={theme.colors.primaryDark}>₵120,400</AppText><View style={styles.growthPill}><AppText size={9} weight="700" color={theme.colors.primaryDark}>+20%</AppText></View><AppText size={9} color={theme.colors.muted}>from last month</AppText></View>
        <View style={styles.chartArea}>{[38, 56, 43, 72, 54, 85, 68, 96, 77, 89, 72, 100].map((height, index) => <View key={index} style={styles.barGroup}><View style={[styles.bar, { height: `${height}%` }]} /><View style={[styles.barPale, { height: `${height * 0.62}%` }]} /></View>)}</View>
        <View style={styles.chartLegend}><View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: '#35413B' }]} /><AppText size={9} color={theme.colors.muted}>Expenses</AppText></View><View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: theme.colors.primary }]} /><AppText size={9} color={theme.colors.muted}>Income</AppText></View></View>
      </SurfaceCard>
      <SectionHeading title="Activities" action="View all" onAction={() => navigate('hostInsights')} />
      <View style={styles.activitiesFilter}><AppText size={10} color={theme.colors.muted}>Recent property and booking events</AppText><Chip label="May" active /></View>
      {[
        { title: 'Aoidana Listing', detail: '12:33pm', status: 'New Listing', tint: theme.colors.primaryPale, property: 'Zolindia Vine' },
        { title: 'Payment Received', detail: '11:20am', status: 'Booking', tint: '#FFF2D2', property: 'Zolindia Vine' },
      ].map((item) => <SurfaceCard key={item.title} style={{ marginBottom: 10, padding: 12 }}><View style={styles.activityTitle}><View style={{ flex: 1 }}><AppText size={11} weight="700">{item.title}</AppText><AppText size={9} color={theme.colors.muted}>{item.detail}</AppText></View><View style={[styles.activityBadge, { backgroundColor: item.tint }]}><AppText size={9} weight="700">{item.status}</AppText></View><AppText size={9} color={theme.colors.primaryDark}>Edit</AppText></View><View style={[styles.activityProperty, { backgroundColor: item.tint }]}><AppText size={9} color={theme.colors.muted}>Property</AppText><AppText size={10} weight="700">{item.property}</AppText></View></SurfaceCard>)}
      <PrimaryButton title="New Listing" icon={<Ionicons name="add" size={19} color="#FFFFFF" />} onPress={() => navigate('createListing')} style={{ marginTop: 8 }} />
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

export function HostListingsScreen({ navigate, goBack }: HostProps) {
  const [filter, setFilter] = useState('All');
  const listings = properties.slice(0, 3).map((property, index) => ({ ...property, status: index === 2 ? 'Draft' : 'Published' }))
    .filter((property) => filter === 'All' || property.status === filter);
  return (
    <ScreenShell bottom>
      <TopBar title="My listings" onBack={goBack} right={<Pressable onPress={() => navigate('createListing')}><Ionicons name="add-circle-outline" size={24} color={theme.colors.primaryDark} /></Pressable>} />
      <View style={styles.filterRow}>{['All', 'Published', 'Draft'].map((f) => <Chip key={f} label={f} active={filter === f} onPress={() => setFilter(f)} />)}</View>
      {listings.map((p) => <SurfaceCard key={p.id} style={{ padding: 10, marginBottom: 12 }}>
        <Image source={propertyImages[p.image]} style={styles.listingImage} />
        <View style={styles.listingLine}><View style={{ flex: 1 }}><AppText size={14} weight="700">{p.name}</AppText><AppText size={10} color={theme.colors.muted}>{p.area}</AppText></View><View style={[styles.statusPill, { backgroundColor: p.status === 'Draft' ? '#FFF2D2' : theme.colors.primaryPale }]}><AppText size={10} weight="700" color={p.status === 'Draft' ? '#A97815' : theme.colors.primaryDark}>{p.status}</AppText></View></View>
        <View style={styles.listingMeta}><AppText size={11} color={theme.colors.muted}>₵{p.price} / day</AppText><AppText size={11} color={theme.colors.muted}>· {p.rooms} rooms</AppText><AppText size={11} color={theme.colors.muted}>· {p.rating} ★</AppText></View>
        <Divider />
        <View style={{ flexDirection: 'row', gap: 9 }}><PrimaryButton title="Edit listing" secondary onPress={() => navigate('createListing')} style={{ flex: 1, minHeight: 40 }} /><PrimaryButton title="View bookings" onPress={() => navigate('hostInsights')} style={{ flex: 1, minHeight: 40 }} /></View>
      </SurfaceCard>)}
      <PrimaryButton title="Add a property" onPress={() => navigate('createListing')} style={{ marginTop: 4 }} />
      <PageFooterSpace />
    </ScreenShell>
  );
}

export function CreateListingScreen({ navigate, goBack }: HostProps) {
  const [kind, setKind] = useState('Apartment');
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [price, setPrice] = useState('');
  const [rooms, setRooms] = useState('1');
  const [baths, setBaths] = useState('1');
  const [mapAddress, setMapAddress] = useState('');
  const [area, setArea] = useState('');
  const [description, setDescription] = useState('');
  const [imageUris, setImageUris] = useState<string[]>([]);
  const [amenities, setAmenities] = useState<string[]>(['High speed internet']);
  const [created, setCreated] = useState(false);
  const amenityOptions = ['High speed internet', 'Air conditioning', 'Security', 'Kitchen', 'Power backup'];
  const toggleAmenity = (value: string) => setAmenities((old) => old.includes(value) ? old.filter((v) => v !== value) : [...old, value]);
  const pickImages = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) { Alert.alert('Permission needed', 'Allow BookInn to access photos so you can add property images.'); return; }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: 8, quality: 0.8 });
    if (!result.canceled) setImageUris((old) => [...old, ...result.assets.map((asset) => asset.uri)].slice(0, 8));
  };
  return (
    <ScreenShell>
      <TopBar title="Create new listing" onBack={goBack} />
      <AppText size={12} weight="700" style={{ marginBottom: 10 }}>Property type</AppText>
      <View style={styles.filterRow}>{['Apartment', 'Guest house', 'Hostel', 'Hotel'].map((k) => <Chip key={k} label={k} active={kind === k} onPress={() => setKind(k)} />)}</View>
      <SectionHeading title="Basic information" style={{ marginTop: 13 }} />
      <InputField label="Property name" icon="home-outline" value={name} onChangeText={setName} placeholder="Property name" />
      <InputField label="Property location" icon="location-outline" value={location} onChangeText={setLocation} placeholder="Community, city" />
      <InputField label="Google Maps address" icon="map-outline" value={mapAddress} onChangeText={setMapAddress} placeholder="Paste map address or location link" />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <InputField label="Price per day (₵)" value={price} onChangeText={setPrice} placeholder="0" keyboardType="numeric" containerStyle={{ flex: 1 }} />
        <InputField label="Rooms available" value={rooms} onChangeText={setRooms} placeholder="0" keyboardType="numeric" containerStyle={{ flex: 1 }} />
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <InputField label="Property area (sqft)" value={area} onChangeText={setArea} placeholder="0" keyboardType="numeric" containerStyle={{ flex: 1 }} />
        <InputField label="Bathrooms" value={baths} onChangeText={setBaths} placeholder="0" keyboardType="numeric" containerStyle={{ flex: 1 }} />
      </View>
      <SectionHeading title="Property images" />
      <Pressable style={styles.uploadBox} onPress={pickImages}><Ionicons name="cloud-upload-outline" size={29} color={theme.colors.primaryDark} /><AppText size={12} weight="700" style={{ marginTop: 7 }}>Tap to add property images</AppText><AppText size={10} color={theme.colors.muted}>Choose up to 8 photos from your device</AppText></Pressable>
      {imageUris.length ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginTop: 10 }}>{imageUris.map((uri, index) => <View key={`${uri}${index}`}><Image source={{ uri }} style={{ width: 86, height: 78, borderRadius: 10 }} /><Pressable onPress={() => setImageUris((old) => old.filter((_, i) => i !== index))} style={styles.removeImage}><Ionicons name="close" size={12} color="#FFFFFF" /></Pressable></View>)}</ScrollView> : null}
      <SectionHeading title="Description" />
      <View style={styles.descriptionBox}><TextInput value={description} onChangeText={setDescription} placeholder="Describe your property..." placeholderTextColor={theme.colors.muted} multiline textAlignVertical="top" style={{ minHeight: 115, fontSize: 13, color: theme.colors.ink }} /></View>
      <SectionHeading title="Amenities available" />
      <View style={styles.filterRow}>{amenityOptions.map((a) => <Chip key={a} label={a} active={amenities.includes(a)} onPress={() => toggleAmenity(a)} />)}</View>
      {created ? <AppText size={12} color={theme.colors.primaryDark} style={{ marginVertical: 10 }}>Demo listing saved locally. Connect the listing API to publish it.</AppText> : null}
      <PrimaryButton title="Create new listing" onPress={() => setCreated(true)} style={{ marginTop: 22 }} />
    </ScreenShell>
  );
}

export function MessagesScreen({ navigate, goBack, currentRole }: HostProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState<string[]>([]);
  const hasBottomTabs = currentRole === 'host' || currentRole === 'admin';
  const contacts = [
    { id: 'louise-booking', name: 'Louise Vuitton', msg: 'How much do you charge per night?', time: '12:21pm', initial: 'L', tint: '#FFD56C' },
    { id: 'louise-availability', name: 'Louise Vuitton', msg: 'Is the apartment available this weekend?', time: '12:21pm', initial: 'L', tint: '#E6C96A' },
    { id: 'ama-mensah', name: 'Ama Mensah', msg: 'Thank you for confirming my booking.', time: '11:48am', initial: 'A', tint: '#D3C3E8' },
    { id: 'david-k', name: 'David K.', msg: 'Is parking available at the property?', time: 'Yesterday', initial: 'D', tint: '#BFE2EA' },
    { id: 'john-doe', name: 'John Doe', msg: 'I would like to change my check-in date.', time: 'Yesterday', initial: 'J', tint: '#D9B9A1' },
    { id: 'martha-o', name: 'Martha O.', msg: 'Thank you. I will send the details shortly.', time: 'Yesterday', initial: 'M', tint: '#E6B5CD' },
  ];
  if (selected) {
    const user = contacts.find((c) => c.id === selected) ?? contacts[0];
    return (
      <ScreenShell scroll={false} contentStyle={{ paddingBottom: hasBottomTabs ? 78 : 8 }}>
        <TopBar title={user.name} onBack={() => setSelected(null)} right={<Ionicons name="ellipsis-vertical" size={19} color={theme.colors.ink} />} />
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingVertical: 12, gap: 12 }}><View style={styles.chatBubble}><AppText size={12} color={theme.colors.inkSoft}>{user.msg}</AppText><AppText size={9} color={theme.colors.muted} style={{ marginTop: 5 }}>{user.time}</AppText></View><View style={[styles.chatBubble, styles.chatBubbleMine]}><AppText size={12} color={theme.colors.ink}>Hello {user.name.split(' ')[0]}, thanks for reaching out. How can I assist?</AppText><AppText size={9} color={theme.colors.muted} style={{ marginTop: 5 }}>12:25pm · Sent</AppText></View>{sent.map((s, i) => <View key={i} style={[styles.chatBubble, styles.chatBubbleMine]}><AppText size={12}>{s}</AppText></View>)}</ScrollView>
        <View style={styles.chatComposer}><TextInput value={message} onChangeText={setMessage} placeholder="Write a message..." style={{ flex: 1, fontSize: 13, color: theme.colors.ink }} /><Pressable onPress={() => { if (message.trim()) { setSent((old) => [...old, message.trim()]); setMessage(''); } }} style={styles.sendIcon}><Ionicons name="send" size={17} color="#FFFFFF" /></Pressable></View>
      </ScreenShell>
    );
  }
  return (
    <ScreenShell bottom={hasBottomTabs}>
      <TopBar title="Messages" onBack={goBack} right={<Ionicons name="search-outline" size={21} />} />
      <View style={styles.messageCardList}>
        {contacts.map((c, index) => <Pressable key={c.id} style={styles.messageCard} onPress={() => setSelected(c.id)}>
          <View style={[styles.contactAvatar, { backgroundColor: c.tint }]}><AppText size={15} weight="800">{c.initial}</AppText><View style={styles.onlineDot} /></View>
          <View style={{ flex: 1, minWidth: 0 }}><AppText size={12} weight="700">{c.name}</AppText><AppText size={10} color={theme.colors.muted} numberOfLines={1}>{c.msg}</AppText></View>
          <AppText size={8} color={theme.colors.muted}>{c.time}</AppText>
        </Pressable>)}
      </View>
    </ScreenShell>
  );
}

export function AdminUsersScreen({ goBack }: HostProps) {
  const [users, setUsers] = useState([
    { name: 'Benedict A.', email: 'benedict@example.com', role: 'Guest', active: true },
    { name: 'Vindex Xell', email: 'vindex@example.com', role: 'Host', active: true },
    { name: 'Ama Mensah', email: 'ama@example.com', role: 'Guest', active: true },
    { name: 'BookInn Support', email: 'support@bookinn.demo', role: 'Admin', active: true },
  ]);
  return (
    <ScreenShell bottom>
      <TopBar title="Users & roles" onBack={goBack} />
      <View style={styles.adminHeaderLine}><View><AppText size={19} weight="800">User management</AppText><AppText size={11} color={theme.colors.muted}>Demo directory · {users.length} accounts</AppText></View><View style={styles.statusPill}><AppText size={10} color={theme.colors.primaryDark} weight="700">Admin</AppText></View></View>
      {users.map((user, index) => <SurfaceCard key={user.email} style={{ marginBottom: 10, padding: 12 }}>
        <View style={styles.adminUserRow}><View style={styles.userCircle}><AppText size={13} weight="800">{user.name.slice(0, 1)}</AppText></View><View style={{ flex: 1 }}><AppText size={13} weight="700">{user.name}</AppText><AppText size={10} color={theme.colors.muted}>{user.email}</AppText></View><View style={[styles.roleBadge, { backgroundColor: user.role === 'Admin' ? '#FFF2D2' : user.role === 'Host' ? '#EEF2FF' : theme.colors.primaryPale }]}><AppText size={9} weight="700">{user.role}</AppText></View></View>
        <Divider />
        <View style={styles.adminUserFoot}><AppText size={10} color={theme.colors.muted}>Account access</AppText><Pressable onPress={() => setUsers((old) => old.map((u, i) => i === index ? { ...u, active: !u.active } : u))} style={[styles.fakeSwitch, user.active && styles.fakeSwitchOn]}><View style={[styles.fakeSwitchKnob, user.active && styles.fakeSwitchKnobOn]} /></Pressable><AppText size={10} weight="700" color={user.active ? theme.colors.primaryDark : theme.colors.danger}>{user.active ? 'Active' : 'Suspended'}</AppText></View>
      </SurfaceCard>)}
      <AppText size={10} color={theme.colors.muted}>Production role changes and account suspension must be verified and enforced by the backend.</AppText>
      <PageFooterSpace />
    </ScreenShell>
  );
}

export function AdminApprovalsScreen({ navigate, goBack }: HostProps) {
  const [statuses, setStatuses] = useState<Record<string, 'Pending' | 'Approved' | 'Rejected'>>({ 'BK-001': 'Pending', 'BK-003': 'Pending' });
  return (
    <ScreenShell bottom>
      <TopBar title="Property approvals" onBack={goBack} />
      <AppText size={19} weight="800">Review new listings</AppText>
      <AppText size={11} color={theme.colors.muted} style={{ marginTop: 3, marginBottom: 16 }}>Check property details before publishing.</AppText>
      {properties.slice(0, 3).map((p, index) => {
        const status = statuses[p.id] ?? (index === 2 ? 'Approved' : 'Pending');
        return <SurfaceCard key={p.id} style={{ padding: 10, marginBottom: 12 }}>
          <Image source={propertyImages[p.image]} style={styles.listingImage} />
          <View style={styles.listingLine}><View style={{ flex: 1 }}><AppText size={14} weight="700">{p.name}</AppText><AppText size={10} color={theme.colors.muted}>{p.location}</AppText></View><View style={[styles.statusPill, { backgroundColor: status === 'Approved' ? theme.colors.primaryPale : status === 'Rejected' ? '#FDEBEC' : '#FFF2D2' }]}><AppText size={9} weight="700" color={status === 'Rejected' ? theme.colors.danger : status === 'Approved' ? theme.colors.primaryDark : '#A97815'}>{status}</AppText></View></View>
          <AppText size={11} color={theme.colors.muted} style={{ marginTop: 5 }}>₵{p.price} / day · {p.rooms} rooms · {p.kind}</AppText>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
            <PrimaryButton title="Reject" outline onPress={() => setStatuses((old) => ({ ...old, [p.id]: 'Rejected' }))} style={{ flex: 1, minHeight: 40 }} />
            <PrimaryButton title="Approve" onPress={() => setStatuses((old) => ({ ...old, [p.id]: 'Approved' }))} style={{ flex: 1, minHeight: 40 }} />
          </View>
        </SurfaceCard>;
      })}
      <AppText size={10} color={theme.colors.muted}>Approval actions are local demo state only; production review needs server-side audit records.</AppText>
      <PageFooterSpace />
    </ScreenShell>
  );
}

export function AdminBookingsScreen({ goBack }: HostProps) {
  const rows = [
    { code: 'BK-2026-000042', property: 'Zolindia Vine', guest: 'Benedict A.', status: 'Confirmed', amount: '₵2,025' },
    { code: 'BK-2026-000041', property: 'Sena Hotel', guest: 'Louise Vuitton', status: 'Pending', amount: '₵1,525' },
    { code: 'BK-2026-000040', property: 'Palm Court Suites', guest: 'John Doe', status: 'Completed', amount: '₵2,065' },
  ];
  return (
    <ScreenShell bottom>
      <TopBar title="All bookings" onBack={goBack} />
      <AppText size={19} weight="800">Booking oversight</AppText>
      <AppText size={11} color={theme.colors.muted} style={{ marginTop: 3, marginBottom: 16 }}>Recent platform reservations</AppText>
      {rows.map((item) => <SurfaceCard key={item.code} style={{ marginBottom: 10, padding: 13 }}>
        <View style={styles.listingLine}><AppText size={11} color={theme.colors.muted}>{item.code}</AppText><View style={styles.statusPill}><AppText size={9} color={theme.colors.primaryDark} weight="700">{item.status}</AppText></View></View>
        <AppText size={14} weight="700" style={{ marginTop: 8 }}>{item.property}</AppText>
        <AppText size={11} color={theme.colors.muted}>Guest: {item.guest}</AppText>
        <Divider />
        <View style={styles.costRow}><AppText size={11} color={theme.colors.muted}>Booking value</AppText><AppText size={14} weight="800" color={theme.colors.primaryDark}>{item.amount}</AppText></View>
      </SurfaceCard>)}
      <PageFooterSpace />
    </ScreenShell>
  );
}

export function HostInsightsScreen({ goBack }: HostProps) {
  const [listingId, setListingId] = useState(properties[0].id);
  const [period, setPeriod] = useState('Monthly');
  const selectedListing = properties.find((p) => p.id === listingId) ?? properties[0];
  const bookingRows = [
    { id: 'BK-2026-000042', propertyId: 'BK-001', guest: 'Benedict A.', booked: 'Mar 10, 2026', checkIn: 'Mar 12, 2026', checkOut: 'Mar 16, 2026', status: 'Completed', amount: 2025 },
    { id: 'BK-2026-000039', propertyId: 'BK-001', guest: 'Louise Vuitton', booked: 'Mar 03, 2026', checkIn: 'Mar 20, 2026', checkOut: 'Mar 23, 2026', status: 'Confirmed', amount: 1525 },
    { id: 'BK-2026-000031', propertyId: 'BK-001', guest: 'Ama Mensah', booked: 'Feb 15, 2026', checkIn: 'Feb 18, 2026', checkOut: 'Feb 20, 2026', status: 'Completed', amount: 1025 },
    { id: 'BK-2026-000028', propertyId: 'BK-002', guest: 'John Doe', booked: 'Feb 05, 2026', checkIn: 'Feb 08, 2026', checkOut: 'Feb 10, 2026', status: 'Completed', amount: 1025 },
    { id: 'BK-2026-000025', propertyId: 'BK-003', guest: 'Martha O.', booked: 'Jan 25, 2026', checkIn: 'Feb 02, 2026', checkOut: 'Feb 05, 2026', status: 'Cancelled', amount: 2065 },
  ].filter((row) => row.propertyId === listingId);
  const revenue = bookingRows.filter((row) => row.status !== 'Cancelled').reduce((total, row) => total + row.amount, 0);
  const confirmed = bookingRows.filter((row) => row.status === 'Confirmed').length;
  const completed = bookingRows.filter((row) => row.status === 'Completed').length;
  const cancelled = bookingRows.filter((row) => row.status === 'Cancelled').length;
  const bars = period === 'Monthly' ? [34, 58, 42, 76, 92, 68] : [42, 35, 64, 80, 72, 96];
  return (
    <ScreenShell bottom>
      <TopBar title="Insights" onBack={goBack} />
      <AppText size={19} weight="800">Insights & Analytics</AppText>
      <AppText size={10} color={theme.colors.muted} style={{ marginTop: 3, marginBottom: 13 }}>Performance by property, revenue and reservation history.</AppText>
      <AppText size={11} weight="700" style={{ marginBottom: 8 }}>Select listing</AppText>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7, paddingBottom: 13 }}>{properties.map((p) => <Chip key={p.id} label={p.name} active={listingId === p.id} onPress={() => setListingId(p.id)} />)}</ScrollView>
      <SurfaceCard style={{ padding: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Image source={propertyImages[selectedListing.image]} style={styles.insightListingImage} /><View style={{ flex: 1 }}><AppText size={14} weight="700">{selectedListing.name}</AppText><AppText size={10} color={theme.colors.muted}>{selectedListing.area}</AppText><AppText size={10} color={theme.colors.primaryDark} weight="700">₵{selectedListing.price.toLocaleString()} / day</AppText></View><View style={styles.statusPill}><AppText size={9} weight="700" color={theme.colors.primaryDark}>Published</AppText></View></View>
      </SurfaceCard>
      <View style={[styles.statsGrid, { marginTop: 12 }]}>
        <StatCard label="Revenue" value={`₵${revenue.toLocaleString()}`} icon="cash-multiple" change={`${period} to date`} />
        <StatCard label="Bookings" value={String(bookingRows.length)} icon="calendar-check-outline" change="All statuses" />
        <StatCard label="Completed stays" value={String(completed)} icon="check-circle-outline" change="Checked out" />
        <StatCard label="Occupancy" value={`${bookingRows.length ? Math.round((completed + confirmed) / bookingRows.length * 100) : 0}%`} icon="chart-donut" change="Based on sample bookings" />
      </View>
      <SurfaceCard style={{ marginTop: 14 }}>
        <View style={styles.chartHeading}><View><AppText size={14} weight="700">Revenue Overview</AppText><AppText size={9} color={theme.colors.muted}>{selectedListing.name}</AppText></View><Pressable style={styles.monthSelect} onPress={() => setPeriod(period === 'Monthly' ? 'Weekly' : 'Monthly')}><Ionicons name="calendar-outline" size={12} color={theme.colors.muted} /><AppText size={9} weight="600">{period}</AppText><Ionicons name="chevron-down" size={12} /></Pressable></View>
        <AppText size={22} weight="800" color={theme.colors.primaryDark} style={{ marginTop: 11 }}>₵{revenue.toLocaleString()}</AppText>
        <View style={styles.chartArea}>{bars.map((height, index) => <View key={`${listingId}-${index}`} style={styles.barGroup}><View style={[styles.bar, { height: `${height}%`, width: '78%' }]} /></View>)}</View>
        <View style={styles.chartLegend}><AppText size={9} color={theme.colors.muted}>{period === 'Monthly' ? 'Jan · Feb · Mar · Apr · May · Jun' : 'Week 1 · 2 · 3 · 4 · 5 · 6'}</AppText></View>
      </SurfaceCard>
      <SectionHeading title="Booking status" />
      <SurfaceCard><View style={styles.costRow}><AppText size={11} color={theme.colors.muted}>Confirmed</AppText><AppText size={12} weight="700">{confirmed}</AppText></View><View style={styles.costRow}><AppText size={11} color={theme.colors.muted}>Completed</AppText><AppText size={12} weight="700">{completed}</AppText></View><View style={styles.costRow}><AppText size={11} color={theme.colors.muted}>Cancelled</AppText><AppText size={12} weight="700">{cancelled}</AppText></View></SurfaceCard>
      <SectionHeading title="Booking history" action="View all" />
      {bookingRows.length ? bookingRows.map((row) => <SurfaceCard key={row.id} style={{ padding: 12, marginBottom: 9 }}>
        <View style={styles.bookingAnalyticsTitle}><AppText size={9} color={theme.colors.muted}>{row.id}</AppText><View style={[styles.statusPill, { backgroundColor: row.status === 'Cancelled' ? '#FDEBEC' : row.status === 'Completed' ? theme.colors.primaryPale : '#FFF2D2' }]}><AppText size={9} weight="700" color={row.status === 'Cancelled' ? theme.colors.danger : theme.colors.primaryDark}>{row.status}</AppText></View></View>
        <AppText size={12} weight="700" style={{ marginTop: 7 }}>{row.guest}</AppText>
        <View style={styles.bookingDetailGrid}><View style={{ flex: 1 }}><AppText size={9} color={theme.colors.muted}>Booked on</AppText><AppText size={10} weight="600">{row.booked}</AppText></View><View style={{ flex: 1 }}><AppText size={9} color={theme.colors.muted}>Check-in</AppText><AppText size={10} weight="600">{row.checkIn}</AppText></View><View style={{ flex: 1 }}><AppText size={9} color={theme.colors.muted}>Check-out</AppText><AppText size={10} weight="600">{row.checkOut}</AppText></View></View>
        <Divider /><View style={styles.costRow}><AppText size={10} color={theme.colors.muted}>Booking amount</AppText><AppText size={13} weight="800" color={theme.colors.primaryDark}>₵{row.amount.toLocaleString()}</AppText></View>
      </SurfaceCard>) : <SurfaceCard style={{ padding: 16 }}><AppText size={11} color={theme.colors.muted}>No bookings are recorded for this listing in the demo data yet.</AppText></SurfaceCard>}
      <AppText size={9} color={theme.colors.muted} style={{ marginTop: 6 }}>Sample analytics for interface testing. Live figures will be loaded from the host booking API.</AppText>
      <PageFooterSpace />
    </ScreenShell>
  );
}

export function HostProfileScreen({ goBack, userName, userEmail = 'host@bookinn.demo', navigate, currentRole, onSetRole }: HostProps) {
  const [name, setName] = useState(userName);
  const [phone, setPhone] = useState('+233 24 000 0000');
  const [emailCodeStep, setEmailCodeStep] = useState<'idle' | 'code' | 'password'>('idle');
  const [emailCode, setEmailCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [momoNetwork, setMomoNetwork] = useState('MTN MoMo');
  const [momoName, setMomoName] = useState(name);
  const [momoNumber, setMomoNumber] = useState('');
  const [savedMomo, setSavedMomo] = useState<{ network: string; name: string; number: string } | null>(null);
  const [savedProfile, setSavedProfile] = useState(false);
  const requestCode = () => { setEmailCodeStep('code'); setEmailCode(''); setPasswordError(''); Alert.alert('Verification email requested', `In this local demo, use code 246810. In production, BookInn will email a one-time code to ${userEmail}.`); };
  const verifyCode = () => { if (emailCode.trim() === '246810') { setEmailCodeStep('password'); setPasswordError(''); } else setPasswordError('The verification code is incorrect.'); };
  const savePassword = () => { if (newPassword.length < 8) return setPasswordError('Use at least 8 characters for your new password.'); if (newPassword !== confirmPassword) return setPasswordError('The passwords do not match.'); setEmailCodeStep('idle'); setNewPassword(''); setConfirmPassword(''); setEmailCode(''); setPasswordError(''); Alert.alert('Password updated', 'The demo password-change flow is complete. Connect the auth API to change the live password.'); };
  const saveMomo = () => { if (!momoName.trim() || momoNumber.replace(/\D/g, '').length < 9) { Alert.alert('Check account details', 'Enter the Mobile Money account name and a valid phone number.'); return; } setSavedMomo({ network: momoNetwork, name: momoName.trim(), number: momoNumber.trim() }); Alert.alert('Payout preference saved', 'Your Mobile Money payout details have been saved locally for this demo.'); };
  return (
    <ScreenShell bottom>
      <TopBar title="Profile" onBack={goBack} />
      <View style={styles.hostProfileHero}><View style={styles.hostProfileAvatar}><AppText size={24} weight="800" color="#FFFFFF">{name.split(' ').map((part) => part[0]).join('').slice(0,2).toUpperCase()}</AppText></View><View style={{ flex: 1 }}><AppText size={17} weight="800">{name}</AppText><AppText size={10} color={theme.colors.muted}>{userEmail}</AppText><View style={styles.hostRoleBadge}><AppText size={9} weight="700" color={theme.colors.primaryDark}>{currentRole === 'admin' ? 'Administrator' : 'Verified property owner'}</AppText></View></View></View>
      <SectionHeading title="Profile controls" />
      <SurfaceCard style={{ padding: 12 }}>
        <InputField label="Full name" icon="person-outline" value={name} onChangeText={(value) => { setName(value); setMomoName(value); }} placeholder="Full name" />
        <InputField label="Email address" icon="mail-outline" value={userEmail} editable={false} />
        <InputField label="Phone number" icon="call-outline" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
        <PrimaryButton title={savedProfile ? 'Changes saved' : 'Save profile'} onPress={() => setSavedProfile(true)} style={{ marginTop: 4 }} />
      </SurfaceCard>
      <SectionHeading title="Change password" />
      <SurfaceCard style={{ padding: 12 }}>
        {emailCodeStep === 'idle' ? <><AppText size={11} color={theme.colors.muted}>We will send a one-time verification code to your registered email address before allowing a password change.</AppText><PrimaryButton title="Send email verification code" secondary onPress={requestCode} style={{ marginTop: 12 }} /></> : null}
        {emailCodeStep === 'code' ? <><AppText size={11} color={theme.colors.muted}>Enter the 6-digit code sent to {userEmail}.</AppText><InputField label="Email verification code" icon="key-outline" value={emailCode} onChangeText={setEmailCode} placeholder="6-digit code" keyboardType="number-pad" maxLength={6} /><PrimaryButton title="Verify code" onPress={verifyCode} /></> : null}
        {emailCodeStep === 'password' ? <><AppText size={11} color={theme.colors.muted}>Code verified. Choose your new password.</AppText><InputField label="New password" icon="lock-closed-outline" value={newPassword} onChangeText={setNewPassword} secureTextEntry placeholder="At least 8 characters" /><InputField label="Confirm new password" icon="lock-closed-outline" value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry placeholder="Confirm new password" /><PrimaryButton title="Update password" onPress={savePassword} /></> : null}
        {passwordError ? <AppText size={10} color={theme.colors.danger} style={{ marginTop: 8 }}>{passwordError}</AppText> : null}
        <AppText size={9} color={theme.colors.muted} style={{ marginTop: 9 }}>Demo verification code: 246810. Live email delivery requires the authentication service.</AppText>
      </SurfaceCard>
      <SectionHeading title="Payout preferences" />
      <SurfaceCard style={{ padding: 12 }}>
        <AppText size={11} color={theme.colors.muted}>Add a Mobile Money account to receive booking payouts.</AppText>
        <AppText size={11} weight="700" style={{ marginTop: 13, marginBottom: 8 }}>Mobile Money network</AppText>
        <View style={styles.momoNetworks}>{['MTN MoMo', 'Telecel Cash', 'AT Money'].map((network) => <Chip key={network} label={network} active={momoNetwork === network} onPress={() => setMomoNetwork(network)} />)}</View>
        <InputField label="Account name" icon="person-outline" value={momoName} onChangeText={setMomoName} placeholder="Name registered to the wallet" autoCapitalize="words" />
        <InputField label="Mobile Money number" icon="phone-portrait-outline" value={momoNumber} onChangeText={setMomoNumber} placeholder="024 XXX XXXX" keyboardType="phone-pad" />
        <PrimaryButton title="Save MoMo account" onPress={saveMomo} style={{ marginTop: 4 }} />
        {savedMomo ? <View style={styles.savedPayout}><Ionicons name="checkmark-circle" size={18} color={theme.colors.primaryDark} /><View style={{ flex: 1 }}><AppText size={11} weight="700">Primary payout account</AppText><AppText size={10} color={theme.colors.muted}>{savedMomo.network} · {savedMomo.name} · {savedMomo.number}</AppText></View><Ionicons name="checkmark-done" size={17} color={theme.colors.primaryDark} /></View> : null}
      </SurfaceCard>
      <SectionHeading title="Preferences" />
      <SurfaceCard style={{ paddingHorizontal: 12 }}>{['Booking notifications', 'New message alerts', 'Payout updates'].map((label) => <View key={label} style={styles.profilePreference}><AppText size={11} weight="600" style={{ flex: 1 }}>{label}</AppText><Ionicons name="toggle" size={27} color={theme.colors.primary} /></View>)}</SurfaceCard>
      <PrimaryButton title="Switch to guest experience" secondary onPress={() => { onSetRole?.('guest'); navigate('home'); }} style={{ marginTop: 14 }} />
      <PageFooterSpace />
    </ScreenShell>
  );
}

export function HostSettingsScreen(props: HostProps) {
  return <HostProfileScreen {...props} />;
}

const styles = StyleSheet.create({
  notificationBadge: { position: 'absolute', right: 4, top: 4, minWidth: 16, height: 16, paddingHorizontal: 3, borderRadius: 9, backgroundColor: theme.colors.primary, alignItems: 'center', justifyContent: 'center' },
  drawerModalRoot: { flex: 1, flexDirection: 'row' },
  drawerScrim: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.30)' },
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
  contactAvatar: { width: 43, height: 43, borderRadius: 22, alignItems: 'center', justifyContent: 'center', position: 'relative' },
  onlineDot: { position: 'absolute', bottom: 1, right: 0, width: 10, height: 10, borderRadius: 5, backgroundColor: theme.colors.primary, borderWidth: 2, borderColor: '#FFFFFF' },
  chatBubble: { maxWidth: '82%', alignSelf: 'flex-start', padding: 12, borderRadius: 15, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: theme.colors.border },
  chatBubbleMine: { alignSelf: 'flex-end', backgroundColor: theme.colors.primaryPale, borderColor: '#D6F3E3' },
  chatComposer: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: theme.colors.border, borderRadius: 30, paddingLeft: 16, paddingRight: 5, minHeight: 48, marginTop: 8 },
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
});
