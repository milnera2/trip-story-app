export type MapStop = { id: string; lat: number; lng: number; title: string; category: string; status?: 'planned' | 'visited'; photos?: number };

export type MapPerson = { id: string; name: string; avatar: string | null; color: string; me: boolean };
export type MapTrack = { lat: number; lng: number; t: string }[];

export type TripMapProps = {
  // Everyone on the trip, their saved paths, and where to save your own while recording.
  people?: MapPerson[];
  tracks?: Record<string, MapTrack>;
  onRecord?: (lat: number, lng: number) => void;
  // True while the Record button is on; the button lives in the trip card.
  recording?: boolean;
  // Start another trip without leaving the map.
  onNewTrip?: () => void;
  // Tells the screen when a side drawer is open, so it can get its own cards out of the way.
  onDrawer?: (open: boolean) => void;
  // Called once when a drive is detected and auto-start tracking is on.
  onAutoStart?: () => void;
  stops: MapStop[];
  // Trip type filter: empty means every type. The map only shows the filter button; the list lives in the store.
  typeFilter?: string[];
  onTypeFilter?: (types: string[]) => void;
  // Use a suggestion from the Nearby card as a new stop.
  onAddPlace?: (p: { lat: number; lng: number; title: string; category: string }) => void;
  // Every pin you dropped, for the list in Map tools: jump to one, add photos to it, or delete it.
  myPins?: (MapStop & { trip: string; at: string })[];
  onEditPin?: (id: string) => void;
  onDeletePin?: (id: string) => void;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  // Drop pin: add a stop where you are, or at the middle of the map.
  onLongPress?: (lat: number, lng: number) => void;
  // Space covered by the glass panels, so the route frames in the open part of the screen.
  // Where the Drop pin and Find me row starts, under the trip button.
  controlsTop?: number;
  topInset: number;
  bottomInset: number;
};
