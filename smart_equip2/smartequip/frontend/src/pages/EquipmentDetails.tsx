import { BellaryWeatherBanner } from '../components/BellaryWeatherBanner';
import { EquipmentDispatchPassModal } from '../components/EquipmentDispatchPassModal';
import { EquipmentReviews } from '../components/EquipmentReviews';
import { getVillageDistance } from '../api';
import { VillageDistanceResult } from '../types';
import { FileText, Truck, Gauge } from 'lucide-react';
import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate, useLocation } from 'react-router-dom';
import {
  MapPin,
  Calendar,
  Clock,
  Phone,
  User as UserIcon,
  ShieldCheck,
  ChevronLeft,
  CheckCircle2,
  AlertCircle,
  Tractor,
  Layers,
  Sprout,
  ArrowRight,
  Info
} from 'lucide-react';
import { getEnquiries, getEquipmentById, getEquipmentAvailability, getPublicSeasonalRates, getSimilarEquipment, submitEnquiry } from '../api';
import { Equipment, EnquiryResponse, SeasonalRate } from '../types';
import { useAuth } from '../context/AuthContext';
import EquipmentImage from '../components/EquipmentImage';
import EquipmentCard from '../components/EquipmentCard';
import {
  clearPendingBookingDraft,
  readPendingBookingDraft,
  savePendingBookingDraft
} from '../utils/bookingDraft';

const ownerVerificationLabels = {
  not_submitted: 'Not verified',
  pending: 'Verification pending',
  approved: 'Verified owner',
  rejected: 'Verification rejected'
} as const;

export const EquipmentDetails: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [equipment, setEquipment] = useState<Equipment | null>(null);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [similarEquipment, setSimilarEquipment] = useState<Equipment[]>([]);
  const [seasonalRates, setSeasonalRates] = useState<Array<Omit<SeasonalRate, 'id'>>>([]);
  const [seasonalRatesError, setSeasonalRatesError] = useState<string | null>(null);
  const [bookedDates, setBookedDates] = useState<string[]>([]);
  const [activeUserBookings, setActiveUserBookings] = useState<EnquiryResponse[]>([]);
  const [userBookingsError, setUserBookingsError] = useState<string | null>(null);
  const [availabilityLoading, setAvailabilityLoading] = useState(true);
  const [availabilityError, setAvailabilityError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  // Enquiry form state
  const [requestType, setRequestType] = useState<'Rental' | 'Purchase'>('Rental');
  const [customerName, setCustomerName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [village, setVillage] = useState(user?.village || '');

  const tomorrowStr = () => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().split('T')[0];
  };

  const [startDate, setStartDate] = useState(tomorrowStr());
  const [rentalDays, setRentalDays] = useState<number>(3);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [enquirySuccess, setEnquirySuccess] = useState<EnquiryResponse | null>(null);
  const [bookingDraftNotice, setBookingDraftNotice] = useState<string | null>(null);

  const [showGatePass, setShowGatePass] = useState(false);
  const [deliveryMode, setDeliveryMode] = useState<'self' | 'delivery'>('delivery');
  const [distanceInfo, setDistanceInfo] = useState<VillageDistanceResult | null>(null);

  // Calculate distance when village changes
  useEffect(() => {
    if (equipment && village) {
      getVillageDistance(equipment.village, village).then(setDistanceInfo).catch(console.error);
    }
  }, [equipment, village]);


  // Sync user details if logged in
  useEffect(() => {
    if (user) {
      if (!customerName) setCustomerName(user.name);
      if (!phone) setPhone(user.phone);
      if (!village) setVillage(user.village);
    }
  }, [user]);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    setFetchError(null);

    getEquipmentById(id)
      .then((data) => {
        setEquipment(data);
        setPhotoIndex(0);
        if (!data.is_available_for_rent && data.is_available_for_purchase) {
          setRequestType('Purchase');
        } else {
          setRequestType('Rental');
        }
        setLoading(false);

        // Fetch similar equipment in Bellary
        getSimilarEquipment(data.id)
          .then(setSimilarEquipment)
          .catch(() => {});
      })
      .catch((err) => {
        console.error(err);
        setFetchError(`Could not load details for equipment ID #${id}.`);
        setLoading(false);
      });
  }, [id]);

  useEffect(() => {
    if (!equipment) return;
    setAvailabilityLoading(true);
    setAvailabilityError(null);
    getEquipmentAvailability(equipment.id)
      .then((availability) => setBookedDates(availability.booked_dates))
      .catch((err: Error) => setAvailabilityError(err.message))
      .finally(() => setAvailabilityLoading(false));
  }, [equipment]);

  useEffect(() => {
    if (!equipment || !user || !['renter', 'farmer'].includes(user.role)) {
      setActiveUserBookings([]);
      setUserBookingsError(null);
      return;
    }

    let cancelled = false;
    setUserBookingsError(null);
    getEnquiries(user.id, 'renter')
      .then((bookings) => {
        if (cancelled) return;
        setActiveUserBookings(bookings.filter((booking) =>
          booking.equipment_id === equipment.id &&
          booking.request_type === 'Rental' &&
          ['Pending', 'Proposed', 'Accepted', 'Confirmed', 'Dispatched'].includes(booking.status)
        ));
      })
      .catch((error: Error) => {
        console.error('Could not load renter booking history:', error);
        if (!cancelled) {
          setUserBookingsError('Your existing bookings could not be checked. Please review My Bookings before submitting another request.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [equipment?.id, user?.id, user?.role]);

  useEffect(() => {
    if (!equipment) return;
    setSeasonalRatesError(null);
    getPublicSeasonalRates(equipment.id)
      .then(setSeasonalRates)
      .catch((err: Error) => setSeasonalRatesError(err.message));
  }, [equipment]);

  const getConflictingRentalDate = () => {
    if (!startDate || !rentalDays) return null;
    const start = new Date(`${startDate}T00:00:00`);
    const bookedDateSet = new Set(bookedDates);
    for (let offset = 0; offset < rentalDays; offset += 1) {
      const current = new Date(start);
      current.setDate(start.getDate() + offset);
      const dateString = [
        current.getFullYear(),
        String(current.getMonth() + 1).padStart(2, '0'),
        String(current.getDate()).padStart(2, '0')
      ].join('-');
      if (bookedDateSet.has(dateString)) return dateString;
    }
    return null;
  };

  const getOverlappingUserBooking = () => {
    if (!startDate || !rentalDays) return null;
    const selectedStart = Date.parse(`${startDate}T00:00:00Z`);
    const selectedEnd = selectedStart + (rentalDays - 1) * 24 * 60 * 60 * 1000;

    return activeUserBookings.find((booking) => {
      const bookingStartDate = booking.proposed_start_date || booking.start_date;
      const bookingDays = booking.proposed_rental_days ?? booking.rental_days ?? 1;
      if (!bookingStartDate) return false;
      const bookingStart = Date.parse(`${bookingStartDate.slice(0, 10)}T00:00:00Z`);
      if (Number.isNaN(bookingStart)) return false;
      const bookingEnd = bookingStart + (bookingDays - 1) * 24 * 60 * 60 * 1000;
      return bookingStart <= selectedEnd && bookingEnd >= selectedStart;
    }) || null;
  };

  const formatBookingDates = (booking: EnquiryResponse) => {
    const bookingStartDate = booking.proposed_start_date || booking.start_date;
    if (!bookingStartDate) return 'dates not set';
    const start = bookingStartDate.slice(0, 10);
    const days = booking.proposed_rental_days ?? booking.rental_days ?? 1;
    const end = new Date(`${start}T00:00:00`);
    end.setDate(end.getDate() + days - 1);
    const formatDate = (date: Date) => date.toLocaleDateString('en-IN');
    return days > 1 ? `${formatDate(new Date(`${start}T00:00:00`))} – ${formatDate(end)} (${days} days)` : formatDate(end);
  };

  const formatPrice = (val?: number) => {
    if (val === undefined || val === null) return '0';
    return new Intl.NumberFormat('en-IN', {
      maximumFractionDigits: 0
    }).format(val);
  };

  const calculateEstimate = () => {
    if (!equipment) return 0;
    const deliveryCharge = (requestType === 'Rental' && deliveryMode === 'delivery' && distanceInfo)
      ? distanceInfo.estimated_delivery_fee
      : 0;
    if (requestType === 'Rental') {
      const start = new Date(`${startDate}T00:00:00`);
      const days = rentalDays > 0 ? rentalDays : 1;
      const rentalCost = Number.isNaN(start.getTime())
        ? (equipment.rental_price_per_day || 0) * days
        : Array.from({ length: days }, (_, offset) => {
            const rentalDate = new Date(start);
            rentalDate.setDate(start.getDate() + offset);
            const dateKey = [
              rentalDate.getFullYear(),
              String(rentalDate.getMonth() + 1).padStart(2, '0'),
              String(rentalDate.getDate()).padStart(2, '0')
            ].join('-');
            const seasonalRate = seasonalRates.find(
              (rate) => rate.start_date <= dateKey && dateKey <= rate.end_date
            );
            return seasonalRate?.daily_price ?? equipment.rental_price_per_day;
          }).reduce((sum, dailyRate) => sum + dailyRate, 0);
      return rentalCost + deliveryCharge;
    }
    return equipment.purchase_price || 0;
  };

  const galleryPhotos = equipment
    ? [equipment.image_url, ...(equipment.photos || [])].filter((photo, index, photos) =>
        Boolean(photo) && photos.indexOf(photo) === index
      )
    : [];
  const ownerVerificationStatus = equipment?.owner_verification_status || 'not_submitted';

  useEffect(() => {
    const query = new URLSearchParams(location.search);
    if (!user || !equipment || query.get('resumeBooking') !== '1') return;

    const draft = readPendingBookingDraft();
    if (!draft || draft.equipmentId !== equipment.id) {
      clearPendingBookingDraft();
      navigate(`/equipment/${equipment.id}`, { replace: true });
      return;
    }

    setRequestType(draft.requestType);
    setCustomerName(draft.customerName);
    setPhone(draft.phone);
    setVillage(draft.village);
    setStartDate(draft.startDate);
    setRentalDays(draft.rentalDays);
    setDeliveryMode(draft.deliveryMode);
    setBookingDraftNotice('Your booking details are ready. Review availability and submit to confirm your request.');
    clearPendingBookingDraft();
    navigate(`/equipment/${equipment.id}`, { replace: true });
  }, [user?.id, equipment?.id, location.search, navigate]);

  const handleEnquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!equipment) return;
    if (!user) {
      try {
        savePendingBookingDraft({
          equipmentId: equipment.id,
          requestType,
          customerName: customerName.trim(),
          phone: phone.trim(),
          village,
          startDate,
          rentalDays: Number(rentalDays),
          deliveryMode
        });
        navigate('/login?continueBooking=1');
      } catch (err) {
        console.error(err);
        setSubmitError('Could not save your booking details. Please try again.');
      }
      return;
    }

    if (user?.role === 'lender' && requestType === 'Rental') {
      setSubmitError('Lender accounts cannot submit rental requests. Sign in with a renter account to rent equipment.');
      return;
    }

    if (!customerName.trim()) {
      setSubmitError('Please enter your full name.');
      return;
    }

    if (!phone.trim()) {
      setSubmitError('Please enter a valid phone number.');
      return;
    }

    const digitsOnly = phone.replace(/\D/g, '');
    if (digitsOnly.length < 7) {
      setSubmitError('Phone number must contain at least 7 digits.');
      return;
    }

    if (requestType === 'Rental') {
      if (!startDate) {
        setSubmitError('Please select a starting date for the rental.');
        return;
      }
      if (!rentalDays || rentalDays < 1) {
        setSubmitError('Rental duration must be at least 1 day.');
        return;
      }
      if (availabilityLoading || availabilityError) {
        setSubmitError('Rental availability could not be verified. Please try again.');
        return;
      }
      const conflictingDate = getConflictingRentalDate();
      if (userBookingsError) {
        setSubmitError(userBookingsError);
        return;
      }
      if (getOverlappingUserBooking()) {
        setSubmitError('Your existing booking overlaps these dates. Please choose another rental period or review My Bookings.');
        return;
      }
      if (conflictingDate) {
        setSubmitError(`${conflictingDate} is unavailable. Please choose another rental period.`);
        return;
      }
    }

    try {
      setSubmitting(true);
      const res = await submitEnquiry({
        equipment_id: equipment.id,
        user_id: user?.id,
        request_type: requestType,
        customer_name: customerName.trim(),
        phone: phone.trim(),
        village: village || equipment.village,
        start_date: requestType === 'Rental' ? startDate : undefined,
        rental_days: requestType === 'Rental' ? Number(rentalDays) : undefined
      });

      setEnquirySuccess(res);
      clearPendingBookingDraft();
      setSubmitting(false);
    } catch (err: any) {
      console.error(err);
      setSubmitError(err.message || 'Failed to submit enquiry. Please check your backend connection.');
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="section-container page-loading">
        <div className="loading-spinner"></div>
        <p>Loading Bellary machinery specifications...</p>
      </div>
    );
  }

  if (fetchError || !equipment) {
    return (
      <div className="section-container page-error">
        <div className="alert alert-danger">
          <AlertCircle size={24} />
          <div>
            <h3>Equipment Not Found</h3>
            <p>{fetchError || 'The requested machinery could not be found.'}</p>
          </div>
        </div>
        <Link to="/equipment" className="btn btn-primary mt-4">
          <ChevronLeft size={16} />
          <span>Return to Bellary Equipment Catalogue</span>
        </Link>
      </div>
    );
  }

  const todayStr = new Date().toISOString().split('T')[0];

  return (
    <div className="equipment-details-page">
      {/* Breadcrumb Bar */}
      <div className="breadcrumb-wrapper">
        <div className="section-container">
          <nav className="breadcrumbs" aria-label="Breadcrumb">
            <Link to="/">Home</Link>
            <span className="separator">/</span>
            <Link to="/equipment">Equipment</Link>
            <span className="separator">/</span>
            <Link to={`/equipment?village=${encodeURIComponent(equipment.village)}`}>
              {equipment.village} Hub
            </Link>
            <span className="separator">/</span>
            <span className="current">{equipment.name}</span>
          </nav>
        </div>
      </div>

      <div className="section-container details-container">
        <div className="details-layout">
          {/* Main Content Column */}
          <div className="details-main-col">
            {/* Image Gallery Showcase with SVG Fallback */}
            <div className="details-image-card">
              <EquipmentImage
                src={galleryPhotos[photoIndex] || equipment.image_url}
                alt={equipment.name}
                category={equipment.category}
                equipmentSubtype={equipment.equipment_subtype || equipment.tractor_type}
                tractorType={equipment.tractor_type}
                village={equipment.village}
                units={equipment.units_available}
                className="details-image"
              />
              {galleryPhotos.length > 1 && (
                <div className="equipment-photo-thumbnails" aria-label="Equipment photographs">
                  {galleryPhotos.map((photo, index) => (
                    <button
                      type="button"
                      key={photo}
                      className={`equipment-photo-thumbnail ${photoIndex === index ? 'is-selected' : ''}`}
                      onClick={() => setPhotoIndex(index)}
                      aria-label={`Show equipment photo ${index + 1}`}
                      aria-pressed={photoIndex === index}
                    >
                      <img src={photo} alt="" />
                    </button>
                  ))}
                </div>
              )}
              <div className="details-category-tag">{equipment.category}</div>
              <div className="details-units-tag">
                <Layers size={14} />
                <span>{equipment.units_available} Units Available in {equipment.village}</span>
              </div>
            </div>

            {/* Equipment Header Info */}
            <div className="details-header-card">
              <div className="header-top-row">
                <span className="badge badge-emerald">{equipment.category}</span>
                {(equipment.equipment_subtype || equipment.tractor_type) && (
                  <span className="badge badge-tractor-type">
                    {equipment.category.toLowerCase() === 'tractor' ? <Tractor size={13} /> : <Layers size={13} />}
                    <span>Type: {equipment.equipment_subtype || equipment.tractor_type}</span>
                  </span>
                )}
                <div className="header-badges">
                  {equipment.is_available_for_rent && user?.role !== 'lender' && (
                    <span className="badge badge-rent">Available for Rent</span>
                  )}
                  {equipment.is_available_for_purchase && user?.role !== 'lender' && (
                    <span className="badge badge-buy">Available for Purchase</span>
                  )}
                </div>
              </div>

              <h1 className="equipment-main-title">{equipment.name}</h1>

              <div className="details-location">
                <MapPin size={18} className="text-emerald" />
                <strong className="text-slate-800">{equipment.village} Hub</strong>
                <span className="text-slate-500">({equipment.distance_from_bellary})</span>
                <span className="loc-sep">•</span>
                <span>{equipment.location}</span>
              </div>

              {equipment.suitable_crops && (
                <div className="crops-highlight-banner">
                  <Sprout size={18} className="text-emerald" />
                  <div>
                    <strong>Suitable for Bellary Crops:</strong> {equipment.suitable_crops}
                  </div>
                </div>
              )}

              <div className="details-description">
                <h3 className="section-subheading">About this Machinery</h3>
                <p>{equipment.description}</p>
              </div>
            </div>

            {/* Technical Specifications */}
            {equipment.specifications && Object.keys(equipment.specifications).length > 0 && (
              <div className="specs-card">
                <h3 className="section-subheading">Technical Specifications & Field Readiness</h3>
                <div className="specs-grid">
                  {Object.entries(equipment.specifications).map(([key, value]) => (
                    <div key={key} className="spec-row">
                      <span className="spec-name">{key}</span>
                      <span className="spec-value">{value}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Verified Farmer Reviews & Experience */}
            <EquipmentReviews equipmentId={equipment.id} equipmentName={equipment.name} />

            {/* Similar Equipment in Bellary Region */}
            {similarEquipment.length > 0 && (
              <div className="similar-equipment-section">
                <div className="similar-header">
                  <h3 className="section-subheading">
                    Other {equipment.category}s in Bellary District ({similarEquipment.length} Available)
                  </h3>
                  <p className="similar-sub">
                    Compare similar models in neighbouring villages if this unit is booked.
                  </p>
                </div>
                <div className="equipment-grid mt-4">
                  {similarEquipment.map(item => (
                    <EquipmentCard key={item.id} equipment={item} />
                  ))}
                </div>
              </div>
            )}

            {/* Owner & Custodian Information */}
            <div className="owner-card">
              <div className="owner-header">
                <div className="owner-avatar">
                  <UserIcon size={24} />
                </div>
                <div>
                  <h4 className="owner-name">{equipment.owner_name || 'Equipment owner'}</h4>
                  <div className={`owner-badge owner-verification-${ownerVerificationStatus}`}>
                    {ownerVerificationStatus === 'approved'
                      ? <ShieldCheck size={15} className="text-emerald" />
                      : <AlertCircle size={15} />}
                    <span>{ownerVerificationLabels[ownerVerificationStatus]}</span>
                  </div>
                </div>
              </div>

              <div className="owner-contact-row">
                <div className="contact-detail">
                  <Phone size={16} className="text-emerald" />
                  <span>{equipment.owner_phone || '+91 98450 33445'}</span>
                </div>
                <div className="contact-detail">
                  <MapPin size={16} className="text-emerald" />
                  <span>{equipment.village} Hub, Bellary</span>
                </div>
              </div>
            </div>
          </div>

          {/* Sticky Enquiry Sidebar Column */}
          <div className="details-sidebar-col">
            <div className="enquiry-card-wrapper sticky-sidebar">
              <div className="enquiry-card">
                {user?.role === 'lender' ? (
                  <div className="lender-management-card">
                    <Tractor size={32} className="text-emerald" />
                    <h3>Manage your equipment</h3>
                    <p>
                      Lender accounts manage their listings and incoming rental requests from the Lender Hub.
                      Rental and purchase requests are available to renter accounts.
                    </p>
                    <Link to="/dashboard" className="btn btn-primary btn-block">
                      Open Lender Hub
                    </Link>
                  </div>
                ) : (
                  <>
                {/* Tabs */}
                <div className="enquiry-tabs">
                  {equipment.is_available_for_rent && (
                    <button
                      type="button"
                      className={`tab-btn ${requestType === 'Rental' ? 'active' : ''}`}
                      onClick={() => {
                        setRequestType('Rental');
                        setSubmitError(null);
                      }}
                    >
                      <span>Rent Equipment</span>
                    </button>
                  )}
                  {equipment.is_available_for_purchase && (
                    <button
                      type="button"
                      className={`tab-btn ${requestType === 'Purchase' ? 'active' : ''}`}
                      onClick={() => {
                        setRequestType('Purchase');
                        setSubmitError(null);
                      }}
                    >
                      <span>Buy Machinery</span>
                    </button>
                  )}
                </div>

                {/* Price Display */}
                <div className="enquiry-price-banner">
                  <span className="banner-label">
                    {requestType === 'Rental' ? 'Daily Rental Rate in Bellary' : 'Direct Purchase Price'}
                  </span>
                  <div className="banner-price">
                    ₹{formatPrice(requestType === 'Rental' ? equipment.rental_price_per_day : equipment.purchase_price)}
                    {requestType === 'Rental' && <small> / day</small>}
                  </div>
                  <div className="units-availability-tag">
                    <Layers size={13} />
                    <span>{equipment.units_available} Units Stationed in {equipment.village}</span>
                  </div>
                </div>

                {/* Success Confirmation Modal / Banner */}
                {enquirySuccess ? (
                  <div className="enquiry-success-box">
                    <div className="success-icon-wrap">
                      <CheckCircle2 size={42} className="text-emerald" />
                    </div>
                    <h3 className="success-title">Enquiry Registered!</h3>
                    <p className="success-message">
                      Your <strong>{enquirySuccess.request_type}</strong> request for <em>{equipment.name}</em> has been sent to <strong>{equipment.owner_name}</strong> in {equipment.village}.
                    </p>
                    <div className="reference-pill">
                      #ENQ-00{enquirySuccess.id}
                    </div>

                    <div className="enquiry-summary-table">
                      <div className="summary-row">
                        <span>Farmer Name:</span>
                        <strong>{enquirySuccess.customer_name}</strong>
                      </div>
                      <div className="summary-row">
                        <span>Contact Phone:</span>
                        <strong>{enquirySuccess.phone}</strong>
                      </div>
                      <div className="summary-row">
                        <span>Dispatch Village:</span>
                        <strong>{enquirySuccess.village || equipment.village}</strong>
                      </div>
                      {enquirySuccess.request_type === 'Rental' && (
                        <>
                          <div className="summary-row">
                            <span>Start Date:</span>
                            <strong>{enquirySuccess.start_date}</strong>
                          </div>
                          <div className="summary-row">
                            <span>Rental Duration:</span>
                            <strong>{enquirySuccess.rental_days} days</strong>
                          </div>
                        </>
                      )}
                      <div className="summary-row total-row">
                        <span>Estimated Amount:</span>
                        <strong className="text-emerald">₹{formatPrice(enquirySuccess.estimated_amount)}</strong>
                      </div>
                    </div>

                    <div className="disclaimer-note">
                      <Info size={16} />
                      <p>
                        The owner/custodian ({equipment.owner_phone}) will call you directly to coordinate field inspection and trailer transport to your farm.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowGatePass(true)}
                      className="btn btn-secondary btn-block mb-2 flex items-center justify-center gap-2"
                    >
                      <FileText size={18} />
                      <span>View SmartEquip Equipment Dispatch Pass</span>
                    </button>

                    <div className="success-actions">
                      {user && (
                        <Link to="/dashboard" className="btn btn-outline btn-block">
                          View in My Bookings
                        </Link>
                      )}
                      <Link to="/equipment" className="btn btn-primary btn-block">
                        Browse More Machinery
                      </Link>
                    </div>
                  </div>
                ) : (
                  /* Enquiry Form */
                  <form onSubmit={handleEnquirySubmit} className="enquiry-form">
                    {!user && (
                      <div className="alert alert-warning form-alert" role="status">
                        Sign in or create an account to continue. Your booking details will be saved while you sign in.
                      </div>
                    )}
                    {bookingDraftNotice && (
                      <div className="alert alert-warning form-alert" role="status">
                        {bookingDraftNotice}
                      </div>
                    )}
                    {submitError && (
                      <div className="alert alert-danger form-alert">
                        <AlertCircle size={16} />
                        <span>{submitError}</span>
                      </div>
                    )}

                    <div className="form-group">
                      <label htmlFor="customerName" className="form-label">
                        Farmer Full Name <span className="req">*</span>
                      </label>
                      <div className="input-with-icon">
                        <UserIcon size={18} className="field-icon" />
                        <input
                          id="customerName"
                          type="text"
                          required
                          placeholder="e.g. Basavaraj Patil"
                          value={customerName}
                          onChange={(e) => setCustomerName(e.target.value)}
                          className="form-control"
                        />
                      </div>
                    </div>

                    <div className="form-group">
                      <label htmlFor="phone" className="form-label">
                        Mobile Phone Number <span className="req">*</span>
                      </label>
                      <div className="input-with-icon">
                        <Phone size={18} className="field-icon" />
                        <input
                          id="phone"
                          type="tel"
                          required
                          placeholder="e.g. 9448211223"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          className="form-control"
                        />
                      </div>
                    </div>

                    <div className="form-group">
                      <label htmlFor="farmerVillage" className="form-label">
                        Your Village / Farm Location
                      </label>
                      <div className="input-with-icon">
                        <MapPin size={18} className="field-icon" />
                        <input
                          id="farmerVillage"
                          type="text"
                          placeholder="e.g. Kurugodu, Siruguppa, Kampli"
                          value={village}
                          onChange={(e) => setVillage(e.target.value)}
                          className="form-control"
                        />
                      </div>
                    </div>

                    {requestType === 'Rental' && (
                      <div className="delivery-calc-box">
                        <div className="calc-route-header">
                          <Truck size={16} className="text-emerald" />
                          <span>
                            <strong>{equipment.village} Hub</strong> ➔ <strong>{village || 'Your Farm'}</strong>
                          </span>
                        </div>
                        {distanceInfo && (
                          <div className="calc-details-row">
                            <span>Road Distance: <strong>{distanceInfo.distance_km} km</strong></span>
                            <span>Est. Transit: <strong>~{distanceInfo.transit_time_mins} mins</strong></span>
                          </div>
                        )}
                        <div className="delivery-options-grid">
                          <label className={`delivery-opt-card ${deliveryMode === 'delivery' ? 'selected' : ''}`}>
                            <input
                              type="radio"
                              name="deliveryMode"
                              checked={deliveryMode === 'delivery'}
                              onChange={() => setDeliveryMode('delivery')}
                            />
                            <div>
                              <div className="opt-title">🚚 Flatbed / Trailer Delivery</div>
                              <div className="opt-desc">Delivered to your doorstep farm (₹25/km flat)</div>
                            </div>
                            <span className="opt-fee">+₹{distanceInfo?.estimated_delivery_fee || 0}</span>
                          </label>

                          <label className={`delivery-opt-card ${deliveryMode === 'self' ? 'selected' : ''}`}>
                            <input
                              type="radio"
                              name="deliveryMode"
                              checked={deliveryMode === 'self'}
                              onChange={() => setDeliveryMode('self')}
                            />
                            <div>
                              <div className="opt-title">🚜 Self Pickup by Farmer</div>
                              <div className="opt-desc">Collect implement with your own tractor</div>
                            </div>
                            <span className="opt-fee free">FREE</span>
                          </label>
                        </div>
                      </div>
                    )}

                    {requestType === 'Rental' && (
                      <>
                        {availabilityLoading ? (
                          <p className="availability-note">Checking available rental dates...</p>
                        ) : availabilityError ? (
                          <div className="alert alert-warning" role="alert">
                            Rental availability could not be verified: {availabilityError}
                          </div>
                        ) : (
                          <div className="availability-note" aria-live="polite">
                            {getOverlappingUserBooking()
                              ? `Your existing booking #${getOverlappingUserBooking()?.id} overlaps the selected dates. Choose another period.`
                              : getConflictingRentalDate()
                              ? `This rental period includes an unavailable date (${getConflictingRentalDate()}). Choose other dates.`
                              : 'Selected rental dates are available.'}
                            {bookedDates.length > 0 && (
                              <div className="availability-booked-list">
                                Unavailable dates: {bookedDates.slice(0, 8).join(', ')}
                                {bookedDates.length > 8 ? `, and ${bookedDates.length - 8} more` : ''}
                              </div>
                            )}
                          </div>
                        )}
                        {userBookingsError && (
                          <div className="alert alert-warning" role="alert">
                            {userBookingsError}
                          </div>
                        )}
                        {activeUserBookings.length > 0 && (
                          <div className="alert alert-warning" role="status">
                            <strong>
                              {getOverlappingUserBooking()
                                ? 'You already have a booking that overlaps these dates.'
                                : 'You already have an active booking for this equipment.'}
                            </strong>
                            <ul>
                              {activeUserBookings.map((booking) => (
                                <li key={booking.id}>
                                  Booking #{booking.id} — {booking.status}, {formatBookingDates(booking)}
                                  {getOverlappingUserBooking()?.id === booking.id && ' (overlaps your selected dates)'}
                                </li>
                              ))}
                            </ul>
                            <Link to="/dashboard">Review My Bookings</Link>
                          </div>
                        )}
                        <div className="form-group">
                          <label htmlFor="startDate" className="form-label">
                            Rental Start Date <span className="req">*</span>
                          </label>
                          <div className="input-with-icon">
                            <Calendar size={18} className="field-icon" />
                            <input
                              id="startDate"
                              type="date"
                              required
                              min={todayStr}
                              value={startDate}
                              onChange={(e) => setStartDate(e.target.value)}
                              className="form-control"
                            />
                          </div>
                        </div>

                        <div className="form-group">
                          <label htmlFor="rentalDays" className="form-label">
                            Rental Duration (Days) <span className="req">*</span>
                          </label>
                          <div className="days-counter-row">
                            <button
                              type="button"
                              className="counter-btn"
                              onClick={() => setRentalDays(Math.max(1, rentalDays - 1))}
                            >
                              -
                            </button>
                            <input
                              id="rentalDays"
                              type="number"
                              min="1"
                              max="365"
                              required
                              value={rentalDays}
                              onChange={(e) => setRentalDays(Math.min(365, Math.max(1, parseInt(e.target.value) || 1)))}
                              className="form-control days-input text-center"
                            />
                            <button
                              type="button"
                              className="counter-btn"
                              onClick={() => setRentalDays(Math.min(365, rentalDays + 1))}
                            >
                              +
                            </button>
                          </div>
                        </div>
                      </>
                    )}

                    {/* Live Estimated Calculation */}
                    <div className="estimate-box">
                      <div className="estimate-row">
                        <span className="estimate-label">
                          {requestType === 'Rental'
                            ? `Estimated Rental (${rentalDays} day${rentalDays > 1 ? 's' : ''}):`
                            : 'Estimated Purchase Price:'}
                        </span>
                        <span className="estimate-value">
                          ₹{formatPrice(calculateEstimate())}
                        </span>
                      </div>
                      <small className="estimate-hint">
                        {requestType === 'Rental'
                          ? seasonalRatesError
                            ? 'Could not load seasonal prices; the owner will confirm the final rental amount.'
                            : `Seasonal rates are applied to the selected dates. Delivery fees are included when selected.`
                          : 'Official equipment purchase rate'}
                      </small>
                      {seasonalRatesError && <small className="text-red-600" role="status">{seasonalRatesError}</small>}
                    </div>

                    <button
                      type="submit"
                      formNoValidate={!user}
                      disabled={submitting || (
                        (!!user && requestType === 'Rental' &&
                          (availabilityLoading || !!availabilityError || !!getConflictingRentalDate() ||
                            !!getOverlappingUserBooking() || !!userBookingsError))
                      )}
                      className="btn btn-primary btn-block btn-lg submit-btn"
                    >
                      {submitting ? (
                        <span>Submitting Request...</span>
                      ) : (
                        <>
                          <span>{user ? `Submit ${requestType} Request` : 'Sign in to continue booking'}</span>
                          <ArrowRight size={18} />
                        </>
                      )}
                    </button>

                    <p className="form-footnote">
                      <ShieldCheck size={14} className="text-emerald" />
                      <span>Direct connection with {equipment.owner_name} in {equipment.village}.</span>
                    </p>
                  </form>
                )}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {showGatePass && enquirySuccess && (
        <EquipmentDispatchPassModal
          enquiry={enquirySuccess}
          onClose={() => setShowGatePass(false)}
        />
      )}
    </div>
  );
};

export default EquipmentDetails;
