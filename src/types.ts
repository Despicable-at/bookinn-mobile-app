export type UserRole = 'guest' | 'host' | 'admin';

export type ScreenName =
  | 'onboarding' | 'signin' | 'signup' | 'forgot'
  | 'home' | 'search' | 'filters' | 'property' | 'gallery' | 'location' | 'reviews' | 'notifications'
  | 'booking' | 'payment' | 'success' | 'ticket' | 'review'
  | 'bookmarks' | 'guestBookings' | 'profile' | 'personalDetails'
  | 'travelHistory' | 'settings' | 'paymentDetails' | 'help'
  | 'hostDashboard' | 'hostListings' | 'createListing' | 'messages'
  | 'hostInsights' | 'hostSettings' | 'hostProfile' | 'adminUsers' | 'adminApprovals' | 'adminBookings';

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
};
