export interface Equipment {
  id: number;
  name: string;
  category: string;
  equipment_subtype?: string;
  tractor_type?: string;
  description: string;
  specifications?: Record<string, string>;
  location: string;
  village: string;
  distance_from_bellary: string;
  units_available: number;
  suitable_crops?: string;
  rental_price_per_day: number;
  purchase_price: number;
  is_available_for_rent: boolean;
  is_available_for_purchase: boolean;
  image_url: string;
  svg_theme?: string;
  owner_name?: string;
  owner_phone?: string;
  owner_id?: number;
  created_at?: string;
}

export interface EquipmentAvailability {
  equipment_id: number;
  booked_dates: string[];
}

export interface User {
  id: number;
  name: string;
  name_kannada?: string;
  email: string;
  role: 'renter' | 'lender' | 'frontdesk' | 'admin' | 'farmer' | 'owner';
  village: string;
  phone: string;
  is_active?: boolean;
  email_verified?: boolean;
  access_token?: string;
  refresh_token?: string;
}

export interface EnquiryCreate {
  equipment_id: number;
  user_id?: number;
  request_type: 'Rental' | 'Purchase';
  customer_name: string;
  phone: string;
  village?: string;
  start_date?: string;
  rental_days?: number;
  notes?: string;
}

export interface EnquiryResponse {
  id: number;
  equipment_id: number;
  user_id?: number | null;
  owner_id?: number | null;
  request_type: 'Rental' | 'Purchase';
  customer_name: string;
  phone: string;
  village?: string;
  start_date?: string | null;
  rental_days?: number | null;
  estimated_amount: number;
  status: 'Pending' | 'Proposed' | 'Confirmed' | 'Accepted' | 'Dispatched' | 'Completed' | 'Declined' | 'Cancelled';
  notes?: string | null;
  owner_note?: string | null;
  status_note?: string | null;
  status_updated_at?: string | null;
  proposed_start_date?: string | null;
  proposed_rental_days?: number | null;
  proposed_estimated_amount?: number | null;
  status_history?: BookingStatusHistoryItem[];
  created_at: string;
  equipment_name?: string;
  equipment_village?: string;
  equipment_image?: string;
  owner_name?: string;
  owner_phone?: string;
}

export interface BookingStatusHistoryItem {
  status: string;
  message: string;
  actor_role: string;
  created_at: string;
}

export type BookingWorkflowAction =
  | 'accept'
  | 'decline'
  | 'propose'
  | 'confirm_proposal'
  | 'decline_proposal'
  | 'cancel'
  | 'dispatch'
  | 'complete';

export interface UserRegister {
  name: string;
  name_kannada?: string;
  email: string;
  password: string;
  role: 'renter' | 'lender';
  village: string;
  phone: string;
}

export interface CopilotResponse {
  reply: string;
  reply_kannada?: string;
  recommended_equipment: Equipment[];
  tips: string[];
}

export interface FrontdeskStats {
  total_listings: number;
  total_physical_units: number;
  villages_covered: number;
  enquiries_pending: number;
  enquiries_confirmed: number;
  enquiries_dispatched: number;
  village_breakdown: Array<{ village: string; listings: number; units: number }>;
}


export interface Review {
  id: number;
  equipment_id: number;
  farmer_name: string;
  farmer_village: string;
  rating: number;
  comment: string;
  crop_used?: string;
  created_at: string;
}

export interface ReviewCreate {
  farmer_name: string;
  farmer_village: string;
  rating: number;
  comment: string;
  crop_used?: string;
}

export interface AgriWeather {
  location: string;
  temp_c: number;
  condition: string;
  humidity_pct: number;
  wind_speed_kmh: number;
  wind_direction: string;
  soil_moisture_pct: number;
  rain_chance_pct: number;
  advisories: {
    spraying: { status: string; badge: string; detail: string };
    harvesting: { status: string; badge: string; detail: string };
    plowing: { status: string; badge: string; detail: string };
  };
}

export interface VillageDistanceResult {
  origin: string;
  destination: string;
  distance_km: number;
  transit_time_mins: number;
  estimated_delivery_fee: number;
  fuel_estimate_liters: number;
}
