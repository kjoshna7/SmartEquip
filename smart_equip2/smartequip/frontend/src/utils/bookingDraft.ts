export interface PendingBookingDraft {
  equipmentId: number;
  requestType: 'Rental' | 'Purchase';
  customerName: string;
  phone: string;
  village: string;
  startDate: string;
  rentalDays: number;
  deliveryMode: 'self' | 'delivery';
}

const STORAGE_KEY = 'smartequip_pending_booking';

const isPendingBookingDraft = (value: unknown): value is PendingBookingDraft => {
  if (!value || typeof value !== 'object') return false;
  const draft = value as Record<string, unknown>;

  return Number.isInteger(draft.equipmentId) &&
    (draft.requestType === 'Rental' || draft.requestType === 'Purchase') &&
    typeof draft.customerName === 'string' &&
    typeof draft.phone === 'string' &&
    typeof draft.village === 'string' &&
    typeof draft.startDate === 'string' &&
    Number.isInteger(draft.rentalDays) &&
    (draft.deliveryMode === 'self' || draft.deliveryMode === 'delivery');
};

export const savePendingBookingDraft = (draft: PendingBookingDraft): void => {
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
};

export const readPendingBookingDraft = (): PendingBookingDraft | null => {
  const storedDraft = sessionStorage.getItem(STORAGE_KEY);
  if (!storedDraft) return null;

  let parsedDraft: unknown;
  try {
    parsedDraft = JSON.parse(storedDraft);
  } catch {
    sessionStorage.removeItem(STORAGE_KEY);
    return null;
  }

  if (!isPendingBookingDraft(parsedDraft)) {
    sessionStorage.removeItem(STORAGE_KEY);
    return null;
  }

  return parsedDraft;
};

export const clearPendingBookingDraft = (): void => {
  sessionStorage.removeItem(STORAGE_KEY);
};

export const getBookingContinuationPath = (search: string): string => {
  const query = new URLSearchParams(search);
  if (query.get('continueBooking') !== '1') return '/';

  const draft = readPendingBookingDraft();
  return draft ? `/equipment/${draft.equipmentId}?resumeBooking=1` : '/';
};
