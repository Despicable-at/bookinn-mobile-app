import type { HostApplication, Property } from './types';

export const properties: Property[] = [
  {
    id: 'BK-001', name: 'Zolindia Vine', area: 'Community 26, Tema', location: 'Tema, Greater Accra',
    price: 500, rating: 4.5, reviews: 25, rooms: 3, baths: 3, sqft: 1242, kind: 'Apartment', image: 0, featured: true, hostId: 'demo-host-001', status: 'Published',
    description: 'A bright, comfortable apartment with thoughtful details, a calm neighbourhood and easy access to shops, restaurants and transport.',
    amenities: ['Air conditioning', 'Power backup', 'High speed internet', 'Kitchen', 'Security'],
    roomTypes: [
      { id: 'BK-001-RT-01', name: 'One-bedroom apartment', description: 'Private one-bedroom apartment with a lounge and fitted kitchen.', capacity: 2, price: 500, pricePeriod: 'night', availableUnits: 2, amenities: ['Air conditioning', 'Kitchen', 'High speed internet', 'Power backup'], photos: [] },
      { id: 'BK-001-RT-02', name: 'Whole apartment · annual', description: 'Long-stay option for students, professionals and families.', capacity: 4, price: 42000, pricePeriod: 'year', availableUnits: 1, amenities: ['Air conditioning', 'Kitchen', 'Security'], photos: [] },
    ],
  },
  {
    id: 'BK-002', name: 'Sena Hotel', area: 'Community 25, Tema', location: 'Tema, Greater Accra',
    price: 500, rating: 4.5, reviews: 25, rooms: 3, baths: 3, sqft: 1242, kind: 'Hotel', image: 1, hostId: 'demo-host-001', status: 'Published',
    description: 'A modern hotel stay with inviting interiors, comfortable rooms and convenient access to the city.',
    amenities: ['Air conditioning', 'Restaurant', 'High speed internet', 'Parking', 'Security'],
    roomTypes: [
      { id: 'BK-002-RT-01', name: 'Standard double room', description: 'Comfortable double room with an en-suite bathroom.', capacity: 2, price: 500, pricePeriod: 'night', availableUnits: 8, amenities: ['Air conditioning', 'Wi-Fi', 'TV', 'En-suite bathroom'], photos: [] },
      { id: 'BK-002-RT-02', name: 'Deluxe king suite', description: 'Larger suite with a king bed and seating area.', capacity: 2, price: 780, pricePeriod: 'night', availableUnits: 3, amenities: ['King bed', 'Air conditioning', 'Breakfast', 'En-suite bathroom'], photos: [] },
    ],
  },
  {
    id: 'BK-003', name: 'Palm Court Suites', area: 'East Legon', location: 'Accra, Greater Accra',
    price: 680, rating: 4.8, reviews: 41, rooms: 2, baths: 2, sqft: 980, kind: 'Guest house', image: 0, hostId: 'demo-host-001', status: 'Published',
    description: 'A stylish city retreat with a relaxed lounge, equipped kitchen and friendly service.',
    amenities: ['Kitchen', 'Pool', 'Power backup', 'Parking', 'High speed internet'],
    roomTypes: [
      { id: 'BK-003-RT-01', name: 'Deluxe guest suite', description: 'Private suite with a lounge and balcony.', capacity: 2, price: 680, pricePeriod: 'night', availableUnits: 4, amenities: ['Air conditioning', 'Balcony', 'Wi-Fi'], photos: [] },
      { id: 'BK-003-RT-02', name: 'Family guest unit', description: 'A spacious unit for small families and groups.', capacity: 5, price: 1150, pricePeriod: 'night', availableUnits: 2, amenities: ['Kitchen', 'Pool access', 'Power backup', 'Parking'], photos: [] },
    ],
  },
  {
    id: 'BK-004', name: 'Green View Hostel', area: 'KNUST, Ayeduase', location: 'Kumasi, Ashanti Region',
    price: 9600, rating: 4.3, reviews: 18, rooms: 1, baths: 1, sqft: 320, kind: 'Hostel', image: 1, hostId: 'demo-host-001', status: 'Published',
    description: 'An affordable, clean and practical stay close to campus, transport and everyday essentials.',
    amenities: ['Security', 'Study area', 'Laundry', 'High speed internet'],
    roomTypes: [
      { id: 'BK-004-RT-01', name: '2-in-1 shared room', description: 'Shared student room with two occupants per room.', capacity: 2, price: 9600, pricePeriod: 'year', availableUnits: 3, amenities: ['Study desk', 'Security', 'Laundry', 'High speed internet'], photos: [] },
      { id: 'BK-004-RT-02', name: 'Single occupancy room', description: 'Private room for one student.', capacity: 1, price: 14500, pricePeriod: 'year', availableUnits: 2, amenities: ['Study desk', 'Wardrobe', 'Security', 'Laundry'], photos: [] },
    ],
  },
];

export const categories = ['Apartment', 'Guest house', 'Hostel', 'Hotel'];
export const paymentMethods = ['Mobile Money', 'Bank Transfer', 'Debit or Credit Card'];

export const initialHostApplications: HostApplication[] = [
  { id: 'HOST-APP-001', applicantName: 'Akosua Owusu', email: 'akosua@example.com', phone: '+233 24 123 4567', businessName: 'Wame Hostel', propertyTypes: ['Hostel'], submittedAt: 'Nov 24, 2026', status: 'Pending' },
  { id: 'HOST-APP-002', applicantName: 'Kwame Boateng', email: 'kwame@example.com', phone: '+233 55 234 5678', businessName: 'Cedar Guest House', propertyTypes: ['Guest house', 'Apartments'], submittedAt: 'Nov 25, 2026', status: 'Pending' },
  { id: 'HOST-APP-003', applicantName: 'Mabel Asare', email: 'mabel@example.com', phone: '+233 20 987 6543', businessName: 'Sena Hospitality', propertyTypes: ['Hotel'], submittedAt: 'Nov 19, 2026', status: 'Approved' },
];
