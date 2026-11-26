import type { Property } from './types';

export const properties: Property[] = [
  {
    id: 'BK-001', name: 'Zolindia Vine', area: 'Community 26, Tema', location: 'Tema, Greater Accra',
    price: 500, rating: 4.5, reviews: 25, rooms: 3, baths: 3, sqft: 1242, kind: 'Apartment', image: 0, featured: true,
    description: 'A bright, comfortable apartment with thoughtful details, a calm neighbourhood and easy access to shops, restaurants and transport.',
    amenities: ['Air conditioning', 'Power backup', 'High speed internet', 'Kitchen', 'Security'],
  },
  {
    id: 'BK-002', name: 'Sena Hotel', area: 'Community 25, Tema', location: 'Tema, Greater Accra',
    price: 500, rating: 4.5, reviews: 25, rooms: 3, baths: 3, sqft: 1242, kind: 'Hotel', image: 1,
    description: 'A modern hotel stay with inviting interiors, comfortable rooms and convenient access to the city.',
    amenities: ['Air conditioning', 'Restaurant', 'High speed internet', 'Parking', 'Security'],
  },
  {
    id: 'BK-003', name: 'Palm Court Suites', area: 'East Legon', location: 'Accra, Greater Accra',
    price: 680, rating: 4.8, reviews: 41, rooms: 2, baths: 2, sqft: 980, kind: 'Guest house', image: 0,
    description: 'A stylish city retreat with a relaxed lounge, equipped kitchen and friendly service.',
    amenities: ['Kitchen', 'Pool', 'Power backup', 'Parking', 'High speed internet'],
  },
  {
    id: 'BK-004', name: 'Green View Hostel', area: 'KNUST, Ayeduase', location: 'Kumasi, Ashanti Region',
    price: 160, rating: 4.3, reviews: 18, rooms: 1, baths: 1, sqft: 320, kind: 'Hostel', image: 1,
    description: 'An affordable, clean and practical stay close to campus, transport and everyday essentials.',
    amenities: ['Security', 'Study area', 'Laundry', 'High speed internet'],
  },
];

export const categories = ['Apartment', 'Guest house', 'Hostel', 'Hotel'];
export const paymentMethods = ['Mobile Money', 'Bank Transfer', 'Debit or Credit Card'];
