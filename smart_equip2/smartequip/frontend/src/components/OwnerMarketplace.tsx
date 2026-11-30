import React, { useEffect, useRef, useState } from 'react';
import {
  addOwnerPayment,
  addOwnerMaintenance,
  addOwnerSeasonalRate,
  deleteOwnerEquipment,
  deleteOwnerEquipmentMedia,
  deleteOwnerMaintenance,
  deleteOwnerPayment,
  deleteOwnerSeasonalRate,
  downloadOwnerDocument,
  getOwnerEquipment,
  getOwnerEquipmentMedia,
  getOwnerInsights,
  getOwnerMaintenance,
  getOwnerPayments,
  getOwnerSeasonalRates,
  getOwnerVerification,
  getPendingOwnerVerifications,
  reviewOwnerVerification,
  setOwnerEquipmentActive,
  submitOwnerVerification,
  updateOwnerEquipment,
  uploadOwnerEquipmentMedia
} from '../api';
import {
  Equipment,
  MaintenanceRecord,
  OwnerDocumentType,
  OwnerEquipmentMedia,
  OwnerInsights,
  OwnerPaymentsData,
  OwnerVerification,
  OwnerVerificationQueueItem,
  SeasonalRate
} from '../types';
import { useAuth } from '../context/AuthContext';

const documentLabels: Record<OwnerDocumentType, string> = {
  aadhaar: 'Aadhaar',
  pan: 'PAN',
  farm_registration: 'Farm registration'
};

const money = (amount: number) => `₹${amount.toLocaleString('en-IN')}`;
const todayInputValue = () => {
  const today = new Date();
  return [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, '0'),
    String(today.getDate()).padStart(2, '0')
  ].join('-');
};

export const OwnerMarketplace: React.FC = () => {
  const { user } = useAuth();
  const [listings, setListings] = useState<Equipment[]>([]);
  const [verification, setVerification] = useState<OwnerVerification | null>(null);
  const [insights, setInsights] = useState<OwnerInsights | null>(null);
  const [paymentData, setPaymentData] = useState<OwnerPaymentsData>({ payments: [], eligible_bookings: [] });
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [media, setMedia] = useState<OwnerEquipmentMedia[]>([]);
  const [rates, setRates] = useState<SeasonalRate[]>([]);
  const [maintenance, setMaintenance] = useState<MaintenanceRecord[]>([]);
  const [verificationType, setVerificationType] = useState<OwnerDocumentType>('farm_registration');
  const [verificationFile, setVerificationFile] = useState<File | null>(null);
  const [adminQueue, setAdminQueue] = useState<OwnerVerificationQueueItem[]>([]);
  const [documentUrls, setDocumentUrls] = useState<Record<number, string>>({});
  const documentUrlRefs = useRef<string[]>([]);
  const [adminNotes, setAdminNotes] = useState<Record<number, string>>({});
  const [seasonStart, setSeasonStart] = useState('');
  const [seasonEnd, setSeasonEnd] = useState('');
  const [seasonPrice, setSeasonPrice] = useState('');
  const [serviceDate, setServiceDate] = useState('');
  const [serviceDetails, setServiceDetails] = useState('');
  const [serviceCost, setServiceCost] = useState('');
  const [nextDueDate, setNextDueDate] = useState('');
  const [paymentEnquiryId, setPaymentEnquiryId] = useState<number | null>(null);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentDate, setPaymentDate] = useState(todayInputValue);
  const [paymentNote, setPaymentNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const refreshOwner = async () => {
    const [ownerListings, ownerVerification, ownerInsights, ownerPayments] = await Promise.all([
      getOwnerEquipment(),
      getOwnerVerification(),
      getOwnerInsights(),
      getOwnerPayments()
    ]);
    setListings(ownerListings);
    setVerification(ownerVerification);
    setInsights(ownerInsights);
    setPaymentData(ownerPayments);
    if (!selectedId || !ownerListings.some((listing) => listing.id === selectedId)) {
      setSelectedId(ownerListings[0]?.id ?? null);
    }
    if (
      !paymentEnquiryId
      || !ownerPayments.eligible_bookings.some((booking) => booking.enquiry_id === paymentEnquiryId)
    ) {
      setPaymentEnquiryId(ownerPayments.eligible_bookings[0]?.enquiry_id ?? null);
    }
  };

  const refreshAdminQueue = async () => {
    setAdminQueue(await getPendingOwnerVerifications());
  };

  useEffect(() => {
    if (!user) return;
    setError('');
    if (user.role === 'lender') {
      refreshOwner().catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Could not load owner marketplace.');
      });
    } else if (user.role === 'admin') {
      refreshAdminQueue().catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Could not load verification requests.');
      });
    }
  }, [user]);

  useEffect(() => {
    if (!selectedId) {
      setMedia([]);
      setRates([]);
      setMaintenance([]);
      return;
    }
    Promise.all([
      getOwnerEquipmentMedia(selectedId),
      getOwnerSeasonalRates(selectedId),
      getOwnerMaintenance(selectedId)
    ]).then(([ownerMedia, seasonalRates, maintenanceRecords]) => {
      setMedia(ownerMedia);
      setRates(seasonalRates);
      setMaintenance(maintenanceRecords);
    }).catch((err: unknown) => {
      setError(err instanceof Error ? err.message : 'Could not load equipment details.');
    });
  }, [selectedId, listings]);

  useEffect(() => () => {
    documentUrlRefs.current.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  if (!user || (user.role !== 'lender' && user.role !== 'admin')) return null;

  const runAction = async (action: () => Promise<void>, message: string) => {
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      await action();
      setSuccess(message);
      if (user.role === 'lender') await refreshOwner();
      if (user.role === 'admin') await refreshAdminQueue();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The requested action failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerificationSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!verificationFile) {
      setError('Choose a verification document first.');
      return;
    }
    await runAction(async () => {
      await submitOwnerVerification(verificationType, verificationFile);
      setVerificationFile(null);
    }, 'Verification document submitted for manual review.');
  };

  const openPrivateDocument = async (id: number, path: string) => {
    setError('');
    try {
      const url = await downloadOwnerDocument(path);
      setDocumentUrls((existing) => {
        if (existing[id]) {
          URL.revokeObjectURL(existing[id]);
          documentUrlRefs.current = documentUrlRefs.current.filter((item) => item !== existing[id]);
        }
        documentUrlRefs.current.push(url);
        return { ...existing, [id]: url };
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open the private document.');
    }
  };

  const handleReview = async (id: number, status: 'approved' | 'rejected') => {
    await runAction(
      () => reviewOwnerVerification(id, status, adminNotes[id]),
      `Owner verification ${status}.`
    );
  };

  const uploadFiles = async (files: FileList | null, kind: OwnerEquipmentMedia['kind']) => {
    if (!selectedId || !files?.length) return;
    const selectedFiles = Array.from(files);
    await runAction(async () => {
      for (const file of selectedFiles) {
        await uploadOwnerEquipmentMedia(selectedId, file, kind);
      }
      setMedia(await getOwnerEquipmentMedia(selectedId));
    }, `${selectedFiles.length} file${selectedFiles.length === 1 ? '' : 's'} uploaded.`);
  };

  const handleSeasonRate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedId) return;
    await runAction(async () => {
      await addOwnerSeasonalRate(selectedId, {
        start_date: seasonStart,
        end_date: seasonEnd,
        daily_price: Number(seasonPrice)
      });
      setSeasonStart('');
      setSeasonEnd('');
      setSeasonPrice('');
      setRates(await getOwnerSeasonalRates(selectedId));
    }, 'Seasonal rental rate added.');
  };

  const handleMaintenance = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedId) return;
    await runAction(async () => {
      await addOwnerMaintenance(selectedId, {
        service_date: serviceDate,
        details: serviceDetails,
        cost: Number(serviceCost || 0),
        next_due_date: nextDueDate || null
      });
      setServiceDate('');
      setServiceDetails('');
      setServiceCost('');
      setNextDueDate('');
      setMaintenance(await getOwnerMaintenance(selectedId));
    }, 'Maintenance record added.');
  };

  const handlePaymentSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!paymentEnquiryId) return;
    await runAction(async () => {
      await addOwnerPayment({
        enquiry_id: paymentEnquiryId,
        amount: Number(paymentAmount),
        paid_at: paymentDate,
        note: paymentNote || undefined
      });
      setPaymentAmount('');
      setPaymentDate(todayInputValue());
      setPaymentNote('');
    }, 'Payment record added.');
  };

  const handleOpenMediaDocument = async (item: OwnerEquipmentMedia) => {
    if (!item.document_url) return;
    await openPrivateDocument(item.id, item.document_url);
  };

  if (user.role === 'admin') {
    return (
      <section className="dashboard-section owner-marketplace">
        <div className="dashboard-section-header">
          <div>
            <h2 className="section-title">Owner verification review</h2>
            <p className="section-subtitle">Review private owner documents. Identity numbers are not shown or stored as text.</p>
          </div>
          <button className="btn btn-outline btn-sm" onClick={() => refreshAdminQueue().catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not refresh the verification queue.'))}>
            Refresh queue
          </button>
        </div>
        {error && <div className="owner-message owner-message-error" role="alert">{error}</div>}
        {success && <div className="owner-message owner-message-success" role="status">{success}</div>}
        {adminQueue.length === 0 ? (
          <p className="owner-empty">No owner verification requests are waiting for review.</p>
        ) : (
          <div className="owner-verification-queue">
            {adminQueue.map((item) => (
              <article className="owner-queue-card" key={item.id}>
                <div>
                  <strong>{item.owner_name}</strong>
                  <div>{item.owner_email} · {item.owner_village}</div>
                  <small>{documentLabels[item.document_type]} · submitted {new Date(item.submitted_at).toLocaleDateString()}</small>
                </div>
                {documentUrls[item.id] ? (
                  <a className="btn btn-outline btn-sm" href={documentUrls[item.id]} target="_blank" rel="noreferrer">Open document</a>
                ) : (
                  <button
                    className="btn btn-outline btn-sm"
                    onClick={() => openPrivateDocument(item.id, `/api/owner-verifications/${item.id}/document`)}
                  >
                    View private document
                  </button>
                )}
                <input
                  className="form-control owner-review-note"
                  placeholder="Optional review note"
                  value={adminNotes[item.id] || ''}
                  onChange={(event) => setAdminNotes((existing) => ({ ...existing, [item.id]: event.target.value }))}
                />
                <div className="owner-actions">
                  <button disabled={busy} className="btn btn-primary btn-sm" onClick={() => handleReview(item.id, 'approved')}>Approve</button>
                  <button disabled={busy} className="btn btn-outline btn-sm" onClick={() => handleReview(item.id, 'rejected')}>Reject</button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    );
  }

  const selectedEquipment = listings.find((listing) => listing.id === selectedId);

  return (
    <section className="dashboard-section owner-marketplace owner-marketplace-owner">
      <div className="dashboard-section-header">
        <div>
          <h2 className="section-title">Equipment owner marketplace</h2>
          <p className="section-subtitle">Manage verification, listings, seasonal pricing, records, and owner performance.</p>
        </div>
      </div>

      {error && <div className="owner-message owner-message-error" role="alert">{error}</div>}
      {success && <div className="owner-message owner-message-success" role="status">{success}</div>}

      <div className="owner-insights-grid">
        <div><strong>{insights?.total_listings ?? 0}</strong><span>Listings</span></div>
        <div><strong>{insights?.active_listings ?? 0}</strong><span>Published</span></div>
        <div><strong>{insights?.pending_bookings ?? 0}</strong><span>Pending bookings</span></div>
        <div><strong>{insights?.completed_bookings ?? 0}</strong><span>Completed bookings</span></div>
        <div><strong>{money(insights?.completed_booking_value ?? 0)}</strong><span>Estimated completed booking value</span></div>
        <div><strong>{money(insights?.recorded_earnings ?? 0)}</strong><span>Recorded payments · {insights?.payment_count ?? 0} entries</span></div>
        <div><strong>{insights?.average_rating ? `${insights.average_rating} / 5` : '—'}</strong><span>Rating · {insights?.review_count ?? 0} reviews</span></div>
        <div><strong>{insights?.fulfilment_rate ?? 0}%</strong><span>Fulfilment rate</span></div>
      </div>
      <p className="owner-disclaimer">
        Completed booking values are estimates. Recorded payments are owner-entered receipts and are not verified by a payment provider.
      </p>

      <div className="owner-payment-panel owner-resource-card">
        <div>
          <h3>Payment records</h3>
          <p>Record money received for completed bookings. Add separate entries for partial payments.</p>
        </div>
        <form className="owner-stacked-form" onSubmit={handlePaymentSubmit}>
          <label>
            Completed booking
            <select
              className="form-control"
              required
              value={paymentEnquiryId ?? ''}
              onChange={(event) => setPaymentEnquiryId(Number(event.target.value) || null)}
            >
              <option value="">Select a completed booking</option>
              {paymentData.eligible_bookings.map((booking) => (
                <option key={booking.enquiry_id} value={booking.enquiry_id}>
                  #{booking.enquiry_id} · {booking.equipment_name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Amount received (₹)
            <input
              className="form-control"
              type="number"
              min="0.01"
              step="0.01"
              required
              value={paymentAmount}
              onChange={(event) => setPaymentAmount(event.target.value)}
            />
          </label>
          <label>
            Payment date
            <input
              className="form-control"
              type="date"
              required
              value={paymentDate}
              onChange={(event) => setPaymentDate(event.target.value)}
            />
          </label>
          <label>
            Note (optional)
            <input
              className="form-control"
              maxLength={500}
              value={paymentNote}
              onChange={(event) => setPaymentNote(event.target.value)}
            />
          </label>
          <button className="btn btn-primary btn-sm" disabled={busy || !paymentEnquiryId}>
            Record payment
          </button>
        </form>
        <ul className="owner-file-list">
          {paymentData.payments.map((payment) => (
            <li key={payment.id}>
              <span>
                <strong>{money(payment.amount)}</strong> · {payment.paid_at} · {payment.equipment_name} · Booking #{payment.enquiry_id}
                {payment.note ? ` · ${payment.note}` : ''}
              </span>
              <button
                type="button"
                className="owner-remove-button"
                disabled={busy}
                onClick={() => {
                  if (window.confirm('Delete this payment record?')) {
                    void runAction(
                      () => deleteOwnerPayment(payment.id),
                      'Payment record deleted.'
                    );
                  }
                }}
              >
                Remove
              </button>
            </li>
          ))}
          {paymentData.payments.length === 0 && (
            <li className="owner-muted">No payments have been recorded yet.</li>
          )}
        </ul>
      </div>

      <div className="owner-verification-panel">
        <div>
          <h3>Owner verification</h3>
          <p>
            Status: <strong className={`owner-verification-status status-${verification?.status || 'not_submitted'}`}>
              {(verification?.status || 'not_submitted').replace('_', ' ')}
            </strong>
            {verification?.document_type ? ` · ${documentLabels[verification.document_type]}` : ''}
          </p>
          {verification?.review_note && <p className="owner-review-result">Reviewer note: {verification.review_note}</p>}
          <p className="owner-privacy-note">
            Uploaded documents are kept outside public listing storage and can only be accessed by you and administrators.
            Submit a document image or PDF (maximum 10 MB). Do not enter your ID number separately.
          </p>
        </div>
        <form onSubmit={handleVerificationSubmit} className="owner-verification-form">
          <label>
            <span className="form-label">Proof type</span>
            <select className="form-control" value={verificationType} onChange={(event) => setVerificationType(event.target.value as OwnerDocumentType)}>
              <option value="farm_registration">Farm registration</option>
              <option value="aadhaar">Aadhaar</option>
              <option value="pan">PAN</option>
            </select>
          </label>
          <label>
            <span className="form-label">Choose proof document</span>
            <input
              className="form-control"
              type="file"
              accept="application/pdf,image/jpeg,image/png"
              onChange={(event) => setVerificationFile(event.target.files?.[0] || null)}
            />
          </label>
          <button className="btn btn-primary" type="submit" disabled={busy || !verificationFile}>
            {verification?.status === 'rejected' ? 'Resubmit for review' : 'Submit for review'}
          </button>
        </form>
      </div>

      <div className="owner-listings-heading">
        <div>
          <h3>Your equipment listings</h3>
          <p>Update listing details, pause visibility, or remove a listing.</p>
        </div>
        <button className="btn btn-outline btn-sm" onClick={() => refreshOwner().catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not refresh listings.'))}>Refresh listings</button>
      </div>
      {listings.length === 0 ? (
        <p className="owner-empty">You have not added any listings yet. Use “Upload New Machinery” above to get started.</p>
      ) : (
        <div className="owner-listing-list">
          {listings.map((listing) => (
            <OwnerListingEditor
              key={listing.id}
              listing={listing}
              busy={busy}
              onAction={runAction}
              onChanged={refreshOwner}
            />
          ))}
        </div>
      )}

      {selectedEquipment && (
        <div className="owner-tools-panel">
          <div className="owner-tools-heading">
            <h3>Listing resources & records</h3>
            <select className="form-control" value={selectedId ?? ''} onChange={(event) => setSelectedId(Number(event.target.value))}>
              {listings.map((listing) => <option key={listing.id} value={listing.id}>{listing.name}</option>)}
            </select>
          </div>
          <p className="owner-selected-name">{selectedEquipment.name}</p>

          <div className="owner-resource-grid">
            <div className="owner-resource-card">
              <h4>Photos & inspection documents</h4>
              <label className="form-label">
                Add multiple listing photos
                <input
                  className="form-control"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  onChange={(event) => uploadFiles(event.target.files, 'photo')}
                />
              </label>
              <label className="form-label">
                Add private inspection documents
                <input
                  className="form-control"
                  type="file"
                  accept="application/pdf,image/jpeg,image/png"
                  multiple
                  onChange={(event) => uploadFiles(event.target.files, 'inspection')}
                />
              </label>
              <p className="owner-privacy-note">Inspection documents are private. Listing photos are visible with your public equipment listing.</p>
              <ul className="owner-file-list">
                {media.map((item) => (
                  <li key={item.id}>
                    {item.kind === 'photo' && item.url ? (
                      <a href={item.url} target="_blank" rel="noreferrer">Listing photo</a>
                    ) : documentUrls[item.id] ? (
                      <a href={documentUrls[item.id]} target="_blank" rel="noreferrer">Open inspection document</a>
                    ) : (
                      <button className="owner-link-button" onClick={() => handleOpenMediaDocument(item)}>View private inspection document</button>
                    )}
                    <button className="owner-remove-button" disabled={busy} onClick={() => runAction(
                      async () => {
                        await deleteOwnerEquipmentMedia(item.id);
                        setMedia(await getOwnerEquipmentMedia(selectedEquipment.id));
                      },
                      'Listing file deleted.'
                    )}>Remove</button>
                  </li>
                ))}
              </ul>
            </div>

            <div className="owner-resource-card">
              <h4>Seasonal rental prices</h4>
              <form className="owner-stacked-form" onSubmit={handleSeasonRate}>
                <label>From<input type="date" className="form-control" required value={seasonStart} onChange={(event) => setSeasonStart(event.target.value)} /></label>
                <label>To<input type="date" className="form-control" required value={seasonEnd} onChange={(event) => setSeasonEnd(event.target.value)} /></label>
                <label>Daily rate (₹)<input type="number" className="form-control" min="1" required value={seasonPrice} onChange={(event) => setSeasonPrice(event.target.value)} /></label>
                <button className="btn btn-primary btn-sm" disabled={busy}>Add seasonal rate</button>
              </form>
              <ul className="owner-file-list">
                {rates.map((rate) => (
                  <li key={rate.id}>
                    <span>{rate.start_date} – {rate.end_date}: {money(rate.daily_price)}/day</span>
                    <button className="owner-remove-button" disabled={busy} onClick={() => runAction(
                      async () => {
                        await deleteOwnerSeasonalRate(rate.id);
                        setRates(await getOwnerSeasonalRates(selectedEquipment.id));
                      },
                      'Seasonal rate removed.'
                    )}>Remove</button>
                  </li>
                ))}
                {rates.length === 0 && <li className="owner-muted">No custom rates. The standard listing rate applies.</li>}
              </ul>
            </div>

            <div className="owner-resource-card">
              <h4>Maintenance history</h4>
              <form className="owner-stacked-form" onSubmit={handleMaintenance}>
                <label>Service date<input type="date" className="form-control" required value={serviceDate} onChange={(event) => setServiceDate(event.target.value)} /></label>
                <label>Work performed<input className="form-control" required maxLength={1000} value={serviceDetails} onChange={(event) => setServiceDetails(event.target.value)} placeholder="Oil change, repairs, inspection…" /></label>
                <label>Cost (₹)<input type="number" className="form-control" min="0" value={serviceCost} onChange={(event) => setServiceCost(event.target.value)} /></label>
                <label>Next service due<input type="date" className="form-control" value={nextDueDate} onChange={(event) => setNextDueDate(event.target.value)} /></label>
                <button className="btn btn-primary btn-sm" disabled={busy}>Add maintenance record</button>
              </form>
              <ul className="owner-file-list">
                {maintenance.map((record) => (
                  <li key={record.id}>
                    <span>
                      <strong>{record.service_date}</strong> · {record.details}
                      {record.cost > 0 ? ` · ${money(record.cost)}` : ''}
                      {record.next_due_date ? ` · Next due ${record.next_due_date}` : ''}
                    </span>
                    <button className="owner-remove-button" disabled={busy} onClick={() => runAction(
                      async () => {
                        await deleteOwnerMaintenance(record.id);
                        setMaintenance(await getOwnerMaintenance(selectedEquipment.id));
                      },
                      'Maintenance record removed.'
                    )}>Remove</button>
                  </li>
                ))}
                {maintenance.length === 0 && <li className="owner-muted">No maintenance records yet.</li>}
              </ul>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

interface OwnerListingEditorProps {
  listing: Equipment;
  busy: boolean;
  onAction: (action: () => Promise<void>, message: string) => Promise<void>;
  onChanged: () => Promise<void>;
}

const OwnerListingEditor: React.FC<OwnerListingEditorProps> = ({ listing, busy, onAction, onChanged }) => {
  const [name, setName] = useState(listing.name);
  const [description, setDescription] = useState(listing.description);
  const [village, setVillage] = useState(listing.village);
  const [rentalPrice, setRentalPrice] = useState(String(listing.rental_price_per_day));
  const [purchasePrice, setPurchasePrice] = useState(String(listing.purchase_price));
  const [units, setUnits] = useState(String(listing.units_available));
  const [crops, setCrops] = useState(listing.suitable_crops || '');

  useEffect(() => {
    setName(listing.name);
    setDescription(listing.description);
    setVillage(listing.village);
    setRentalPrice(String(listing.rental_price_per_day));
    setPurchasePrice(String(listing.purchase_price));
    setUnits(String(listing.units_available));
    setCrops(listing.suitable_crops || '');
  }, [listing]);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    await onAction(async () => {
      await updateOwnerEquipment(listing.id, {
        name,
        description,
        village,
        rental_price_per_day: Number(rentalPrice),
        purchase_price: Number(purchasePrice),
        units_available: Number(units),
        suitable_crops: crops
      });
      await onChanged();
    }, 'Listing details updated.');
  };

  const toggleActive = async () => {
    await onAction(async () => {
      await setOwnerEquipmentActive(listing.id, !listing.is_active);
      await onChanged();
    }, listing.is_active ? 'Listing paused.' : 'Listing published.');
  };

  const remove = async () => {
    if (!window.confirm(`Delete “${listing.name}” from your listings?`)) return;
    await onAction(async () => {
      await deleteOwnerEquipment(listing.id);
      await onChanged();
    }, 'Listing deleted.');
  };

  return (
    <details className="owner-listing-card">
      <summary>
        <span><strong>{listing.name}</strong><small>{listing.category} · {listing.village}</small></span>
        <span className={`owner-listing-state ${listing.is_active ? 'is-active' : 'is-paused'}`}>
          {listing.is_active ? 'Published' : 'Paused'}
        </span>
      </summary>
      <form className="owner-edit-form" onSubmit={save}>
        <label>Name<input className="form-control" required minLength={3} value={name} onChange={(event) => setName(event.target.value)} /></label>
        <label>Village<input className="form-control" required value={village} onChange={(event) => setVillage(event.target.value)} /></label>
        <label>Rental per day (₹)<input className="form-control" type="number" min="1" required value={rentalPrice} onChange={(event) => setRentalPrice(event.target.value)} /></label>
        <label>Purchase price (₹)<input className="form-control" type="number" min="1" required value={purchasePrice} onChange={(event) => setPurchasePrice(event.target.value)} /></label>
        <label>Units available<input className="form-control" type="number" min="1" required value={units} onChange={(event) => setUnits(event.target.value)} /></label>
        <label>Suitable crops<input className="form-control" value={crops} onChange={(event) => setCrops(event.target.value)} /></label>
        <label className="owner-edit-description">Description<textarea className="form-control" rows={3} required minLength={10} value={description} onChange={(event) => setDescription(event.target.value)} /></label>
        <div className="owner-actions owner-edit-actions">
          <button className="btn btn-primary btn-sm" disabled={busy}>Save changes</button>
          <button className="btn btn-outline btn-sm" type="button" disabled={busy} onClick={toggleActive}>
            {listing.is_active ? 'Pause listing' : 'Publish listing'}
          </button>
          <button className="btn btn-outline btn-sm owner-delete-button" type="button" disabled={busy} onClick={remove}>Delete listing</button>
        </div>
      </form>
    </details>
  );
};

export default OwnerMarketplace;
