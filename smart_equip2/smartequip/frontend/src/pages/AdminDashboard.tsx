import React, { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  FolderKanban,
  RefreshCw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import OwnerMarketplace from '../components/OwnerMarketplace';
import {
  createAdminCategory,
  createAdminDispute,
  createComplaint,
  getAdminCategories,
  getAdminComplaints,
  getAdminDisputes,
  getAdminListings,
  getAdminOverview,
  getAdminReports,
  getAdminUsers,
  getAdminVillageAnalytics,
  reviewAdminListing,
  setAdminAccountVerification,
  setAdminCategoryActive,
  setAdminUserActive,
  updateAdminComplaint,
  updateAdminDispute,
} from '../api';
import {
  AdminCategory,
  AdminComplaint,
  AdminDispute,
  AdminListing,
  AdminOverview,
  AdminReport,
  AdminUser,
  AdminVillageDemand,
} from '../types';

type AdminTab = 'overview' | 'accounts' | 'listings' | 'complaints' | 'disputes' | 'categories' | 'reports';
type AccountVerificationFilter = 'all' | 'pending' | 'verified' | 'rejected';
type AccountAccessFilter = 'all' | 'active' | 'blocked';
type ListingApprovalFilter = 'all' | 'pending' | 'approved' | 'rejected';

const TABS: Array<{ id: AdminTab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'accounts', label: 'Accounts' },
  { id: 'listings', label: 'Listings' },
  { id: 'complaints', label: 'Complaints' },
  { id: 'disputes', label: 'Disputes' },
  { id: 'categories', label: 'Categories' },
  { id: 'reports', label: 'Reports & demand' },
];

const money = (amount: number) => new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
}).format(amount || 0);

const formatDate = (value?: string | null) => value
  ? new Date(value).toLocaleDateString()
  : '—';

export const AdminDashboard: React.FC = () => {
  const { user } = useAuth();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [listings, setListings] = useState<AdminListing[]>([]);
  const [complaints, setComplaints] = useState<AdminComplaint[]>([]);
  const [disputes, setDisputes] = useState<AdminDispute[]>([]);
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [villageDemand, setVillageDemand] = useState<AdminVillageDemand[]>([]);
  const [report, setReport] = useState<AdminReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [verificationDrafts, setVerificationDrafts] = useState<Record<number, string>>({});
  const [verificationNotes, setVerificationNotes] = useState<Record<number, string>>({});
  const [listingNotes, setListingNotes] = useState<Record<number, string>>({});
  const [complaintStatuses, setComplaintStatuses] = useState<Record<number, AdminComplaint['status']>>({});
  const [complaintNotes, setComplaintNotes] = useState<Record<number, string>>({});
  const [disputeStatuses, setDisputeStatuses] = useState<Record<number, AdminDispute['status']>>({});
  const [disputeNotes, setDisputeNotes] = useState<Record<number, string>>({});

  const [categoryName, setCategoryName] = useState('');
  const [complaintSubject, setComplaintSubject] = useState('');
  const [complaintDescription, setComplaintDescription] = useState('');
  const [complaintEquipmentId, setComplaintEquipmentId] = useState('');
  const [complaintEnquiryId, setComplaintEnquiryId] = useState('');
  const [disputeEnquiryId, setDisputeEnquiryId] = useState('');
  const [disputeSummary, setDisputeSummary] = useState('');
  const [reportStartDate, setReportStartDate] = useState('');
  const [reportEndDate, setReportEndDate] = useState('');
  const [accountSearch, setAccountSearch] = useState('');
  const [accountVerificationFilter, setAccountVerificationFilter] = useState<AccountVerificationFilter>('all');
  const [accountAccessFilter, setAccountAccessFilter] = useState<AccountAccessFilter>('all');
  const [listingSearch, setListingSearch] = useState('');
  const [listingApprovalFilter, setListingApprovalFilter] = useState<ListingApprovalFilter>('all');

  const loadData = useCallback(async (startDate?: string, endDate?: string) => {
    setLoading(true);
    setError(null);
    try {
      const [
        nextOverview,
        nextUsers,
        nextListings,
        nextComplaints,
        nextDisputes,
        nextCategories,
        nextVillageDemand,
        nextReport,
      ] = await Promise.all([
        getAdminOverview(),
        getAdminUsers(),
        getAdminListings(),
        getAdminComplaints(),
        getAdminDisputes(),
        getAdminCategories(),
        getAdminVillageAnalytics(),
        getAdminReports(startDate, endDate),
      ]);
      setOverview(nextOverview);
      setUsers(nextUsers);
      setListings(nextListings);
      setComplaints(nextComplaints);
      setDisputes(nextDisputes);
      setCategories(nextCategories);
      setVillageDemand(nextVillageDemand);
      setReport(nextReport);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not load administration data.');
    } finally {
      setLoading(false);
    }
  }, []);

  const filteredUsers = useMemo(() => {
    const query = accountSearch.trim().toLowerCase();
    return users.filter((account) => {
      const isVerifiable = account.role === 'renter' || account.role === 'lender';
      const matchesSearch = !query || [
        account.name,
        account.email,
        account.phone,
        account.village,
        account.role
      ].some((value) => value.toLowerCase().includes(query));
      const matchesVerification = accountVerificationFilter === 'all' || (
        isVerifiable && account.account_verification_status === accountVerificationFilter
      );
      const matchesAccess = accountAccessFilter === 'all' ||
        account.is_active === (accountAccessFilter === 'active');
      return matchesSearch && matchesVerification && matchesAccess;
    });
  }, [users, accountSearch, accountVerificationFilter, accountAccessFilter]);

  const filteredListings = useMemo(() => {
    const query = listingSearch.trim().toLowerCase();
    return listings.filter((listing) => {
      const matchesSearch = !query || [
        listing.name,
        listing.category,
        listing.village,
        listing.owner_name || '',
        listing.owner_email || ''
      ].some((value) => value.toLowerCase().includes(query));
      const matchesApproval = listingApprovalFilter === 'all' ||
        listing.approval_status === listingApprovalFilter;
      return matchesSearch && matchesApproval;
    });
  }, [listings, listingSearch, listingApprovalFilter]);
  const showListingDecisionColumn = listingApprovalFilter === 'all' || listingApprovalFilter === 'pending';

  useEffect(() => {
    if (user?.role === 'admin') void loadData();
  }, [loadData, user]);

  const runAction = async (action: () => Promise<unknown>, message: string) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await action();
      await loadData(reportStartDate || undefined, reportEndDate || undefined);
      setNotice(message);
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'The requested action failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleComplaintSubmit = async (event: FormEvent) => {
    event.preventDefault();
    await runAction(async () => {
      await createComplaint({
        subject: complaintSubject.trim(),
        description: complaintDescription.trim(),
        equipment_id: complaintEquipmentId ? Number(complaintEquipmentId) : undefined,
        enquiry_id: complaintEnquiryId ? Number(complaintEnquiryId) : undefined,
      });
      setComplaintSubject('');
      setComplaintDescription('');
      setComplaintEquipmentId('');
      setComplaintEnquiryId('');
    }, 'Complaint logged.');
  };

  const handleDisputeSubmit = async (event: FormEvent) => {
    event.preventDefault();
    await runAction(async () => {
      await createAdminDispute({
        enquiry_id: Number(disputeEnquiryId),
        summary: disputeSummary.trim(),
      });
      setDisputeEnquiryId('');
      setDisputeSummary('');
    }, 'Dispute opened.');
  };

  const handleCategorySubmit = async (event: FormEvent) => {
    event.preventDefault();
    await runAction(async () => {
      await createAdminCategory(categoryName.trim());
      setCategoryName('');
    }, 'Equipment category added.');
  };

  const applyReportDates = async (event: FormEvent) => {
    event.preventDefault();
    await loadData(reportStartDate || undefined, reportEndDate || undefined);
  };

  if (!user || user.role !== 'admin') {
    return (
      <section className="section-container admin-access-required">
        <ShieldCheck size={42} />
        <h1>Administrator access required</h1>
        <p>Sign in with an administrator account to manage SmartEquip operations.</p>
        <Link to="/login?role=admin" className="btn btn-primary">Administrator sign in</Link>
      </section>
    );
  }

  return (
    <div className="admin-page">
      <header className="admin-banner">
        <div className="section-container admin-banner-content">
          <div>
            <span className="badge badge-emerald">Front Desk & Administration</span>
            <h1>Operations control centre</h1>
            <p>Review accounts and listings, resolve reports, and understand rental demand across villages.</p>
          </div>
          <button className="btn btn-outline" onClick={() => void loadData(reportStartDate || undefined, reportEndDate || undefined)} disabled={loading}>
            <RefreshCw size={16} className={loading ? 'admin-spin' : ''} />
            Refresh data
          </button>
        </div>
      </header>

      <div className="section-container admin-content">
        {error && <div className="admin-alert admin-alert-error" role="alert">{error}</div>}
        {notice && <div className="admin-alert admin-alert-success" role="status">{notice}</div>}

        <nav className="admin-tabs" aria-label="Administration sections">
          {TABS.map((item) => (
            <button
              key={item.id}
              className={tab === item.id ? 'active' : ''}
              onClick={() => setTab(item.id)}
              type="button"
            >
              {item.label}
            </button>
          ))}
        </nav>

        {loading && !overview ? (
          <div className="admin-loading"><span className="loading-spinner" /> Loading administration data…</div>
        ) : (
          <>
            {tab === 'overview' && (
              <section className="admin-section">
                <div className="admin-kpis">
                  <Kpi icon={<Users />} label="Farmer & owner accounts" value={overview?.total_users ?? 0} />
                  <Kpi icon={<ShieldCheck />} label="Accounts awaiting review" value={overview?.pending_accounts ?? 0} />
                  <Kpi icon={<ClipboardCheck />} label="Listings awaiting approval" value={overview?.pending_listings ?? 0} />
                  <Kpi icon={<AlertTriangle />} label="Open complaints / disputes" value={(overview?.open_complaints ?? 0) + (overview?.open_disputes ?? 0)} />
                </div>
                <div className="admin-panel">
                  <div className="admin-panel-heading">
                    <div><h2>Village-wise demand</h2><p>Booking requests grouped by the farmer’s village.</p></div>
                    <BarChart3 size={22} />
                  </div>
                  <VillageDemandTable rows={villageDemand} />
                </div>
                <div className="admin-shortcuts">
                  <button onClick={() => setTab('accounts')}>Review accounts <strong>{overview?.pending_accounts ?? 0}</strong></button>
                  <button onClick={() => setTab('listings')}>Approve listings <strong>{overview?.pending_listings ?? 0}</strong></button>
                  <button onClick={() => setTab('disputes')}>Resolve disputes <strong>{overview?.open_disputes ?? 0}</strong></button>
                </div>
              </section>
            )}

            {tab === 'accounts' && (
              <section className="admin-section">
                <div className="admin-panel">
                  <div className="admin-panel-heading">
                    <div><h2>Farmer and owner accounts</h2><p>Verify user-submitted accounts and block or reactivate access.</p></div>
                    <Users size={22} />
                  </div>
                  <div className="admin-filter-bar">
                    <label>
                      Search accounts
                      <input
                        type="search"
                        value={accountSearch}
                        onChange={(event) => setAccountSearch(event.target.value)}
                        placeholder="Name, email, phone, village, or role"
                      />
                    </label>
                    <label>
                      Verification
                      <select
                        value={accountVerificationFilter}
                        onChange={(event) => setAccountVerificationFilter(event.target.value as AccountVerificationFilter)}
                      >
                        <option value="all">All statuses</option>
                        <option value="pending">Pending</option>
                        <option value="verified">Verified</option>
                        <option value="rejected">Rejected</option>
                      </select>
                    </label>
                    <label>
                      Access
                      <select
                        value={accountAccessFilter}
                        onChange={(event) => setAccountAccessFilter(event.target.value as AccountAccessFilter)}
                      >
                        <option value="all">All access</option>
                        <option value="active">Active</option>
                        <option value="blocked">Blocked</option>
                      </select>
                    </label>
                    <span className="admin-filter-count" aria-live="polite">
                      Showing {filteredUsers.length} of {users.length} accounts
                    </span>
                  </div>
                  <div className="admin-table-scroll">
                    <table className="admin-table">
                      <thead><tr><th>User</th><th>Role / village</th><th>Account verification</th><th>Owner documents</th><th>Access</th></tr></thead>
                      <tbody>
                        {filteredUsers.map((account) => (
                          <tr key={account.id}>
                            <td><strong>{account.name}</strong><small>{account.email} · {account.phone}</small></td>
                            <td>{account.role}<small>{account.village}</small></td>
                            <td>
                              {account.role === 'renter' || account.role === 'lender' ? (
                                <div className="admin-inline-controls">
                                  <select
                                    value={verificationDrafts[account.id] ?? account.account_verification_status}
                                    onChange={(event) => setVerificationDrafts((value) => ({ ...value, [account.id]: event.target.value }))}
                                    aria-label={`Verification status for ${account.name}`}
                                  >
                                    <option value="pending">Pending</option>
                                    <option value="verified">Verified</option>
                                    <option value="rejected">Rejected</option>
                                  </select>
                                  <input
                                    value={verificationNotes[account.id] ?? ''}
                                    onChange={(event) => setVerificationNotes((value) => ({ ...value, [account.id]: event.target.value }))}
                                    placeholder="Review note (required to reject)"
                                    aria-label={`Verification note for ${account.name}`}
                                  />
                                  {(verificationDrafts[account.id] ?? account.account_verification_status) === 'rejected' &&
                                    !verificationNotes[account.id]?.trim() && (
                                      <small>A reason is required to reject this account.</small>
                                    )}
                                  <button
                                    className="btn btn-sm btn-primary"
                                    disabled={busy || (
                                      (verificationDrafts[account.id] ?? account.account_verification_status) === 'rejected' &&
                                      !verificationNotes[account.id]?.trim()
                                    )}
                                    onClick={() => void runAction(
                                      () => setAdminAccountVerification(
                                        account.id,
                                        (verificationDrafts[account.id] ?? account.account_verification_status) as 'pending' | 'verified' | 'rejected',
                                        verificationNotes[account.id]
                                      ),
                                      'Account verification updated.'
                                    )}
                                  >Save</button>
                                </div>
                              ) : <StatusBadge value={account.account_verification_status} />}
                              {account.account_verification_note && <small>{account.account_verification_note}</small>}
                            </td>
                            <td>{account.role === 'lender' ? <StatusBadge value={account.owner_document_status || 'not_submitted'} /> : '—'}</td>
                            <td>
                              {account.id === user.id ? (
                                <span className="admin-protected-account">Current admin — protected</span>
                              ) : (
                                <button
                                  className={`btn btn-sm ${account.is_active ? 'btn-outline' : 'btn-primary'}`}
                                  disabled={busy}
                                  onClick={() => void runAction(
                                    () => setAdminUserActive(account.id, !account.is_active),
                                    account.is_active ? 'Account blocked.' : 'Account reactivated.'
                                  )}
                                >{account.is_active ? 'Block' : 'Reactivate'}</button>
                              )}
                            </td>
                          </tr>
                        ))}
                        {filteredUsers.length === 0 && <EmptyRow columns={5} text="No accounts match these filters." />}
                      </tbody>
                    </table>
                  </div>
                </div>
                <div className="admin-panel">
                  <OwnerMarketplace />
                </div>
              </section>
            )}

            {tab === 'listings' && (
              <section className="admin-panel">
                <div className="admin-panel-heading">
                  <div><h2>Listing approval queue</h2><p>Approval is required before a listing appears in search or accepts bookings.</p></div>
                  <ClipboardCheck size={22} />
                </div>
                <div className="admin-filter-bar">
                  <label>
                    Search listings
                    <input
                      type="search"
                      value={listingSearch}
                      onChange={(event) => setListingSearch(event.target.value)}
                      placeholder="Equipment, category, owner, or village"
                    />
                  </label>
                  <label>
                    Review status
                    <select
                      value={listingApprovalFilter}
                      onChange={(event) => setListingApprovalFilter(event.target.value as ListingApprovalFilter)}
                    >
                      <option value="all">All statuses</option>
                      <option value="pending">Pending</option>
                      <option value="approved">Approved</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </label>
                  <span className="admin-filter-count" aria-live="polite">
                    Showing {filteredListings.length} of {listings.length} listings
                  </span>
                </div>
                <div className="admin-table-scroll">
                  <table className="admin-table">
                    <thead><tr>
                      <th>Equipment</th>
                      <th>Owner</th>
                      <th>Village / rates</th>
                      <th>Review status</th>
                      {showListingDecisionColumn && <th>Decision</th>}
                    </tr></thead>
                    <tbody>
                      {filteredListings.map((listing) => (
                        <tr key={listing.id}>
                          <td><strong>{listing.name}</strong><small>{listing.category} · Submitted {formatDate(listing.created_at)}</small></td>
                          <td>{listing.owner_name || 'Unassigned'}<small>{listing.owner_email || ''}</small></td>
                          <td>{listing.village}<small>{money(listing.rental_price_per_day)} / day · Purchase {money(listing.purchase_price)}</small></td>
                          <td><StatusBadge value={listing.approval_status} />{listing.approval_note && <small>{listing.approval_note}</small>}</td>
                          {showListingDecisionColumn && (
                            <td>
                              {listing.approval_status === 'pending' ? (
                                <>
                                  <input
                                    className="admin-review-note"
                                    value={listingNotes[listing.id] ?? ''}
                                    onChange={(event) => setListingNotes((value) => ({ ...value, [listing.id]: event.target.value }))}
                                    placeholder="Review note (required to reject)"
                                    aria-label={`Review note for listing ${listing.id}`}
                                  />
                                  {!listingNotes[listing.id]?.trim() && (
                                    <small>A reason is required to reject this listing.</small>
                                  )}
                                  <div className="admin-row-actions">
                                    <button className="btn btn-sm btn-primary" disabled={busy} onClick={() => void runAction(
                                      () => reviewAdminListing(listing.id, 'approved', listingNotes[listing.id]),
                                      'Listing approved and published.'
                                    )}>Approve</button>
                                    <button className="btn btn-sm btn-outline" disabled={busy || !listingNotes[listing.id]?.trim()} onClick={() => void runAction(
                                      () => reviewAdminListing(listing.id, 'rejected', listingNotes[listing.id]),
                                      'Listing rejected and hidden.'
                                    )}>Reject</button>
                                  </div>
                                </>
                              ) : (
                                <span>No action needed</span>
                              )}
                            </td>
                          )}
                        </tr>
                      ))}
                      {filteredListings.length === 0 && (
                        <EmptyRow
                          columns={showListingDecisionColumn ? 5 : 4}
                          text="No listings match these filters."
                        />
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {tab === 'complaints' && (
              <section className="admin-section">
                <div className="admin-panel">
                  <div className="admin-panel-heading"><div><h2>Log a complaint</h2><p>Attach the report to a listing or booking when possible.</p></div><AlertTriangle size={22} /></div>
                  <form className="admin-form-grid" onSubmit={(event) => void handleComplaintSubmit(event)}>
                    <label>Subject<input required minLength={3} maxLength={160} value={complaintSubject} onChange={(event) => setComplaintSubject(event.target.value)} /></label>
                    <label>Listing ID (optional)<input type="number" min="1" value={complaintEquipmentId} onChange={(event) => setComplaintEquipmentId(event.target.value)} /></label>
                    <label>Booking ID (optional)<input type="number" min="1" value={complaintEnquiryId} onChange={(event) => setComplaintEnquiryId(event.target.value)} /></label>
                    <label className="admin-form-wide">Details<textarea required minLength={10} maxLength={4000} value={complaintDescription} onChange={(event) => setComplaintDescription(event.target.value)} /></label>
                    <button className="btn btn-primary" disabled={busy}>Record complaint</button>
                  </form>
                </div>
                <div className="admin-panel">
                  <div className="admin-panel-heading"><div><h2>Complaint case management</h2><p>Track open reports, investigation notes and outcomes.</p></div></div>
                  <div className="admin-case-list">
                    {complaints.map((complaint) => (
                      <article className="admin-case" key={complaint.id}>
                        <div className="admin-case-heading">
                          <div><h3>#{complaint.id} · {complaint.subject}</h3><p>{complaint.reporter_name || 'Unknown reporter'} · {complaint.reporter_email || ''} · {formatDate(complaint.created_at)}</p></div>
                          <StatusBadge value={complaint.status} />
                        </div>
                        <p>{complaint.description}</p>
                        <small>
                          {complaint.equipment_name ? `Listing: ${complaint.equipment_name} (#${complaint.equipment_id})` : ''}
                          {complaint.enquiry_id ? ` · Booking #${complaint.enquiry_id}` : ''}
                        </small>
                        <div className="admin-case-controls">
                          <select
                            value={complaintStatuses[complaint.id] ?? complaint.status}
                            onChange={(event) => setComplaintStatuses((value) => ({ ...value, [complaint.id]: event.target.value as AdminComplaint['status'] }))}
                            aria-label={`Status for complaint ${complaint.id}`}
                          >
                            <option value="open">Open</option><option value="under_review">Under review</option>
                            <option value="resolved">Resolved</option><option value="dismissed">Dismissed</option>
                          </select>
                          <input
                            value={complaintNotes[complaint.id] ?? complaint.resolution_note ?? ''}
                            onChange={(event) => setComplaintNotes((value) => ({ ...value, [complaint.id]: event.target.value }))}
                            placeholder="Investigation / resolution note"
                            aria-label={`Resolution note for complaint ${complaint.id}`}
                          />
                          <button className="btn btn-sm btn-primary" disabled={busy} onClick={() => void runAction(
                            () => updateAdminComplaint(
                              complaint.id,
                              complaintStatuses[complaint.id] ?? complaint.status,
                              complaintNotes[complaint.id] ?? complaint.resolution_note ?? undefined
                            ),
                            'Complaint updated.'
                          )}>Save case</button>
                        </div>
                      </article>
                    ))}
                    {complaints.length === 0 && <p className="admin-empty">No complaints have been reported.</p>}
                  </div>
                </div>
              </section>
            )}

            {tab === 'disputes' && (
              <section className="admin-section">
                <div className="admin-panel">
                  <div className="admin-panel-heading"><div><h2>Open a booking dispute</h2><p>Use the booking ID from the Front Desk queue to start a case.</p></div><AlertTriangle size={22} /></div>
                  <form className="admin-form-grid" onSubmit={(event) => void handleDisputeSubmit(event)}>
                    <label>Booking ID<input required type="number" min="1" value={disputeEnquiryId} onChange={(event) => setDisputeEnquiryId(event.target.value)} /></label>
                    <label className="admin-form-wide">Dispute summary<textarea required minLength={10} maxLength={4000} value={disputeSummary} onChange={(event) => setDisputeSummary(event.target.value)} /></label>
                    <button className="btn btn-primary" disabled={busy}>Open dispute</button>
                  </form>
                </div>
                <div className="admin-panel">
                  <div className="admin-panel-heading"><div><h2>Dispute resolution dashboard</h2><p>Review both booking parties and record the final outcome.</p></div></div>
                  <div className="admin-case-list">
                    {disputes.map((dispute) => (
                      <article className="admin-case" key={dispute.id}>
                        <div className="admin-case-heading">
                          <div><h3>Case #{dispute.id} · Booking #{dispute.enquiry_id}</h3><p>{dispute.customer_name} ↔ {dispute.owner_name || 'Equipment owner'} · {dispute.village || 'Village not supplied'}</p></div>
                          <StatusBadge value={dispute.status} />
                        </div>
                        <p>{dispute.summary}</p>
                        <small>{dispute.equipment_name} · Booking status: {dispute.booking_status} · Opened {formatDate(dispute.created_at)}</small>
                        <div className="admin-case-controls">
                          <select
                            value={disputeStatuses[dispute.id] ?? dispute.status}
                            onChange={(event) => setDisputeStatuses((value) => ({ ...value, [dispute.id]: event.target.value as AdminDispute['status'] }))}
                            aria-label={`Status for dispute ${dispute.id}`}
                          >
                            <option value="open">Open</option><option value="under_review">Under review</option>
                            <option value="resolved">Resolved</option><option value="closed">Closed</option>
                          </select>
                          <input
                            value={disputeNotes[dispute.id] ?? dispute.resolution_note ?? ''}
                            onChange={(event) => setDisputeNotes((value) => ({ ...value, [dispute.id]: event.target.value }))}
                            placeholder="Resolution note (required to resolve/close)"
                            aria-label={`Resolution note for dispute ${dispute.id}`}
                          />
                          <button className="btn btn-sm btn-primary" disabled={busy} onClick={() => void runAction(
                            () => updateAdminDispute(
                              dispute.id,
                              disputeStatuses[dispute.id] ?? dispute.status,
                              disputeNotes[dispute.id] ?? dispute.resolution_note ?? undefined
                            ),
                            'Dispute status updated.'
                          )}>Save outcome</button>
                        </div>
                      </article>
                    ))}
                    {disputes.length === 0 && <p className="admin-empty">No disputes have been opened.</p>}
                  </div>
                </div>
              </section>
            )}

            {tab === 'categories' && (
              <section className="admin-panel">
                <div className="admin-panel-heading"><div><h2>Equipment category management</h2><p>Inactive categories remain on historical listings but cannot be selected for new listings.</p></div><FolderKanban size={22} /></div>
                <form className="admin-add-category" onSubmit={(event) => void handleCategorySubmit(event)}>
                  <label htmlFor="admin-category-name">New category</label>
                  <input id="admin-category-name" required minLength={2} maxLength={80} value={categoryName} onChange={(event) => setCategoryName(event.target.value)} placeholder="e.g. Grain thresher" />
                  <button className="btn btn-primary" disabled={busy}>Add category</button>
                </form>
                <div className="admin-table-scroll">
                  <table className="admin-table">
                    <thead><tr><th>Category</th><th>Listings</th><th>Created</th><th>Status</th><th>Action</th></tr></thead>
                    <tbody>
                      {categories.map((category) => (
                        <tr key={category.id}>
                          <td><strong>{category.name}</strong></td>
                          <td>{category.listing_count}</td>
                          <td>{formatDate(category.created_at)}</td>
                          <td><StatusBadge value={category.is_active ? 'active' : 'inactive'} /></td>
                          <td><button className={`btn btn-sm ${category.is_active ? 'btn-outline' : 'btn-primary'}`} disabled={busy} onClick={() => void runAction(
                            () => setAdminCategoryActive(category.id, !category.is_active),
                            category.is_active ? 'Category deactivated.' : 'Category reactivated.'
                          )}>{category.is_active ? 'Deactivate' : 'Reactivate'}</button></td>
                        </tr>
                      ))}
                      {categories.length === 0 && <EmptyRow columns={5} text="No categories are configured." />}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {tab === 'reports' && (
              <section className="admin-section">
                <div className="admin-panel">
                  <div className="admin-panel-heading"><div><h2>Revenue and rental reports</h2><p>Owner-entered payment records are reported revenue, not independently reconciled payments.</p></div><BarChart3 size={22} /></div>
                  <form className="admin-report-filters" onSubmit={(event) => void applyReportDates(event)}>
                    <label>From<input type="date" value={reportStartDate} onChange={(event) => setReportStartDate(event.target.value)} /></label>
                    <label>To<input type="date" value={reportEndDate} onChange={(event) => setReportEndDate(event.target.value)} /></label>
                    <button className="btn btn-primary" disabled={loading}>Apply dates</button>
                    <button type="button" className="btn btn-outline" onClick={() => { setReportStartDate(''); setReportEndDate(''); void loadData(); }}>Clear</button>
                  </form>
                  <div className="admin-report-summary">
                    <div><span>Reported revenue</span><strong>{money(report?.reported_revenue ?? 0)}</strong><small>{report?.payment_records ?? 0} owner-recorded payments</small></div>
                    <div><span>Rental requests</span><strong>{report?.booking_summary.find((row) => row.request_type === 'Rental')?.request_count ?? 0}</strong><small>Completed: {report?.booking_summary.find((row) => row.request_type === 'Rental')?.completed_count ?? 0}</small></div>
                    <div><span>Rental estimated value</span><strong>{money(report?.booking_summary.find((row) => row.request_type === 'Rental')?.estimated_value ?? 0)}</strong><small>Based on submitted rental requests</small></div>
                  </div>
                  <div className="admin-table-scroll">
                    <table className="admin-table">
                      <thead><tr><th>Request type</th><th>Requests</th><th>Completed</th><th>Estimated value</th></tr></thead>
                      <tbody>
                        {report?.booking_summary.map((row) => (
                          <tr key={row.request_type}><td>{row.request_type}</td><td>{row.request_count}</td><td>{row.completed_count}</td><td>{money(row.estimated_value)}</td></tr>
                        ))}
                        {!report?.booking_summary.length && <EmptyRow columns={4} text="No bookings in this date range." />}
                      </tbody>
                    </table>
                  </div>
                </div>
                <div className="admin-panel">
                  <div className="admin-panel-heading"><div><h2>Village-wise demand analytics</h2><p>Demand estimates use requested booking values and are not confirmed sales.</p></div></div>
                  <VillageDemandTable rows={report?.village_demand ?? villageDemand} />
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
};

const Kpi: React.FC<{ icon: React.ReactNode; label: string; value: number }> = ({ icon, label, value }) => (
  <div className="admin-kpi">
    <span className="admin-kpi-icon">{icon}</span>
    <span className="admin-kpi-value">{value}</span>
    <span className="admin-kpi-label">{label}</span>
  </div>
);

const StatusBadge: React.FC<{ value: string }> = ({ value }) => (
  <span className={`admin-status admin-status-${value.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}>
    {value.replace(/_/g, ' ')}
  </span>
);

const EmptyRow: React.FC<{ columns: number; text: string }> = ({ columns, text }) => (
  <tr><td className="admin-empty-cell" colSpan={columns}>{text}</td></tr>
);

const VillageDemandTable: React.FC<{ rows: AdminVillageDemand[] }> = ({ rows }) => {
  const maxRequests = Math.max(1, ...rows.map((row) => row.requests));
  if (!rows.length) return <p className="admin-empty">No village booking requests yet.</p>;
  return (
    <div className="admin-village-list">
      {rows.map((row) => (
        <div className="admin-village-row" key={row.village}>
          <div className="admin-village-label">
            <strong>{row.village}</strong>
            <span>{row.requests} requests · {row.rental_requests} rentals · {row.completed_requests} completed</span>
          </div>
          <div className="admin-village-track"><span style={{ width: `${Math.max(4, row.requests / maxRequests * 100)}%` }} /></div>
          <strong>{money(row.estimated_demand)}</strong>
        </div>
      ))}
    </div>
  );
};

export default AdminDashboard;
