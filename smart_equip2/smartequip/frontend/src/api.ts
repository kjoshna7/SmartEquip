import { AdminCategory, AdminComplaint, AdminDispute, AdminListing, AdminOverview, AdminReport, AdminUser, AdminVillageDemand, BookingWorkflowAction, Equipment, EquipmentAvailability, EnquiryCreate, EnquiryResponse, User, UserRegister, CopilotResponse, FrontdeskStats, Review, ReviewCreate, AgriWeather, VillageDistanceResult, OwnerDocumentType, OwnerEquipmentMedia, OwnerInsights, OwnerPaymentsData, OwnerVerification, OwnerVerificationQueueItem, SeasonalRate, MaintenanceRecord } from './types';
import { DEMO_EQUIPMENT, VILLAGES } from './data/equipment';

export const API_BASE = "http://127.0.0.1:8000";

export function getAuthHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const saved = localStorage.getItem('smartequip_user');
  let token: string | undefined;
  if (saved) {
    try {
      token = JSON.parse(saved).access_token;
    } catch {
      token = undefined;
    }
  }
  return token ? { ...extra, Authorization: `Bearer ${token}` } : extra;
}

async function adminRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(getAuthHeaders());
  new Headers(init.headers).forEach((value, key) => headers.set(key, value));
  const response = await fetch(`${API_BASE}${path}`, { ...init, headers });
  if (!response.ok) return throwOwnerApiError(response, 'The administration request failed.');
  return response.json();
}

/**
 * Checks API health and database connectivity
 */
export async function checkHealth(): Promise<{ status: string; hub?: string; database?: string; equipment_count?: number }> {
  const response = await fetch(`${API_BASE}/api/health`, {
    headers: { 'Accept': 'application/json' }
  });
  if (!response.ok) {
    throw new Error(`API health check failed: ${response.statusText}`);
  }
  return response.json();
}

/**
 * Demo 1-click login for Renter (Farmer) or Lender (Equipment Owner)
 */
export async function demoLogin(role: 'renter' | 'lender' | 'frontdesk'): Promise<User> {
  const response = await fetch(`${API_BASE}/api/auth/demo-login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role })
  });
  if (!response.ok) {
    throw new Error('Demo login failed.');
  }
  return response.json();
}

/**
 * Standard email + password login
 */
export async function loginUser(email: string, password: string): Promise<User> {
  const response = await fetch(`${API_BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({ detail: 'Login failed' }));
    throw new Error(err.detail || 'Invalid credentials');
  }
  return response.json();
}

/**
 * Register a new Farmer (Renter) or Equipment Owner (Lender)
 */
export async function registerUser(data: UserRegister): Promise<User> {
  const response = await fetch(`${API_BASE}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({ detail: 'Registration failed' }));
    throw new Error(err.detail || 'Registration failed');
  }
  return response.json();
}

export type AuthOTPPurpose = 'verify_email' | 'reset_password';

export interface AuthOTPResponse {
  message: string;
  development_otp?: string | null;
}

export async function requestAuthOtp(email: string, purpose: AuthOTPPurpose): Promise<AuthOTPResponse> {
  const response = await fetch(`${API_BASE}/api/auth/otp/request`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, purpose })
  });
  const data = await response.json().catch(() => ({ detail: 'Could not request an OTP.' }));
  if (!response.ok) {
    throw new Error(data.detail || 'Could not request an OTP.');
  }
  return data;
}

export async function verifyAuthOtp(
  email: string,
  otp: string,
  purpose: AuthOTPPurpose,
  newPassword?: string
): Promise<{ message: string }> {
  const response = await fetch(`${API_BASE}/api/auth/otp/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, otp, purpose, new_password: newPassword })
  });
  const data = await response.json().catch(() => ({ detail: 'Could not verify the OTP.' }));
  if (!response.ok) {
    throw new Error(data.detail || 'Could not verify the OTP.');
  }
  return data;
}

/**
 * Uploads machinery photograph from live camera capture or device gallery
 */
export async function uploadMachineryImage(fileOrBase64: File | string): Promise<string> {
  let base64String = '';
  let mimeType = 'image/jpeg';
  if (typeof fileOrBase64 === 'string') {
    base64String = fileOrBase64;
    if (fileOrBase64.startsWith('data:')) {
      mimeType = fileOrBase64.slice(5, fileOrBase64.indexOf(';')).toLowerCase();
    }
  } else {
    mimeType = fileOrBase64.type || mimeType;
    base64String = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(fileOrBase64);
    });
  }

  const response = await fetch(`${API_BASE}/api/upload`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ image_base64: base64String, mime_type: mimeType })
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: response.statusText }));
    throw new Error(error.detail || 'Failed to upload image');
  }
  const data = await response.json();
  return data.url;
}

/**
 * Retrieves Bellary villages
 */
export async function getVillages(): Promise<string[]> {
  try {
    const res = await fetch(`${API_BASE}/api/villages`);
    if (res.ok) {
      const data = await res.json();
      return ['All', ...data];
    }
  } catch (e) {
    console.warn('Using local villages list', e);
  }
  return VILLAGES;
}

export async function getCategories(): Promise<string[]> {
  const response = await fetch(`${API_BASE}/api/categories`);
  if (!response.ok) return throwOwnerApiError(response, 'Could not load equipment categories.');
  return response.json();
}

/**
 * Retrieves equipment listings with optional search, category, and village filters
 */
export async function getEquipment(params?: {
  q?: string;
  category?: string;
  subtype?: string;
  tractor_type?: string;
  village?: string;
  crop?: string;
  sort?: string;
}): Promise<Equipment[]> {
  try {
    const url = new URL(`${API_BASE}/api/equipment`);
    if (params?.q) url.searchParams.set('q', params.q);
    if (params?.category && params.category !== 'All') url.searchParams.set('category', params.category);
    
    const subtypeVal = params?.subtype || params?.tractor_type;
    if (subtypeVal && subtypeVal !== 'All' && !subtypeVal.startsWith('All')) {
      url.searchParams.set('subtype', subtypeVal);
    }
    if (params?.village && params.village !== 'All') url.searchParams.set('village', params.village);
    if (params?.crop) url.searchParams.set('crop', params.crop);
    if (params?.sort) url.searchParams.set('sort', params.sort);

    const response = await fetch(url.toString(), {
      headers: { 'Accept': 'application/json' }
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch equipment: ${response.statusText}`);
    }

    return await response.json();
  } catch (error) {
    console.warn("Falling back to local Bellary mock equipment data.", error);
    let items = [...DEMO_EQUIPMENT];
    if (params?.category && params.category !== 'All') {
      items = items.filter(e => e.category.toLowerCase() === params.category!.toLowerCase());
    }
    const subtypeVal = params?.subtype || params?.tractor_type;
    if (subtypeVal && subtypeVal !== 'All' && !subtypeVal.startsWith('All')) {
      const sLower = subtypeVal.toLowerCase();
      items = items.filter(e => 
        (e.equipment_subtype && e.equipment_subtype.toLowerCase().includes(sLower)) ||
        (e.tractor_type && e.tractor_type.toLowerCase().includes(sLower))
      );
    }
    if (params?.village && params.village !== 'All') {
      items = items.filter(e => e.village.toLowerCase() === params.village!.toLowerCase());
    }
    if (params?.crop) {
      const c = params.crop.toLowerCase();
      items = items.filter(e => e.suitable_crops?.toLowerCase().includes(c));
    }
    if (params?.q) {
      const q = params.q.toLowerCase();
      items = items.filter(e =>
        e.name.toLowerCase().includes(q) ||
        e.description.toLowerCase().includes(q) ||
        e.location.toLowerCase().includes(q) ||
        e.village.toLowerCase().includes(q) ||
        (e.equipment_subtype && e.equipment_subtype.toLowerCase().includes(q))
      );
    }
    if (params?.sort === 'price_asc') {
      items.sort((a, b) => a.rental_price_per_day - b.rental_price_per_day);
    } else if (params?.sort === 'price_desc') {
      items.sort((a, b) => b.rental_price_per_day - a.rental_price_per_day);
    } else if (params?.sort === 'units_desc') {
      items.sort((a, b) => b.units_available - a.units_available);
    }
    return items;
  }
}

/**
 * Retrieves details for a specific equipment item
 */
export async function getEquipmentById(id: number | string): Promise<Equipment> {
  try {
    const response = await fetch(`${API_BASE}/api/equipment/${id}`, {
      headers: { 'Accept': 'application/json' }
    });

    if (!response.ok) {
      throw new Error(`Equipment with ID ${id} not found.`);
    }

    return await response.json();
  } catch (error) {
    const item = DEMO_EQUIPMENT.find(e => e.id === Number(id));
    if (!item) {
      throw new Error(`Equipment with ID ${id} not found.`);
    }
    return item;
  }
}

export async function getEquipmentAvailability(id: number): Promise<EquipmentAvailability> {
  const response = await fetch(`${API_BASE}/api/equipment/${id}/availability`);
  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: response.statusText }));
    throw new Error(error.detail || 'Failed to load equipment availability.');
  }
  return response.json();
}

export async function updateEquipmentAvailability(
  equipmentId: number,
  ownerId: number,
  startDate: string,
  endDate: string,
  availabilityStatus: 'booked' | 'available'
): Promise<EquipmentAvailability> {
  const response = await fetch(`${API_BASE}/api/equipment/${equipmentId}/availability`, {
    method: 'PUT',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      owner_id: ownerId,
      start_date: startDate,
      end_date: endDate,
      status: availabilityStatus
    })
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: response.statusText }));
    throw new Error(error.detail || 'Failed to update equipment availability.');
  }
  return response.json();
}

/**
 * Retrieves similar equipment of same category in Bellary district
 */
export async function getSimilarEquipment(id: number | string): Promise<Equipment[]> {
  try {
    const response = await fetch(`${API_BASE}/api/equipment/${id}/similar`);
    if (response.ok) {
      return await response.json();
    }
  } catch (e) {
    console.warn('Error fetching similar equipment', e);
  }
  const curr = DEMO_EQUIPMENT.find(e => e.id === Number(id));
  if (!curr) return [];
  return DEMO_EQUIPMENT.filter(e => e.category === curr.category && e.id !== curr.id);
}

/**
 * Submits a rental or purchase enquiry
 */
export async function submitEnquiry(enquiry: EnquiryCreate): Promise<EnquiryResponse> {
  const response = await fetch(`${API_BASE}/api/enquiries`, {
    method: 'POST',
    headers: getAuthHeaders({
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    }),
    body: JSON.stringify(enquiry)
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({ detail: response.statusText }));
    throw new Error(errData.detail || 'Failed to submit enquiry.');
  }

  return response.json();
}

/**
 * Retrieves enquiries (filtered by user/role/owner if provided)
 */
export async function getEnquiries(userId?: number, role?: string, ownerId?: number): Promise<EnquiryResponse[]> {
  const url = new URL(`${API_BASE}/api/enquiries`);
  if (userId) url.searchParams.set('user_id', userId.toString());
  if (role) url.searchParams.set('role', role);
  if (ownerId) url.searchParams.set('owner_id', ownerId.toString());

  const response = await fetch(url.toString());
  if (!response.ok) {
    return [];
  }
  return response.json();
}

export async function updateBookingWorkflow(
  enquiryId: number,
  actorId: number,
  actorRole: User['role'],
  action: BookingWorkflowAction,
  options?: {
    note?: string;
    proposedStartDate?: string;
    proposedRentalDays?: number;
  }
): Promise<void> {
  const response = await fetch(`${API_BASE}/api/enquiries/${enquiryId}/workflow`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      actor_id: actorId,
      actor_role: actorRole,
      action,
      note: options?.note,
      proposed_start_date: options?.proposedStartDate,
      proposed_rental_days: options?.proposedRentalDays
    })
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: response.statusText }));
    throw new Error(error.detail || 'Failed to update booking.');
  }
}

/**
 * Updates status of an enquiry (Confirmed, Dispatched, Cancelled)
 */
export async function updateEnquiryStatus(id: number, status: string): Promise<any> {
  const response = await fetch(`${API_BASE}/api/enquiries/${id}/status`, {
    method: 'PATCH',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ status })
  });
  const data = await response.json().catch(() => ({ detail: 'Failed to update booking status.' }));
  if (!response.ok) {
    throw new Error(data.detail || 'Failed to update booking status.');
  }
  return data;
}

/**
 * Creates new equipment listing by Lender
 */
export async function createEquipmentListing(equipment: Partial<Equipment>): Promise<Equipment> {
  const response = await fetch(`${API_BASE}/api/equipment`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(equipment)
  });
  if (!response.ok) {
    throw new Error('Failed to create equipment listing.');
  }
  return response.json();
}

/**
 * Retrieves Front Desk operations stats
 */
export async function getFrontdeskStats(): Promise<FrontdeskStats> {
  const response = await fetch(`${API_BASE}/api/frontdesk/stats`);
  if (!response.ok) {
    throw new Error('Failed to fetch frontdesk statistics.');
  }
  return response.json();
}

/**
 * Bellary Agri Copilot chat assistant (Powered by Gemini AI and Kannada NLP engine)
 */
export async function askCopilot(message: string, village?: string, crop?: string, geminiKey?: string, userId?: number): Promise<CopilotResponse> {
  const response = await fetch(`${API_BASE}/api/copilot/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message,
      village,
      crop,
      user_id: userId,
      gemini_api_key: geminiKey || localStorage.getItem('gemini_api_key') || undefined
    })
  });
  if (!response.ok) {
    throw new Error(`Copilot request failed (${response.status}). Check that the backend is running.`);
  }
  return response.json();
}


/**
 * Retrieves Bellary daily agricultural weather & operational field advisories
 */
export async function getBellaryWeather(): Promise<AgriWeather> {
  try {
    const res = await fetch(`${API_BASE}/api/weather/bellary`);
    if (res.ok) return await res.json();
  } catch (e) {
    console.warn("Weather API fallback", e);
  }
  return {
    location: "Bellary District Hub • ಬಳ್ಳಾರಿ",
    temp_c: 31,
    condition: "Sunny & Clear (ಬಿಸಿಲು)",
    humidity_pct: 38,
    wind_speed_kmh: 8,
    wind_direction: "NE (ಈಶಾನ್ಯ)",
    soil_moisture_pct: 42,
    rain_chance_pct: 5,
    advisories: {
      spraying: { status: "Optimal (ಉತ್ತಮ)", badge: "Safe Spraying", detail: "Low wind drift (<10 km/h). Safe for horizontal boom & orchard mist spraying in Siruguppa & Sandur." },
      harvesting: { status: "Favorable (ಅನುಕೂಲ)", badge: "Active Harvesting", detail: "Dry field conditions and clear skies. Ideal for rubber-track & combine paddy harvesting." },
      plowing: { status: "Ready (ಸಿದ್ಧ)", badge: "Prime Plowing", detail: "Moderate soil moisture. Great for 50+ HP heavy plowing, rotavators, and seed drilling." }
    }
  };
}

/**
 * Calculates road distance, transit time, and haulage delivery cost between Bellary villages
 */
export async function getVillageDistance(origin: string, destination: string): Promise<VillageDistanceResult> {
  try {
    const url = `${API_BASE}/api/villages/distance?origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(destination)}`;
    const res = await fetch(url);
    if (res.ok) return await res.json();
  } catch (e) {
    console.warn("Distance API fallback", e);
  }
  return {
    origin,
    destination,
    distance_km: 25,
    transit_time_mins: 60,
    estimated_delivery_fee: 625,
    fuel_estimate_liters: 5.5
  };
}

/**
 * Retrieves verified farmer reviews for an equipment item
 */
export async function getEquipmentReviews(equipmentId: number): Promise<Review[]> {
  try {
    const res = await fetch(`${API_BASE}/api/equipment/${equipmentId}/reviews`);
    if (res.ok) return await res.json();
  } catch (e) {
    console.warn("Reviews API fallback", e);
  }
  return [];
}

/**
 * Submits a new review by a farmer
 */
export async function addEquipmentReview(equipmentId: number, review: ReviewCreate): Promise<Review> {
  const res = await fetch(`${API_BASE}/api/equipment/${equipmentId}/reviews`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(review)
  });
  if (!res.ok) {
    throw new Error('Failed to submit review');
  }
  return await res.json();
}

async function throwOwnerApiError(response: Response, fallback: string): Promise<never> {
  const error = await response.json().catch(() => ({ detail: response.statusText }));
  throw new Error(error.detail || fallback);
}

async function fileAsDataUrl(file: File): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read the selected file.'));
    };
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.readAsDataURL(file);
  });
}

export async function getOwnerEquipment(): Promise<Equipment[]> {
  const response = await fetch(`${API_BASE}/api/owner/equipment`, { headers: getAuthHeaders() });
  if (!response.ok) return throwOwnerApiError(response, 'Could not load your listings.');
  return response.json();
}

export async function updateOwnerEquipment(
  equipmentId: number,
  changes: Partial<Equipment>
): Promise<Equipment> {
  const response = await fetch(`${API_BASE}/api/owner/equipment/${equipmentId}`, {
    method: 'PUT',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(changes)
  });
  if (!response.ok) return throwOwnerApiError(response, 'Could not update this listing.');
  return response.json();
}

export async function setOwnerEquipmentActive(
  equipmentId: number,
  isActive: boolean
): Promise<Equipment> {
  const response = await fetch(`${API_BASE}/api/owner/equipment/${equipmentId}/status`, {
    method: 'PATCH',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ is_active: isActive })
  });
  if (!response.ok) return throwOwnerApiError(response, 'Could not change listing status.');
  return response.json();
}

export async function deleteOwnerEquipment(equipmentId: number): Promise<void> {
  const response = await fetch(`${API_BASE}/api/owner/equipment/${equipmentId}`, {
    method: 'DELETE',
    headers: getAuthHeaders()
  });
  if (!response.ok) return throwOwnerApiError(response, 'Could not delete this listing.');
}

export async function getOwnerVerification(): Promise<OwnerVerification> {
  const response = await fetch(`${API_BASE}/api/owner/verification`, { headers: getAuthHeaders() });
  if (!response.ok) return throwOwnerApiError(response, 'Could not load verification status.');
  return response.json();
}

export async function submitOwnerVerification(
  documentType: OwnerDocumentType,
  file: File
): Promise<OwnerVerification> {
  const response = await fetch(`${API_BASE}/api/owner/verification`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      document_type: documentType,
      filename: file.name,
      mime_type: file.type,
      file_base64: await fileAsDataUrl(file)
    })
  });
  if (!response.ok) return throwOwnerApiError(response, 'Could not submit owner verification.');
  return response.json();
}

export async function getPendingOwnerVerifications(): Promise<OwnerVerificationQueueItem[]> {
  const response = await fetch(`${API_BASE}/api/admin/owner-verifications`, { headers: getAuthHeaders() });
  if (!response.ok) return throwOwnerApiError(response, 'Could not load verification requests.');
  return response.json();
}

export async function reviewOwnerVerification(
  verificationId: number,
  status: 'approved' | 'rejected',
  note?: string
): Promise<void> {
  const response = await fetch(`${API_BASE}/api/admin/owner-verifications/${verificationId}/review`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ status, note })
  });
  if (!response.ok) return throwOwnerApiError(response, 'Could not review this submission.');
}

export async function downloadOwnerDocument(path: string): Promise<string> {
  const response = await fetch(new URL(path, API_BASE), { headers: getAuthHeaders() });
  if (!response.ok) return throwOwnerApiError(response, 'Could not access the private document.');
  return URL.createObjectURL(await response.blob());
}

export async function getOwnerEquipmentMedia(equipmentId: number): Promise<OwnerEquipmentMedia[]> {
  const response = await fetch(`${API_BASE}/api/owner/equipment/${equipmentId}/media`, {
    headers: getAuthHeaders()
  });
  if (!response.ok) return throwOwnerApiError(response, 'Could not load listing files.');
  return response.json();
}

export async function uploadOwnerEquipmentMedia(
  equipmentId: number,
  file: File,
  kind: OwnerEquipmentMedia['kind']
): Promise<void> {
  const response = await fetch(`${API_BASE}/api/owner/equipment/${equipmentId}/media`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      kind,
      filename: file.name,
      mime_type: file.type,
      file_base64: await fileAsDataUrl(file)
    })
  });
  if (!response.ok) return throwOwnerApiError(response, 'Could not upload this file.');
}

export async function deleteOwnerEquipmentMedia(mediaId: number): Promise<void> {
  const response = await fetch(`${API_BASE}/api/owner/equipment/media/${mediaId}`, {
    method: 'DELETE',
    headers: getAuthHeaders()
  });
  if (!response.ok) return throwOwnerApiError(response, 'Could not delete this file.');
}

export async function getOwnerSeasonalRates(equipmentId: number): Promise<SeasonalRate[]> {
  const response = await fetch(`${API_BASE}/api/owner/equipment/${equipmentId}/seasonal-rates`, {
    headers: getAuthHeaders()
  });
  if (!response.ok) return throwOwnerApiError(response, 'Could not load seasonal rates.');
  return response.json();
}

export async function getPublicSeasonalRates(equipmentId: number): Promise<Array<Omit<SeasonalRate, 'id'>>> {
  const response = await fetch(`${API_BASE}/api/equipment/${equipmentId}/seasonal-rates`);
  if (!response.ok) return throwOwnerApiError(response, 'Could not load seasonal prices.');
  return response.json();
}

export async function addOwnerSeasonalRate(
  equipmentId: number,
  rate: Omit<SeasonalRate, 'id'>
): Promise<void> {
  const response = await fetch(`${API_BASE}/api/owner/equipment/${equipmentId}/seasonal-rates`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(rate)
  });
  if (!response.ok) return throwOwnerApiError(response, 'Could not add this seasonal price.');
}

export async function deleteOwnerSeasonalRate(rateId: number): Promise<void> {
  const response = await fetch(`${API_BASE}/api/owner/seasonal-rates/${rateId}`, {
    method: 'DELETE',
    headers: getAuthHeaders()
  });
  if (!response.ok) return throwOwnerApiError(response, 'Could not delete this seasonal price.');
}

export async function getOwnerMaintenance(equipmentId: number): Promise<MaintenanceRecord[]> {
  const response = await fetch(`${API_BASE}/api/owner/equipment/${equipmentId}/maintenance`, {
    headers: getAuthHeaders()
  });
  if (!response.ok) return throwOwnerApiError(response, 'Could not load maintenance history.');
  return response.json();
}

export async function addOwnerMaintenance(
  equipmentId: number,
  record: Omit<MaintenanceRecord, 'id'>
): Promise<void> {
  const response = await fetch(`${API_BASE}/api/owner/equipment/${equipmentId}/maintenance`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(record)
  });
  if (!response.ok) return throwOwnerApiError(response, 'Could not add the maintenance record.');
}

export async function deleteOwnerMaintenance(recordId: number): Promise<void> {
  const response = await fetch(`${API_BASE}/api/owner/maintenance/${recordId}`, {
    method: 'DELETE',
    headers: getAuthHeaders()
  });
  if (!response.ok) return throwOwnerApiError(response, 'Could not delete this maintenance record.');
}

export async function getOwnerInsights(): Promise<OwnerInsights> {
  const response = await fetch(`${API_BASE}/api/owner/insights`, { headers: getAuthHeaders() });
  if (!response.ok) return throwOwnerApiError(response, 'Could not load owner statistics.');
  return response.json();
}

export async function getOwnerPayments(): Promise<OwnerPaymentsData> {
  const response = await fetch(`${API_BASE}/api/owner/payments`, { headers: getAuthHeaders() });
  if (!response.ok) return throwOwnerApiError(response, 'Could not load payment records.');
  return response.json();
}

export async function addOwnerPayment(payment: {
  enquiry_id: number;
  amount: number;
  paid_at: string;
  note?: string;
}): Promise<void> {
  const response = await fetch(`${API_BASE}/api/owner/payments`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payment)
  });
  if (!response.ok) return throwOwnerApiError(response, 'Could not record this payment.');
}

export async function deleteOwnerPayment(paymentId: number): Promise<void> {
  const response = await fetch(`${API_BASE}/api/owner/payments/${paymentId}`, {
    method: 'DELETE',
    headers: getAuthHeaders()
  });
  if (!response.ok) return throwOwnerApiError(response, 'Could not delete this payment record.');
}

export async function getAdminOverview(): Promise<AdminOverview> {
  return adminRequest('/api/admin/overview');
}

export async function getAdminUsers(): Promise<AdminUser[]> {
  return adminRequest('/api/admin/users');
}

export async function setAdminUserActive(userId: number, isActive: boolean): Promise<void> {
  await adminRequest(`/api/admin/users/${userId}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ is_active: isActive })
  });
}

export async function setAdminAccountVerification(
  userId: number,
  verificationStatus: 'pending' | 'verified' | 'rejected',
  note?: string
): Promise<void> {
  await adminRequest(`/api/admin/users/${userId}/verification`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: verificationStatus, note })
  });
}

export async function getAdminListings(): Promise<AdminListing[]> {
  return adminRequest('/api/admin/listings');
}

export async function reviewAdminListing(
  listingId: number,
  reviewStatus: 'approved' | 'rejected',
  note?: string
): Promise<void> {
  await adminRequest(`/api/admin/listings/${listingId}/review`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: reviewStatus, note })
  });
}

export async function getAdminComplaints(): Promise<AdminComplaint[]> {
  return adminRequest('/api/admin/complaints');
}

export async function createComplaint(data: {
  subject: string;
  description: string;
  equipment_id?: number;
  enquiry_id?: number;
}): Promise<{ id: number; status: string }> {
  return adminRequest('/api/complaints', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
}

export async function updateAdminComplaint(
  complaintId: number,
  complaintStatus: AdminComplaint['status'],
  resolutionNote?: string
): Promise<void> {
  await adminRequest(`/api/admin/complaints/${complaintId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: complaintStatus, resolution_note: resolutionNote })
  });
}

export async function getAdminDisputes(): Promise<AdminDispute[]> {
  return adminRequest('/api/admin/disputes');
}

export async function createAdminDispute(data: {
  enquiry_id: number;
  summary: string;
}): Promise<{ id: number; status: string }> {
  return adminRequest('/api/admin/disputes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
}

export async function updateAdminDispute(
  disputeId: number,
  disputeStatus: AdminDispute['status'],
  resolutionNote?: string
): Promise<void> {
  await adminRequest(`/api/admin/disputes/${disputeId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: disputeStatus, resolution_note: resolutionNote })
  });
}

export async function getAdminCategories(): Promise<AdminCategory[]> {
  return adminRequest('/api/admin/categories');
}

export async function createAdminCategory(name: string): Promise<void> {
  await adminRequest('/api/admin/categories', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name })
  });
}

export async function setAdminCategoryActive(categoryId: number, isActive: boolean): Promise<void> {
  await adminRequest(`/api/admin/categories/${categoryId}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ is_active: isActive })
  });
}

export async function getAdminVillageAnalytics(): Promise<AdminVillageDemand[]> {
  return adminRequest('/api/admin/analytics/villages');
}

export async function getAdminReports(startDate?: string, endDate?: string): Promise<AdminReport> {
  const query = new URLSearchParams();
  if (startDate) query.set('start_date', startDate);
  if (endDate) query.set('end_date', endDate);
  return adminRequest(`/api/admin/reports${query.size ? `?${query.toString()}` : ''}`);
}
