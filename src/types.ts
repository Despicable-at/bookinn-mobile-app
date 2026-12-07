export type UserRole = 'guest' | 'host' | 'admin';

export type ScreenName =
  | 'onboarding' | 'signin' | 'signup' | 'forgot' | 'hostActivate'
  | 'home' | 'search' | 'filters' | 'property' | 'gallery' | 'location' | 'reviews' | 'notifications'
  | 'booking' | 'payment' | 'success' | 'ticket' | 'review'
  | 'bookmarks' | 'guestBookings' | 'profile' | 'personalDetails'
  | 'travelHistory' | 'settings' | 'paymentDetails' | 'help'
  | 'hostDashboard' | 'hostListings' | 'createListing' | 'messages'
  | 'hostInsights' | 'hostSettings' | 'hostProfile' | 'adminUsers' | 'adminApprovals' | 'adminBookings';

export type RoomPricePeriod = 'night' | 'year';

export type RoomType = {
  id: string;
  name: string;
  description: string;
  capacity?: number;
  price: number;
  pricePeriod: RoomPricePeriod;
  availableUnits: number;
  amenities: string[];
  photos: string[];
};

export type HostApplicationStatus = 'Pending' | 'Approved' | 'Rejected';
export type HostApplication = {
  id: string;
  applicantName: string;
  email: string;
  phone: string;
  businessName: string;
  propertyTypes: string[];
  submittedAt: string;
  status: HostApplicationStatus;
};

export type Property = {
  id: string;
  name: string;
  area: string;
  location: string;
  price: number;
  rating: number;
  reviews: number;
  rooms: number;
  baths: number;
  sqft: number;
  kind: string;
  image: number;
  featured?: boolean;
  description: string;
  amenities: string[];
  photos?: string[];
  roomTypes?: RoomType[];
  hostId?: string;
  latitude?: number | null;
  longitude?: number | null;
  googlePlaceId?: string | null;
  status?: 'Published' | 'Draft' | 'Pending';
};

export type SearchFilters = {
  kind: string;
  minPrice: string;
  maxPrice: string;
  rating: string;
  amenities: string[];
};

export type BookingDetails = {
  checkIn: string;
  checkOut: string;
  guests: number;
  paymentMethod: string;
  selectedRoomTypeId?: string;
};
