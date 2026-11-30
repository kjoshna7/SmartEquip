import { EquipmentDispatchPassModal } from '../components/EquipmentDispatchPassModal';
import { FileText } from 'lucide-react';
import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  Tractor,
  Layers,
  CheckCircle2,
  Clock,
  PlusCircle,
  MapPin,
  Phone,
  Calendar,
  AlertCircle,
  RotateCcw,
  User as UserIcon,
  ShieldCheck,
  Camera,
  Upload,
  Image as ImageIcon,
  Check,
  X,
  Truck,
  MessageSquare,
  CalendarDays,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  getEnquiries,
  getOwnerEquipment,
  createEquipmentListing,
  updateEnquiryStatus,
  uploadMachineryImage,
  getEquipmentAvailability,
  updateEquipmentAvailability,
  updateBookingWorkflow,
  getCategories
} from '../api';
import { BookingWorkflowAction, EnquiryResponse, Equipment, EquipmentAvailability } from '../types';
import EquipmentCard from '../components/EquipmentCard';
import OwnerMarketplace from '../components/OwnerMarketplace';
import ComplaintSubmission from '../components/ComplaintSubmission';
import { CATEGORIES, CATEGORY_SUBTYPES, getDefaultEquipmentImage, VILLAGES } from '../data/equipment';

const toDateInputValue = (value: Date) => [
  value.getFullYear(),
  String(value.getMonth() + 1).padStart(2, '0'),
  String(value.getDate()).padStart(2, '0')
].join('-');

export const Dashboard: React.FC = () => {
  const { user } = useAuth();
  const [enquiries, setEnquiries] = useState<EnquiryResponse[]>([]);
  const [myEquipment, setMyEquipment] = useState<Equipment[]>([]);
  const [loading, setLoading] = useState(true);

  // Add Equipment Modal for Lender
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newEquipName, setNewEquipName] = useState('');
  const [newEquipCategory, setNewEquipCategory] = useState('Tractor');
  const [availableCategories, setAvailableCategories] = useState(
    CATEGORIES.filter((category) => category !== 'All')
  );
  const [newEquipSubtype, setNewEquipSubtype] = useState('4WD Heavy Plowing (4x4)');
  const [newEquipDesc, setNewEquipDesc] = useState('');
  const [newEquipVillage, setNewEquipVillage] = useState(user?.village || 'Siruguppa');
  const [newEquipRent, setNewEquipRent] = useState(1400);
  const [newEquipPurchase, setNewEquipPurchase] = useState(750000);
  const [newEquipUnits, setNewEquipUnits] = useState(1);
  const [newEquipCrops, setNewEquipCrops] = useState('Cotton, Paddy, Chilli');
  const [newEquipHP, setNewEquipHP] = useState('50 HP');
  const [newEquipDrive, setNewEquipDrive] = useState('4WD');

  // Camera & Image Upload state
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  // Acceptance Decision Modal
  const [selectedEnquiry, setSelectedEnquiry] = useState<EnquiryResponse | null>(null);
  const [viewPassEnquiry, setViewPassEnquiry] = useState<EnquiryResponse | null>(null);
  const [serviceDispatchNote, setServiceDispatchNote] = useState('');
  const [proposalEnquiry, setProposalEnquiry] = useState<EnquiryResponse | null>(null);
  const [proposalStartDate, setProposalStartDate] = useState('');
  const [proposalRentalDays, setProposalRentalDays] = useState(1);
  const [proposalNote, setProposalNote] = useState('');
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [workflowError, setWorkflowError] = useState<string | null>(null);
  const [availabilityEquipmentId, setAvailabilityEquipmentId] = useState<number | null>(null);
  const [availabilityBookedDates, setAvailabilityBookedDates] = useState<string[]>([]);
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [availabilityError, setAvailabilityError] = useState<string | null>(null);
  const [availabilityStartDate, setAvailabilityStartDate] = useState(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return toDateInputValue(tomorrow);
  });
  const [availabilityEndDate, setAvailabilityEndDate] = useState(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return toDateInputValue(tomorrow);
  });
  const [availabilityMonth, setAvailabilityMonth] = useState(() => {
    const today = new Date();
    return new Date(today.getFullYear(), today.getMonth(), 1);
  });

  const loadData = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [enqs, ownedEquip] = await Promise.all([
        getEnquiries(user.id, user.role, user.role === 'lender' ? user.id : undefined),
        user.role === 'lender' ? getOwnerEquipment() : Promise.resolve([])
      ]);
      setEnquiries(enqs);

      if (user.role === 'lender') {
        setMyEquipment(ownedEquip);
      }
    } catch (e) {
      console.error('Failed to load dashboard data:', e);
    } finally {
      setLoading(false);
    }
  };

  const loadEquipmentAvailability = async (equipmentId: number) => {
    setAvailabilityEquipmentId(equipmentId);
    setAvailabilityLoading(true);
    setAvailabilityError(null);
    try {
      const availability: EquipmentAvailability = await getEquipmentAvailability(equipmentId);
      setAvailabilityBookedDates(availability.booked_dates);
    } catch (err) {
      setAvailabilityError(err instanceof Error ? err.message : 'Failed to load availability.');
    } finally {
      setAvailabilityLoading(false);
    }
  };

  const handleAvailabilityChange = async (status: 'booked' | 'available') => {
    if (!user || !availabilityEquipmentId || !availabilityStartDate || !availabilityEndDate) return;
    setAvailabilityLoading(true);
    setAvailabilityError(null);
    try {
      const availability = await updateEquipmentAvailability(
        availabilityEquipmentId,
        user.id,
        availabilityStartDate,
        availabilityEndDate,
        status
      );
      setAvailabilityBookedDates(availability.booked_dates);
      setActionSuccess(status === 'booked'
        ? 'Selected dates are now marked booked.'
        : 'Selected dates are now marked available.');
      setTimeout(() => setActionSuccess(null), 4000);
    } catch (err) {
      setAvailabilityError(err instanceof Error ? err.message : 'Failed to update availability.');
    } finally {
      setAvailabilityLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [user]);

  useEffect(() => {
    getCategories()
      .then((categories) => {
        if (categories.length) {
          setAvailableCategories(categories);
          setNewEquipCategory((current) => categories.includes(current) ? current : categories[0]);
        }
      })
      .catch((error: unknown) => console.error('Could not load active equipment categories:', error));
  }, []);

  useEffect(() => {
    if (user?.role !== 'lender' || availabilityEquipmentId !== null) return;
    const ownedEquipment = myEquipment.find((equipment) => equipment.owner_id === user.id);
    if (ownedEquipment) loadEquipmentAvailability(ownedEquipment.id);
  }, [myEquipment, user, availabilityEquipmentId]);

  // Sync default subtype when category changes
  useEffect(() => {
    const subtypes = CATEGORY_SUBTYPES[newEquipCategory];
    if (subtypes && subtypes.length > 1) {
      setNewEquipSubtype(subtypes[1]); // pick first real subtype
    } else if (!subtypes) {
      setNewEquipSubtype('Standard Model');
    }
  }, [newEquipCategory]);

  // Clean up camera on unmount
  useEffect(() => {
    return () => {
      if (cameraStream) {
        cameraStream.getTracks().forEach((track) => track.stop());
      }
    };
  }, [cameraStream]);

  // Start WebCam
  const handleStartCamera = async () => {
    try {
      setIsCameraActive(true);
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }
      });
      setCameraStream(stream);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
      }
    } catch (err) {
      console.error('Camera access error:', err);
      alert('Could not access device camera. Please upload an image file instead.');
      setIsCameraActive(false);
    }
  };

  // Capture Snapshot from WebCam
  const handleCaptureSnapshot = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
      setImagePreview(dataUrl);
      setImageFile(null); // base64 will be uploaded
    }
    // Stop camera
    if (cameraStream) {
      cameraStream.getTracks().forEach((track) => track.stop());
      setCameraStream(null);
    }
    setIsCameraActive(false);
  };

  // Close Camera without capturing
  const handleStopCamera = () => {
    if (cameraStream) {
      cameraStream.getTracks().forEach((track) => track.stop());
      setCameraStream(null);
    }
    setIsCameraActive(false);
  };

  // Handle Device File Change
  const handleDeviceFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setImageFile(file);
      const reader = new FileReader();
      reader.onload = (event) => {
        setImagePreview(event.target?.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  // Submit New Equipment Listing
  const handleLenderAddEquipment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    setUploadingImage(true);
    let finalImageUrl = getDefaultEquipmentImage(newEquipCategory);

    try {
      // 1. Upload image if provided
      if (imageFile) {
        finalImageUrl = await uploadMachineryImage(imageFile);
      } else if (imagePreview && imagePreview.startsWith('data:image')) {
        finalImageUrl = await uploadMachineryImage(imagePreview);
      }

      // 2. Create listing
      await createEquipmentListing(
        {
          name: newEquipName.trim(),
          category: newEquipCategory,
          equipment_subtype: newEquipSubtype,
          description: newEquipDesc.trim(),
          village: newEquipVillage,
          rental_price_per_day: Number(newEquipRent),
          purchase_price: Number(newEquipPurchase),
          units_available: Number(newEquipUnits),
          suitable_crops: newEquipCrops,
          image_url: finalImageUrl,
          specifications: {
            Subtype: newEquipSubtype,
            'Horsepower': newEquipHP,
            'Drive Mode': newEquipDrive,
            'Stationed Hub': `${newEquipVillage} Hub`
          },
          owner_name: user.name,
          owner_phone: user.phone
        }
      );

      setActionSuccess('Machinery successfully published! Farmers in Bellary can now view and request rental.');
      setIsAddModalOpen(false);
      setImagePreview(null);
      setImageFile(null);
      setNewEquipName('');
      setNewEquipDesc('');
      loadData();
      setTimeout(() => setActionSuccess(null), 5000);
    } catch (err: any) {
      alert(err.message || 'Failed to list equipment');
    } finally {
      setUploadingImage(false);
    }
  };

  // Owner Accepts Rental Request & Provides Service
  const handleConfirmAcceptance = async () => {
    if (!selectedEnquiry || !user) return;
    try {
      await updateBookingWorkflow(
        selectedEnquiry.id,
        user.id,
        user.role,
        'accept',
        { note: serviceDispatchNote.trim() || 'Service accepted by owner. Tractor will arrive on schedule.' }
      );
      setActionSuccess(`Rental request #ENQ-00${selectedEnquiry.id} accepted! Service coordination notified to farmer.`);
      setSelectedEnquiry(null);
      setServiceDispatchNote('');
      loadData();
      setTimeout(() => setActionSuccess(null), 5000);
    } catch (err: any) {
      alert(err.message || 'Failed to accept rental');
    }
  };

  const handleWorkflowAction = async (
    enquiryId: number,
    action: BookingWorkflowAction,
    note?: string
  ) => {
    if (!user) return;
    try {
      setWorkflowError(null);
      await updateBookingWorkflow(enquiryId, user.id, user.role, action, { note });
      setActionSuccess(`Booking updated: ${action.replace('_', ' ')}.`);
      loadData();
      setTimeout(() => setActionSuccess(null), 4000);
    } catch (err: any) {
      setWorkflowError(err.message || 'Booking update failed.');
    }
  };

  const handleDateProposal = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user || !proposalEnquiry) return;
    try {
      setWorkflowError(null);
      await updateBookingWorkflow(
        proposalEnquiry.id,
        user.id,
        user.role,
        'propose',
        {
          note: proposalNote.trim() || undefined,
          proposedStartDate: proposalStartDate,
          proposedRentalDays: proposalRentalDays
        }
      );
      setActionSuccess(`Alternative dates proposed for booking #ENQ-00${proposalEnquiry.id}.`);
      setProposalEnquiry(null);
      setProposalNote('');
      loadData();
    } catch (err: any) {
      setWorkflowError(err.message || 'Could not propose these dates.');
    }
  };

  if (!user) {
    return (
      <div className="section-container text-center py-16">
        <Tractor size={48} className="text-emerald mx-auto mb-4" />
        <h2 className="text-2xl font-bold mb-2">Please Sign In to Access Your Dashboard</h2>
        <p className="text-slate-600 mb-6">
          Access your Renter (Farmer) bookings or Lender (Equipment Owner) machinery management.
        </p>
        <div className="flex gap-4 justify-center">
          <Link to="/login" className="btn btn-primary">
            Sign In (ಸೈನ್ ಇನ್)
          </Link>
          <Link to="/signup" className="btn btn-outline">
            Create Account (ಸೈನ್ ಅಪ್)
          </Link>
        </div>
      </div>
    );
  }

  const isRenter = user.role === 'renter';
  const isLender = user.role === 'lender';
  const ownedEquipment = myEquipment.filter((equipment) => equipment.owner_id === user.id);
  const calendarMonthOffset = (availabilityMonth.getDay() + 6) % 7;
  const calendarDays = Array.from(
    { length: calendarMonthOffset + new Date(
      availabilityMonth.getFullYear(),
      availabilityMonth.getMonth() + 1,
      0
    ).getDate() },
    (_, index) => index < calendarMonthOffset ? null : index - calendarMonthOffset + 1
  );
  const bookedDateSet = new Set(availabilityBookedDates);
  const availabilityRangeValid = !!availabilityStartDate &&
    !!availabilityEndDate &&
    availabilityEndDate >= availabilityStartDate;

  return (
    <div className="dashboard-page">
      {/* Profile Header Banner */}
      <div className="dashboard-banner">
        <div className="section-container">
          <div className="dashboard-banner-content">
            <div className="dashboard-avatar">
              <UserIcon size={32} />
            </div>
            <div className="dashboard-user-info">
              <div className="user-role-badge-row">
                <span className={`badge ${isRenter ? 'badge-renter' : 'badge-lender'}`}>
                  {isRenter ? '👨‍🌾 Farmer / Renter (ರೈತರು)' : isLender ? '🚜 Equipment Owner / Lender (ಯಂತ್ರ ಮಾಲೀಕರು)' : 'Administrator'}
                </span>
                <span className="village-tag">📍 {user.village} Hub, Bellary</span>
                {(isRenter || isLender) && user.account_verification_status && (
                  <span className={`admin-status admin-status-${user.account_verification_status}`}>
                    Account {user.account_verification_status}
                  </span>
                )}
              </div>
              <h1 className="dashboard-greeting">
                {user.name} {user.name_kannada ? `(${user.name_kannada})` : ''}
              </h1>
              <p className="dashboard-contact">
                Phone: <strong>{user.phone}</strong> • Email: {user.email}
              </p>
              {(isRenter || isLender) && user.account_verification_status === 'rejected' && (
                <div className="alert alert-warning mt-2" role="status">
                  <AlertCircle size={16} />
                  <span>
                    Account verification needs attention: {user.account_verification_note || 'Please contact the administration team.'}
                  </span>
                </div>
              )}
            </div>

            {isLender && (
              <button
                onClick={() => setIsAddModalOpen(true)}
                className="btn btn-primary btn-add-equip shadow-md"
              >
                <PlusCircle size={18} />
                <span>Upload New Machinery (ಯಂತ್ರ ಸೇರಿಸಿ)</span>
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="section-container dashboard-main">
        {user.role === 'admin' && <OwnerMarketplace />}
        {actionSuccess && (
          <div className="alert alert-success mb-6">
            <CheckCircle2 size={18} />
            <span>{actionSuccess}</span>
          </div>
        )}
        {workflowError && (
          <div className="alert alert-danger mb-6" role="alert">
            <AlertCircle size={18} />
            <span>{workflowError}</span>
          </div>
        )}
        {(isRenter || isLender) && <ComplaintSubmission />}

        {/* ========================================================
            1. RENTER (Farmer) DASHBOARD VIEW
            ======================================================== */}
        {isRenter && (
          <div className="renter-dashboard-view">
            <div className="dashboard-section-header">
              <div>
                <h2 className="section-title">My Equipment Bookings & Requests</h2>
                <p className="section-subtitle">
                  Track status of machinery requests submitted to local owners in Bellary, Siruguppa & Kampli
                </p>
              </div>
              <Link to="/equipment" className="btn btn-outline">
                <PlusCircle size={16} />
                <span>Rent Another Machine</span>
              </Link>
            </div>

            {loading ? (
              <div className="text-center py-12">
                <div className="loading-spinner"></div>
                <p className="mt-2 text-slate-600">Loading your bookings...</p>
              </div>
            ) : enquiries.length === 0 ? (
              <div className="empty-state">
                <Tractor size={48} className="text-slate-400 mx-auto mb-3" />
                <h3>No Active Equipment Bookings</h3>
                <p>
                  You haven't requested any machinery yet. Explore 4WD tractors, paddy puddlers, and harvesters ready in Siruguppa, Kampli, and Kurugodu.
                </p>
                <Link to="/equipment" className="btn btn-primary mt-4">
                  Browse Bellary Machinery
                </Link>
              </div>
            ) : (
              <div className="enquiries-cards-grid">
                {enquiries.map((enq) => (
                  <div key={enq.id} className="user-enquiry-card">
                    <div className="enquiry-card-top">
                      <span className="ref-tag">#ENQ-00{enq.id}</span>
                      <span className={`status-tag status-${enq.status.toLowerCase().replace(/\s+/g, '-')}`}>
                        {({
                          Pending: '⏳ Awaiting owner review',
                          Proposed: '📅 Owner proposed new dates',
                          Accepted: '✅ Booking confirmed',
                          Confirmed: '✅ Booking confirmed',
                          Dispatched: '🚚 Equipment dispatched',
                          Completed: '✔ Completed',
                          Declined: 'Declined',
                          Cancelled: 'Cancelled'
                        } as Record<string, string>)[enq.status] || enq.status}
                      </span>
                    </div>

                    <h4 className="enquiry-equip-title">
                      {enq.equipment_name || `Equipment #${enq.equipment_id}`}
                    </h4>

                    <div className="enquiry-village-info">
                      <MapPin size={14} className="text-emerald" />
                      <span>Stationed at: {enq.equipment_village || enq.village || 'Bellary Hub'}</span>
                    </div>

                    <div className="enquiry-meta-grid">
                      <div className="meta-box">
                        <span className="meta-label">Request Type</span>
                        <strong className="meta-val">{enq.request_type}</strong>
                      </div>
                      {enq.request_type === 'Rental' && (
                        <>
                          <div className="meta-box">
                            <span className="meta-label">Duration</span>
                            <strong className="meta-val">{enq.rental_days || 1} Days</strong>
                          </div>
                          <div className="meta-box">
                            <span className="meta-label">Date</span>
                            <strong className="meta-val">{enq.start_date || 'Scheduled'}</strong>
                          </div>
                        </>
                      )}
                      <div className="meta-box highlight">
                        <span className="meta-label">Estimated Rate</span>
                        <strong className="meta-val text-emerald">
                          ₹{(enq.status === 'Proposed'
                            ? enq.proposed_estimated_amount ?? enq.estimated_amount
                            : enq.estimated_amount).toLocaleString('en-IN')}
                        </strong>
                      </div>
                    </div>

                    {/* OWNER SERVICE FULFILLMENT BANNER */}
                    {enq.status === 'Proposed' && (
                      <div className="booking-proposal-notice mt-3">
                        <strong>Alternative dates proposed by owner</strong>
                        <p>
                          {enq.proposed_start_date} for {enq.proposed_rental_days} day
                          {(enq.proposed_rental_days || 1) === 1 ? '' : 's'}.
                          Estimated rental: ₹{(enq.proposed_estimated_amount ?? enq.estimated_amount).toLocaleString('en-IN')}.
                        </p>
                        <div className="booking-workflow-actions">
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => handleWorkflowAction(enq.id, 'confirm_proposal')}
                          >
                            Accept proposed dates
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm text-red-600"
                            onClick={() => handleWorkflowAction(enq.id, 'decline_proposal')}
                          >
                            Decline proposal
                          </button>
                        </div>
                      </div>
                    )}

                    {(enq.status === 'Accepted' || enq.status === 'Confirmed') && (
                      <div className="owner-accepted-banner mt-3 p-3 bg-emerald-50 border border-emerald-200 rounded-lg">
                        <div className="flex items-center gap-2 text-emerald-800 font-bold text-sm mb-1">
                          <CheckCircle2 size={16} />
                          <span>Booking confirmed by owner and farmer dates.</span>
                        </div>
                        {enq.owner_name && (
                          <p className="text-xs text-slate-700">
                            <strong>Equipment Owner:</strong> {enq.owner_name}{' '}
                            {enq.owner_phone && (
                              <a href={`tel:${enq.owner_phone}`} className="text-emerald font-semibold ml-1 underline">
                                📞 Call Owner ({enq.owner_phone})
                              </a>
                            )}
                          </p>
                        )}
                        {(enq.owner_note || enq.notes) && (
                          <p className="text-xs text-slate-600 mt-1 bg-white p-2 rounded border border-emerald-100">
                            💬 <strong>Delivery / Dispatch Note:</strong> {enq.owner_note || enq.notes}
                          </p>
                        )}
                      </div>
                    )}

                    {enq.status === 'Pending' && (
                      <div className="pending-notice mt-3 p-2 bg-amber-50 border border-amber-200 rounded text-xs text-amber-800">
                        ⏳ Waiting for the equipment owner to accept, decline, or suggest different dates.
                      </div>
                    )}

                    {enq.status_note && (
                      <p className="booking-status-note">
                        <strong>Latest update:</strong> {enq.status_note}
                        {enq.status_updated_at && (
                          <span> · {new Date(enq.status_updated_at).toLocaleString()}</span>
                        )}
                      </p>
                    )}
                    {!!enq.status_history?.length && (
                      <details className="booking-history">
                        <summary>Booking updates ({enq.status_history.length})</summary>
                        <ol>
                          {enq.status_history.map((update, index) => (
                            <li key={`${update.created_at}-${index}`}>
                              <strong>{update.status}</strong> — {update.message}
                              <span>{new Date(update.created_at).toLocaleString()}</span>
                            </li>
                          ))}
                        </ol>
                      </details>
                    )}

                    <div className="enquiry-card-footer mt-4">
                      <div className="flex items-center gap-2">
                        <span className="registered-date">
                          Requested: {new Date(enq.created_at).toLocaleDateString()}
                        </span>
                        <button
                          type="button"
                          onClick={() => setViewPassEnquiry(enq)}
                          className="btn btn-outline btn-xs flex items-center gap-1 text-slate-700"
                        >
                          <FileText size={13} />
                          <span>SmartEquip Equipment Dispatch Pass</span>
                        </button>
                      </div>
                      {(enq.status === 'Accepted' || enq.status === 'Confirmed') && (
                        <button
                          onClick={() => handleWorkflowAction(enq.id, 'complete', 'Farmer confirmed service completion.')}
                          className="btn btn-sm btn-outline text-xs"
                        >
                          Mark Completed
                        </button>
                      )}
                      {['Pending', 'Proposed', 'Accepted', 'Confirmed'].includes(enq.status) && (
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm('Cancel this booking request?')) {
                              handleWorkflowAction(enq.id, 'cancel', 'Booking cancelled by farmer.');
                            }
                          }}
                          className="btn btn-sm btn-outline text-red-600 text-xs"
                        >
                          Cancel request
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ========================================================
            2. LENDER (Equipment Owner) DASHBOARD VIEW
            ======================================================== */}
        {isLender && (
          <div className="lender-dashboard-view">
            <OwnerMarketplace />
            {/* KPI Banner */}
            <div className="lender-stats-banner">
              <div className="lender-stat-box">
                <span className="lender-stat-num">{myEquipment.length}</span>
                <span className="lender-stat-label">My Listed Machines</span>
              </div>
              <div className="lender-stat-box">
                <span className="lender-stat-num">{enquiries.length}</span>
                <span className="lender-stat-label">Farmer Requests Received</span>
              </div>
              <div className="lender-stat-box">
                <span className="lender-stat-num">
                  {enquiries.filter((e) => e.status === 'Accepted' || e.status === 'Confirmed').length}
                </span>
                <span className="lender-stat-label">Active / Scheduled Jobs</span>
              </div>
            </div>

            {/* INCOMING FARMER RENTAL REQUESTS */}
            <div className="dashboard-section mt-8">
              <div className="dashboard-section-header">
                <div>
                  <h3 className="section-title">
                    🚜 Incoming Farmer Rental Requests (ನಿಮ್ಮ ಯಂತ್ರೋಪಕರಣಗಳ ಬಾಡಿಗೆ ವಿನಂತಿಗಳು)
                  </h3>
                  <p className="section-subtitle">
                    Farmers in Bellary have requested your machinery. Accept the request to provide service & coordinate dispatch.
                  </p>
                </div>
              </div>

              {enquiries.length === 0 ? (
                <div className="empty-state py-8">
                  <Clock size={36} className="text-slate-400 mx-auto mb-2" />
                  <p>No incoming rental requests yet. Your machinery is active in the Bellary catalogue.</p>
                </div>
              ) : (
                <div className="lender-requests-table-wrap">
                  <table className="desk-table">
                    <thead>
                      <tr>
                        <th>Request ID</th>
                        <th>Farmer Contact</th>
                        <th>Requested Machinery</th>
                        <th>Duration / Dates</th>
                        <th>Total Earnings</th>
                        <th>Current Status</th>
                        <th>Owner Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {enquiries.map((enq) => (
                        <tr key={enq.id}>
                          <td>
                            <strong>#ENQ-00{enq.id}</strong>
                          </td>
                          <td>
                            <strong className="text-slate-900">{enq.customer_name}</strong>
                            <div className="text-xs text-slate-600">
                              <a href={`tel:${enq.phone}`} className="text-emerald font-semibold">
                                📞 {enq.phone}
                              </a>{' '}
                              • 📍 {enq.village || 'Bellary Farm'}
                            </div>
                          </td>
                          <td>
                            <strong>{enq.equipment_name || 'Tractor/Machinery'}</strong>
                          </td>
                          <td>
                            {enq.status === 'Proposed'
                              ? `${enq.proposed_rental_days || 1} Days (proposed)`
                              : `${enq.rental_days || 1} Days`}
                            <div className="text-xs text-slate-500">
                              {enq.status === 'Proposed'
                                ? `Proposed start: ${enq.proposed_start_date}`
                                : `Starts: ${enq.start_date || 'Prompt delivery'}`}
                            </div>
                          </td>
                          <td>
                            <strong className="text-emerald text-base">
                              ₹{(enq.status === 'Proposed'
                                ? enq.proposed_estimated_amount ?? enq.estimated_amount
                                : enq.estimated_amount).toLocaleString('en-IN')}
                            </strong>
                          </td>
                          <td>
                            <span className={`status-tag status-${enq.status.toLowerCase().replace(/\s+/g, '-')}`}>
                              {enq.status === 'Pending' ? 'Awaiting owner review'
                                : enq.status === 'Proposed' ? 'Awaiting farmer response'
                                : enq.status === 'Accepted' || enq.status === 'Confirmed' ? 'Confirmed'
                                : enq.status}
                            </span>
                            {enq.status_note && <div className="booking-table-note">{enq.status_note}</div>}
                            {!!enq.status_history?.length && (
                              <details className="booking-history booking-history-compact">
                                <summary>View updates ({enq.status_history.length})</summary>
                                <ol>
                                  {enq.status_history.map((update, index) => (
                                    <li key={`${update.created_at}-${index}`}>
                                      <strong>{update.status}</strong> — {update.message}
                                      <span>{new Date(update.created_at).toLocaleString()}</span>
                                    </li>
                                  ))}
                                </ol>
                              </details>
                            )}
                          </td>
                          <td>
                            {enq.status === 'Pending' && (
                              <div className="action-btn-group">
                                <button
                                  onClick={() => {
                                    setSelectedEnquiry(enq);
                                    setServiceDispatchNote(
                                      `Tractor driver will reach your farm in ${enq.village || 'Bellary'} with cultivator attachment.`
                                    );
                                  }}
                                  className="btn btn-sm btn-confirm"
                                >
                                  Accept request
                                </button>
                                {enq.request_type === 'Rental' && (
                                  <button
                                    onClick={() => {
                                      setProposalEnquiry(enq);
                                      setProposalStartDate(enq.start_date || toDateInputValue(new Date(Date.now() + 86400000)));
                                      setProposalRentalDays(enq.rental_days || 1);
                                    }}
                                    className="btn btn-sm btn-outline"
                                  >
                                    Propose dates
                                  </button>
                                )}
                                <button
                                  onClick={() => handleWorkflowAction(enq.id, 'decline')}
                                  className="btn btn-sm btn-outline text-red-600"
                                >
                                  Decline
                                </button>
                              </div>
                            )}

                            {enq.status === 'Proposed' && (
                              <div className="action-btn-group">
                                <span className="text-xs text-amber-700">Waiting for farmer to respond</span>
                                <button
                                  onClick={() => {
                                    setProposalEnquiry(enq);
                                    setProposalStartDate(enq.proposed_start_date || '');
                                    setProposalRentalDays(enq.proposed_rental_days || 1);
                                  }}
                                  className="btn btn-sm btn-outline"
                                >
                                  Revise proposal
                                </button>
                                <button
                                  onClick={() => handleWorkflowAction(enq.id, 'cancel', 'Owner cancelled the proposed booking.')}
                                  className="btn btn-sm btn-outline text-red-600"
                                >
                                  Cancel request
                                </button>
                              </div>
                            )}

                            {enq.status === 'Accepted' && (
                              <div className="action-btn-group">
                                <button
                                  onClick={() => handleWorkflowAction(enq.id, 'dispatch', 'Machinery is on the way to the farm.')}
                                  className="btn btn-sm btn-dispatch"
                                >
                                  Dispatch Unit
                                </button>
                                <button
                                  onClick={() => handleWorkflowAction(enq.id, 'cancel', 'Owner cancelled the booking before dispatch.')}
                                  className="btn btn-sm btn-outline text-red-600"
                                >
                                  Cancel
                                </button>
                              </div>
                            )}

                            {enq.status === 'Confirmed' && (
                              <div className="action-btn-group">
                                <button
                                  onClick={() => handleWorkflowAction(enq.id, 'dispatch', 'Machinery is on the way to the farm.')}
                                  className="btn btn-sm btn-dispatch"
                                >
                                  Dispatch Unit
                                </button>
                                <button
                                  onClick={() => handleWorkflowAction(enq.id, 'cancel', 'Owner cancelled the booking before dispatch.')}
                                  className="btn btn-sm btn-outline text-red-600"
                                >
                                  Cancel
                                </button>
                              </div>
                            )}

                            {enq.status === 'Dispatched' && (
                              <div className="action-btn-group">
                                <button
                                  onClick={() => handleWorkflowAction(enq.id, 'complete', 'Rental job completed successfully.')}
                                  className="btn btn-sm btn-outline"
                                >
                                  Mark complete
                                </button>
                              </div>
                            )}

                            {enq.status === 'Completed' && (
                              <span className="text-xs text-emerald-700 font-bold flex items-center gap-1">
                                <Check size={14} /> Service Fulfilled
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* MY LISTED EQUIPMENT SECTION */}
            <div className="dashboard-section mt-12">
              <div className="dashboard-section-header">
                <div>
                  <h3 className="section-title">My Listed Machinery ({myEquipment.length} Models)</h3>
                  <p className="section-subtitle">
                    Agricultural equipment currently live in the Bellary rental & purchase directory
                  </p>
                </div>
                <button onClick={() => setIsAddModalOpen(true)} className="btn btn-primary btn-sm">
                  <PlusCircle size={16} />
                  <span>List Another Machine</span>
                </button>
              </div>

              <div className="equipment-grid">
                {myEquipment.map((eq) => (
                  <div className="owner-listing-card" key={eq.id}>
                    <span className={`admin-status admin-status-${eq.approval_status || 'approved'}`}>
                      {(eq.approval_status || 'approved').replace(/_/g, ' ')}
                    </span>
                    {eq.approval_status === 'pending' && <small>Waiting for administrator approval before appearing publicly.</small>}
                    {eq.approval_status === 'rejected' && <small>{eq.approval_note || 'Update this listing and submit it for review again.'}</small>}
                    <EquipmentCard equipment={eq} />
                  </div>
                ))}
              </div>

              {ownedEquipment.length > 0 && (
                <section className="availability-manager" aria-labelledby="availability-heading">
                  <div className="availability-manager-heading">
                    <div>
                      <h3 id="availability-heading" className="section-title">
                        <CalendarDays size={20} /> Equipment Availability Calendar
                      </h3>
                      <p className="section-subtitle">
                        Mark dates as booked, or clear owner-marked bookings to make them available.
                        Active rental requests remain unavailable until resolved.
                      </p>
                    </div>
                    <select
                      aria-label="Select machinery for availability calendar"
                      value={availabilityEquipmentId ?? ''}
                      onChange={(event) => loadEquipmentAvailability(Number(event.target.value))}
                      className="form-control availability-equipment-select"
                    >
                      {ownedEquipment.map((equipment) => (
                        <option key={equipment.id} value={equipment.id}>{equipment.name}</option>
                      ))}
                    </select>
                  </div>

                  <div className="availability-calendar-layout">
                    <div className="availability-calendar">
                      <div className="availability-calendar-nav">
                        <button
                          type="button"
                          className="availability-month-btn"
                          aria-label="Previous month"
                          onClick={() => setAvailabilityMonth(new Date(
                            availabilityMonth.getFullYear(),
                            availabilityMonth.getMonth() - 1,
                            1
                          ))}
                        >
                          <ChevronLeft size={18} />
                        </button>
                        <strong>
                          {availabilityMonth.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}
                        </strong>
                        <button
                          type="button"
                          className="availability-month-btn"
                          aria-label="Next month"
                          onClick={() => setAvailabilityMonth(new Date(
                            availabilityMonth.getFullYear(),
                            availabilityMonth.getMonth() + 1,
                            1
                          ))}
                        >
                          <ChevronRight size={18} />
                        </button>
                      </div>
                      <div className="availability-calendar-grid availability-weekdays">
                        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => (
                          <span key={day}>{day}</span>
                        ))}
                      </div>
                      <div className="availability-calendar-grid">
                        {calendarDays.map((day, index) => {
                          if (!day) return <span key={`empty-${index}`} className="availability-day-empty" />;
                          const dateValue = toDateInputValue(new Date(
                            availabilityMonth.getFullYear(),
                            availabilityMonth.getMonth(),
                            day
                          ));
                          const isBooked = bookedDateSet.has(dateValue);
                          return (
                            <span
                              key={dateValue}
                              className={`availability-day ${isBooked ? 'is-booked' : 'is-available'}`}
                              title={`${dateValue}: ${isBooked ? 'Booked or requested' : 'Available'}`}
                            >
                              {day}
                            </span>
                          );
                        })}
                      </div>
                      <div className="availability-legend">
                        <span><i className="legend-available" /> Available</span>
                        <span><i className="legend-booked" /> Booked / requested</span>
                      </div>
                    </div>

                    <div className="availability-controls">
                      <h4>Update date range</h4>
                      <p>Select the first and last day to update. Both dates are included.</p>
                      <div className="availability-date-fields">
                        <label className="form-group">
                          <span className="form-label">From</span>
                          <input
                            type="date"
                            value={availabilityStartDate}
                            onChange={(event) => setAvailabilityStartDate(event.target.value)}
                            className="form-control"
                          />
                        </label>
                        <label className="form-group">
                          <span className="form-label">To</span>
                          <input
                            type="date"
                            min={availabilityStartDate}
                            value={availabilityEndDate}
                            onChange={(event) => setAvailabilityEndDate(event.target.value)}
                            className="form-control"
                          />
                        </label>
                      </div>
                      <div className="availability-action-buttons">
                        <button
                          type="button"
                          className="btn btn-primary"
                          disabled={availabilityLoading || !availabilityRangeValid}
                          onClick={() => handleAvailabilityChange('booked')}
                        >
                          Mark booked
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline"
                          disabled={availabilityLoading || !availabilityRangeValid}
                          onClick={() => handleAvailabilityChange('available')}
                        >
                          Mark available
                        </button>
                      </div>
                      {availabilityLoading && <p className="availability-feedback">Updating availability...</p>}
                      {availabilityError && <p className="availability-feedback error" role="alert">{availabilityError}</p>}
                    </div>
                  </div>
                </section>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ========================================================
          OWNER SERVICE ACCEPTANCE MODAL
          ======================================================== */}
      {selectedEnquiry && (
        <div className="modal-backdrop">
          <div className="modal-content decision-modal">
            <button onClick={() => setSelectedEnquiry(null)} className="modal-close-btn">
              ✕
            </button>
            <h2 className="modal-title">Accept Rental & Coordinate Service</h2>
            <p className="modal-subtitle">
              You are accepting the booking for <strong>{selectedEnquiry.customer_name}</strong> in{' '}
              <strong>{selectedEnquiry.village}</strong>.
            </p>

            <div className="enquiry-summary-box my-4 p-4 bg-slate-50 border border-slate-200 rounded-lg">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <span className="text-slate-500">Machinery:</span>
                  <div className="font-bold text-slate-800">{selectedEnquiry.equipment_name}</div>
                </div>
                <div>
                  <span className="text-slate-500">Duration:</span>
                  <div className="font-bold text-slate-800">
                    {selectedEnquiry.rental_days || 1} Days (₹{selectedEnquiry.estimated_amount.toLocaleString('en-IN')})
                  </div>
                </div>
                <div>
                  <span className="text-slate-500">Farmer Phone:</span>
                  <div className="font-bold text-slate-800">{selectedEnquiry.phone}</div>
                </div>
                <div>
                  <span className="text-slate-500">Delivery Village:</span>
                  <div className="font-bold text-slate-800">{selectedEnquiry.village}</div>
                </div>
              </div>
            </div>

            <div className="form-group mb-4">
              <label className="form-label font-bold">
                Service & Dispatch Note for Farmer (ಚಾಲಕ ಮತ್ತು ವಿತರಣಾ ವಿವರ):
              </label>
              <textarea
                rows={3}
                placeholder="Mention driver name, contact number, or expected arrival time at the farm..."
                value={serviceDispatchNote}
                onChange={(e) => setServiceDispatchNote(e.target.value)}
                className="form-control"
              />
            </div>

            <div className="modal-actions flex gap-3 justify-end">
              <button onClick={() => setSelectedEnquiry(null)} className="btn btn-outline">
                Cancel
              </button>
              <button onClick={handleConfirmAcceptance} className="btn btn-primary">
                Confirm & Provide Service (ಖಚಿತಪಡಿಸಿ)
              </button>
            </div>
          </div>
        </div>
      )}

      {proposalEnquiry && (
        <div className="modal-backdrop">
          <div className="modal-content decision-modal">
            <button type="button" onClick={() => setProposalEnquiry(null)} className="modal-close-btn">
              ✕
            </button>
            <h2 className="modal-title">Propose Alternative Rental Dates</h2>
            <p className="modal-subtitle">
              Send a date and duration suggestion to {proposalEnquiry.customer_name}. Their booking will remain pending until they respond.
            </p>
            <form onSubmit={handleDateProposal} className="auth-form">
              <div className="form-row">
                <label className="form-group flex-1">
                  <span className="form-label">Proposed start date</span>
                  <input
                    type="date"
                    required
                    min={toDateInputValue(new Date())}
                    value={proposalStartDate}
                    onChange={(event) => setProposalStartDate(event.target.value)}
                    className="form-control"
                  />
                </label>
                <label className="form-group flex-1">
                  <span className="form-label">Rental duration (days)</span>
                  <input
                    type="number"
                    required
                    min="1"
                    max="365"
                    value={proposalRentalDays}
                    onChange={(event) => setProposalRentalDays(
                      Math.min(365, Math.max(1, Number(event.target.value) || 1))
                    )}
                    className="form-control"
                  />
                </label>
              </div>
              <label className="form-group mt-4">
                <span className="form-label">Message to farmer (optional)</span>
                <textarea
                  rows={3}
                  value={proposalNote}
                  onChange={(event) => setProposalNote(event.target.value)}
                  placeholder="Explain why you are suggesting these dates."
                  className="form-control"
                />
              </label>
              <div className="modal-actions flex gap-3 justify-end mt-4">
                <button type="button" onClick={() => setProposalEnquiry(null)} className="btn btn-outline">
                  Close
                </button>
                <button type="submit" className="btn btn-primary">
                  Send date proposal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================
          UPLOAD EQUIPMENT MODAL (DEVICE FILE & CAMERA PHOTO)
          ======================================================== */}
      {isAddModalOpen && (
        <div className="modal-backdrop">
          <div className="modal-content add-equipment-modal max-w-2xl">
            <button onClick={() => setIsAddModalOpen(false)} className="modal-close-btn">
              ✕
            </button>
            <h2 className="modal-title">Upload & List Agricultural Machinery</h2>
            <p className="modal-subtitle">
              Add your tractor, harvester, tiller, or rotavator to Bellary's verified farmer network.
            </p>

            <form onSubmit={handleLenderAddEquipment} className="add-equipment-form mt-4">
              {/* IMAGE UPLOAD / CAMERA SECTION */}
              <div className="form-group image-upload-section p-4 bg-slate-50 border-2 border-dashed border-slate-300 rounded-xl mb-4">
                <label className="form-label font-bold flex items-center gap-2 mb-2">
                  <ImageIcon size={18} className="text-emerald" />
                  <span>Machinery Photograph (ಕ್ಯಾಮೆರಾ ಅಥವಾ ಗ್ಯಾಲರಿಯಿಂದ ಫೋಟೋ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ)</span>
                </label>

                {/* Live Camera View if Active */}
                {isCameraActive ? (
                  <div className="camera-live-container relative rounded-lg overflow-hidden bg-black mb-3 text-center">
                    <video ref={videoRef} autoPlay playsInline className="w-full max-h-72 object-cover mx-auto" />
                    <div className="camera-overlay-controls absolute bottom-3 left-0 right-0 flex justify-center gap-4">
                      <button
                        type="button"
                        onClick={handleCaptureSnapshot}
                        className="btn btn-primary px-6 py-2 shadow-lg flex items-center gap-2 font-bold"
                      >
                        <Camera size={18} />
                        <span>Snap Photo 📸</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleStopCamera}
                        className="btn btn-outline bg-white px-4 py-2"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : imagePreview ? (
                  <div className="image-preview-box relative rounded-lg overflow-hidden max-h-64 mb-3 border border-slate-300">
                    <img src={imagePreview} alt="Uploaded machinery" className="w-full h-56 object-cover" />
                    <button
                      type="button"
                      onClick={() => {
                        setImagePreview(null);
                        setImageFile(null);
                      }}
                      className="absolute top-2 right-2 bg-red-600 text-white rounded-full p-1.5 shadow"
                      title="Remove image"
                    >
                      <X size={16} />
                    </button>
                    <div className="absolute bottom-2 left-2 bg-black/70 text-white text-xs px-2.5 py-1 rounded">
                      ✓ Photo ready for upload
                    </div>
                  </div>
                ) : (
                  <div className="upload-buttons-row flex flex-wrap gap-3 my-2">
                    {/* Device Upload */}
                    <label className="btn btn-outline flex-1 flex items-center justify-center gap-2 cursor-pointer py-3 border-emerald-300 bg-white hover:bg-emerald-50">
                      <Upload size={18} className="text-emerald" />
                      <span>Upload from Device (ಫೈಲ್ ಆಯ್ಕೆಮಾಡಿ)</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleDeviceFileChange}
                        className="hidden"
                      />
                    </label>

                    {/* Camera Capture */}
                    <button
                      type="button"
                      onClick={handleStartCamera}
                      className="btn btn-primary flex-1 flex items-center justify-center gap-2 py-3"
                    >
                      <Camera size={18} />
                      <span>Take Photo with Camera (ಕ್ಯಾಮೆರಾ ಬಳಸಿ)</span>
                    </button>
                  </div>
                )}
                <p className="text-xs text-slate-500 mt-1">
                  Supports live phone/laptop camera capture or gallery file upload (JPG, PNG, WebP).
                </p>
              </div>

              {/* Machinery Name */}
              <div className="form-group mb-3">
                <label className="form-label">Machinery Name & Model</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Swaraj 855 FE 55HP Heavy Tiller Tractor"
                  value={newEquipName}
                  onChange={(e) => setNewEquipName(e.target.value)}
                  className="form-control"
                />
              </div>

              {/* Category & Subtype */}
              <div className="form-row mb-3">
                <div className="form-group flex-1">
                  <label className="form-label">Category</label>
                  <select
                    value={newEquipCategory}
                    onChange={(e) => setNewEquipCategory(e.target.value)}
                    className="form-control"
                  >
                    {availableCategories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group flex-1">
                  <label className="form-label">Specific Subtype (ಮಾದರಿ)</label>
                  <select
                    value={newEquipSubtype}
                    onChange={(e) => setNewEquipSubtype(e.target.value)}
                    className="form-control"
                  >
                    {(CATEGORY_SUBTYPES[newEquipCategory] || ['Standard Model'])
                      .filter((s) => !s.startsWith('All '))
                      .map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              {/* Village, HP & Drive */}
              <div className="form-row mb-3">
                <div className="form-group flex-1">
                  <label className="form-label">Stationed Village Hub</label>
                  <select
                    value={newEquipVillage}
                    onChange={(e) => setNewEquipVillage(e.target.value)}
                    className="form-control"
                  >
                    {VILLAGES.filter((v) => v !== 'All').map((v) => (
                      <option key={v} value={v}>
                        {v} Hub
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group w-32">
                  <label className="form-label">Power / HP</label>
                  <input
                    type="text"
                    placeholder="e.g. 50 HP"
                    value={newEquipHP}
                    onChange={(e) => setNewEquipHP(e.target.value)}
                    className="form-control"
                  />
                </div>

                <div className="form-group w-32">
                  <label className="form-label">Drive Mode</label>
                  <select
                    value={newEquipDrive}
                    onChange={(e) => setNewEquipDrive(e.target.value)}
                    className="form-control"
                  >
                    <option value="4WD">4WD (4x4)</option>
                    <option value="2WD">2WD</option>
                    <option value="Track">Crawler Track</option>
                  </select>
                </div>
              </div>

              {/* Pricing & Units */}
              <div className="form-row mb-3">
                <div className="form-group flex-1">
                  <label className="form-label">Daily Rental Rate (₹ / Day)</label>
                  <input
                    type="number"
                    required
                    min="100"
                    value={newEquipRent}
                    onChange={(e) => setNewEquipRent(Number(e.target.value))}
                    className="form-control"
                  />
                </div>

                <div className="form-group flex-1">
                  <label className="form-label">Purchase Price (₹)</label>
                  <input
                    type="number"
                    required
                    min="5000"
                    value={newEquipPurchase}
                    onChange={(e) => setNewEquipPurchase(Number(e.target.value))}
                    className="form-control"
                  />
                </div>

                <div className="form-group w-28">
                  <label className="form-label">Available Units</label>
                  <input
                    type="number"
                    min="1"
                    max="20"
                    value={newEquipUnits}
                    onChange={(e) => setNewEquipUnits(Number(e.target.value))}
                    className="form-control"
                  />
                </div>
              </div>

              {/* Suitable crops */}
              <div className="form-group mb-3">
                <label className="form-label">Suitable Crops in Bellary</label>
                <input
                  type="text"
                  placeholder="e.g. Paddy, Cotton, Chilli, Maize"
                  value={newEquipCrops}
                  onChange={(e) => setNewEquipCrops(e.target.value)}
                  className="form-control"
                />
              </div>

              {/* Description */}
              <div className="form-group mb-4">
                <label className="form-label">Machinery Details & Operational Condition</label>
                <textarea
                  rows={3}
                  required
                  placeholder="Describe working condition, included attachments (plow, cage wheels, cultivator), and operational instructions..."
                  value={newEquipDesc}
                  onChange={(e) => setNewEquipDesc(e.target.value)}
                  className="form-control"
                />
              </div>

              <button
                type="submit"
                disabled={uploadingImage}
                className="btn btn-primary btn-block py-3 font-bold text-base shadow-md"
              >
                {uploadingImage ? 'Uploading & Listing...' : 'Publish Machinery Listing (ಯಂತ್ರ ಪ್ರಕಟಿಸಿ)'}
              </button>
            </form>
          </div>
        </div>
      )}
      {viewPassEnquiry && (
        <EquipmentDispatchPassModal
          enquiry={viewPassEnquiry}
          onClose={() => setViewPassEnquiry(null)}
        />
      )}
    </div>
  );
};

export default Dashboard;
