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
  is_active?: boolean;
  is_deleted?: boolean;
  approval_status?: 'pending' | 'approved' | 'rejected';
  approval_note?: string | null;
  photos?: string[];
  owner_verification_status?: OwnerVerification['status'];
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
  account_verification_status?: 'pending' | 'verified' | 'rejected';
  account_verification_note?: string | null;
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

export type OwnerDocumentType = 'aadhaar' | 'pan' | 'farm_registration';

export interface OwnerVerification {
  status: 'not_submitted' | 'pending' | 'approved' | 'rejected';
  document_type?: OwnerDocumentType;
  submitted_at?: string;
  reviewed_at?: string | null;
  review_note?: string | null;
}

export interface OwnerVerificationQueueItem {
  id: number;
  owner_id: number;
  owner_name: string;
  owner_email: string;
  owner_village: string;
  document_type: OwnerDocumentType;
  status: 'pending';
  submitted_at: string;
}

export interface OwnerEquipmentMedia {
  id: number;
  kind: 'photo' | 'inspection';
  mime_type: string;
  created_at: string;
  url?: string | null;
  document_url?: string | null;
}

export interface SeasonalRate {
  id: number;
  start_date: string;
  end_date: string;
  daily_price: number;
}

export interface MaintenanceRecord {
  id: number;
  service_date: string;
  details: string;
  cost: number;
  next_due_date?: string | null;
}

export interface OwnerInsights {
  total_listings: number;
  active_listings: number;
  total_bookings: number;
  pending_bookings: number;
  completed_bookings: number;
  completed_booking_value: number;
  fulfilment_rate: number;
  average_rating: number;
  review_count: number;
  verification_status: OwnerVerification['status'];
  recorded_earnings: number;
  payment_count: number;
}

export interface OwnerPayment {
  id: number;
  enquiry_id: number;
  amount: number;
  paid_at: string;
  note?: string | null;
  created_at: string;
  equipment_name: string;
}

export interface OwnerPaymentBooking {
  enquiry_id: number;
  equipment_name: string;
  estimated_amount: number;
}

export interface OwnerPaymentsData {
  payments: OwnerPayment[];
  eligible_bookings: OwnerPaymentBooking[];
}

export interface AdminOverview {
  pending_accounts: number;
  pending_owner_documents: number;
  pending_listings: number;
  open_complaints: number;
  open_disputes: number;
  active_categories: number;
  total_users: number;
  active_listings: number;
}

export interface AdminUser {
  id: number;
  name: string;
  email: string;
  role: User['role'];
  village: string;
  phone: string;
  is_active: boolean;
  email_verified: boolean;
  account_verification_status: 'pending' | 'verified' | 'rejected';
  account_verification_note?: string | null;
  created_at: string;
  owner_document_status?: OwnerVerification['status'] | null;
  document_type?: OwnerDocumentType | null;
}

export interface AdminListing {
  id: number;
  name: string;
  category: string;
  village: string;
  rental_price_per_day: number;
  purchase_price: number;
  approval_status: 'pending' | 'approved' | 'rejected';
  approval_note?: string | null;
  is_active: number;
  created_at: string;
  owner_id?: number | null;
  owner_name?: string | null;
  owner_email?: string | null;
  account_verification_status?: string | null;
}

export interface AdminComplaint {
  id: number;
  subject: string;
  description: string;
  equipment_id?: number | null;
  enquiry_id?: number | null;
  status: 'open' | 'under_review' | 'resolved' | 'dismissed';
  resolution_note?: string | null;
  created_at: string;
  updated_at: string;
  reporter_id?: number | null;
  reporter_name?: string | null;
  reporter_email?: string | null;
  equipment_name?: string | null;
}

export interface AdminDispute {
  id: number;
  enquiry_id: number;
  summary: string;
  status: 'open' | 'under_review' | 'resolved' | 'closed';
  resolution_note?: string | null;
  created_at: string;
  updated_at: string;
  opened_by_name?: string | null;
  customer_name: string;
  customer_phone: string;
  village?: string | null;
  booking_status: string;
  equipment_name: string;
  owner_name?: string | null;
}

export interface AdminCategory {
  id: number;
  name: string;
  is_active: boolean;
  created_at: string;
  listing_count: number;
}

export interface AdminVillageDemand {
  village: string;
  requests: number;
  rental_requests: number;
  completed_requests: number;
  estimated_demand: number;
}

export interface AdminReport {
  start_date?: string | null;
  end_date?: string | null;
  reported_revenue: number;
  payment_records: number;
  booking_summary: Array<{
    request_type: string;
    request_count: number;
    completed_count: number;
    estimated_value: number;
  }>;
  village_demand: AdminVillageDemand[];
}
