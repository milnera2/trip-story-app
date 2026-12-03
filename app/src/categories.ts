import type { IconName } from './components/ui';

// One list drives pins, trip tags, filters and badges. Each type has its own accent colour.
export type TripType = { key: string; label: string; icon: IconName; color: string; badge: string };

export const categories: TripType[] = [
  { key: 'city', label: 'City', icon: 'location-city', color: '#4C9BFF', badge: 'Urban explorer' },
  { key: 'food', label: 'Food', icon: 'restaurant', color: '#FF8A3D', badge: 'Foodie' },
  { key: 'nature', label: 'Nature', icon: 'park', color: '#3DBE6B', badge: 'Trail chaser' },
  { key: 'beach', label: 'Beach', icon: 'beach-access', color: '#1CC8D8', badge: 'Beach hopper' },
  { key: 'snow', label: 'Snow', icon: 'ac-unit', color: '#8FD3F4', badge: 'Snow seeker' },
  { key: 'desert', label: 'Desert', icon: 'wb-sunny', color: '#E0A040', badge: 'Dune wanderer' },
  { key: 'road', label: 'Road trip', icon: 'directions-car', color: '#F2C230', badge: 'Road tripper' },
  { key: 'culture', label: 'Culture', icon: 'account-balance', color: '#EE5A8E', badge: 'Culture buff' },
  { key: 'water', label: 'Water', icon: 'water', color: '#2E86DE', badge: 'Water lover' },
  { key: 'stay', label: 'Stay', icon: 'hotel', color: '#B58B5A', badge: 'Cozy sleeper' },
  { key: 'place', label: 'Other', icon: 'place', color: '#8A96A3', badge: 'Wanderer' },
];

const find = (key: string) => categories.find((c) => c.key === key) ?? categories[categories.length - 1];

export const categoryIcon = (key: string): IconName => find(key).icon;
export const categoryColor = (key: string): string => find(key).color;
export const categoryLabel = (key: string): string => find(key).label;

// Trip tags are stored as a plain text list on the trip.
export const tagsOf = (trip: { tags?: string[] | null }): string[] => (trip.tags ?? []).filter((t) => categories.some((c) => c.key === t));
