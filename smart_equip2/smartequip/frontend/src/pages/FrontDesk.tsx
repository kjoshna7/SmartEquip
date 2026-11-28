import React, { useState, useEffect } from 'react';
import {
  Layers,
  CheckCircle2,
  Clock,
  Truck,
  MapPin,
  Phone,
  User,
  PlusCircle,
  Filter,
  RefreshCw,
  AlertCircle
} from 'lucide-react';
import { getFrontdeskStats, getEnquiries, updateEnquiryStatus, submitEnquiry, getEquipment } from '../api';
import { FrontdeskStats, EnquiryResponse, Equipment } from '../types';

export const FrontDesk: React.FC = () => {
  const [stats, setStats] = useState<FrontdeskStats | null>(null);
  const [enquiries, setEnquiries] = useState<EnquiryResponse[]>([]);
  const [equipmentList, setEquipmentList] = useState<Equipment[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<string>('All');

  // Quick Booking Form state
  const [walkinEquipId, setWalkinEquipId] = useState<number>(1);
  const [walkinName, setWalkinName] = useState('');
  const [walkinPhone, setWalkinPhone] = useState('');
  const [walkinVillage, setWalkinVillage] = useState('Siruguppa');
  const [walkinDays, setWalkinDays] = useState(2);
  const [walkinSuccess, setWalkinSuccess] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [s, e, eq] = await Promise.all([
        getFrontdeskStats().catch(() => null),
        getEnquiries().catch(() => []),
        getEquipment().catch(() => [])
      ]);
      if (s) setStats(s);
      setEnquiries(e);
      setEquipmentList(eq);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleStatusChange = async (enquiryId: number, newStatus: string) => {
    try {
      await updateEnquiryStatus(enquiryId, newStatus);
      setActionMsg(`Enquiry #${enquiryId} updated to ${newStatus}`);
      loadData();
      setTimeout(() => setActionMsg(null), 3000);
    } catch (e) {
      console.error(e);
    }
  };

  const handleQuickBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!walkinName.trim() || !walkinPhone.trim()) return;

    try {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);

      await submitEnquiry({
        equipment_id: walkinEquipId,
        request_type: 'Rental',
        customer_name: walkinName.trim(),
        phone: walkinPhone.trim(),
        village: walkinVillage,
        start_date: tomorrow.toISOString().split('T')[0],
        rental_days: walkinDays,
        notes: 'Walk-in booking registered by Bellary Front Desk'
      });

      setWalkinSuccess('Farmer booking successfully created and dispatched!');
      setWalkinName('');
      setWalkinPhone('');
      loadData();
      setTimeout(() => setWalkinSuccess(null), 4000);
    } catch (err: any) {
      alert(err.message || 'Failed to submit quick booking');
    }
  };

  const filteredEnquiries = filterStatus === 'All'
    ? enquiries
    : enquiries.filter(enq => enq.status.toLowerCase() === filterStatus.toLowerCase());

  return (
    <div className="frontdesk-page">
      {/* Header */}
      <div className="frontdesk-banner">
        <div className="section-container">
          <div className="frontdesk-header-flex">
            <div>
              <span className="badge badge-emerald mb-2">Central Operations</span>
              <h1 className="frontdesk-title">
                Bellary Agri Hub • Front Desk Engineering
              </h1>
              <p className="frontdesk-subtitle">
                ಬಳ್ಳಾರಿ ಜಿಲ್ಲಾ ಕೃಷಿ ಯಂತ್ರೋಪಕರಣಗಳ ನಿಯಂತ್ರಣ ಕೇಂದ್ರ • Real-time dispatch, village equipment allocation & walk-in booking management.
              </p>
            </div>
            <button onClick={loadData} className="btn btn-outline btn-refresh" title="Refresh Live Data">
              <RefreshCw size={16} />
              <span>Refresh Desk</span>
            </button>
          </div>
        </div>
      </div>

      <div className="section-container frontdesk-content">
        {actionMsg && (
          <div className="alert alert-success mb-4">
            <CheckCircle2 size={18} />
            <span>{actionMsg}</span>
          </div>
        )}

        {/* Operational KPI Counters */}
        <div className="kpi-grid">
          <div className="kpi-card">
            <div className="kpi-icon-wrap bg-emerald-light">
              <Layers size={24} className="text-emerald" />
            </div>
            <div className="kpi-info">
              <span className="kpi-number">{stats?.total_physical_units || 54}</span>
              <span className="kpi-label">Active Machinery in Bellary</span>
            </div>
          </div>

          <div className="kpi-card">
            <div className="kpi-icon-wrap bg-blue-light">
              <MapPin size={24} className="text-blue" />
            </div>
            <div className="kpi-info">
              <span className="kpi-number">{stats?.villages_covered || 10}</span>
              <span className="kpi-label">Villages Covered</span>
            </div>
          </div>

          <div className="kpi-card">
            <div className="kpi-icon-wrap bg-amber-light">
              <Clock size={24} className="text-amber" />
            </div>
            <div className="kpi-info">
              <span className="kpi-number">{stats?.enquiries_pending || enquiries.filter(e => e.status === 'Pending').length}</span>
              <span className="kpi-label">Pending Enquiries</span>
            </div>
          </div>

          <div className="kpi-card">
            <div className="kpi-icon-wrap bg-purple-light">
              <Truck size={24} className="text-purple" />
            </div>
            <div className="kpi-info">
              <span className="kpi-number">{stats?.enquiries_confirmed || enquiries.filter(e => e.status === 'Accepted' || e.status === 'Confirmed').length}</span>
              <span className="kpi-label">Accepted / Confirmed</span>
            </div>
          </div>
        </div>

        {/* Two-Column Operations Layout */}
        <div className="frontdesk-grid">
          {/* Left Column: Live Enquiries & Dispatch Table */}
          <div className="desk-main-col">
            <div className="desk-card">
              <div className="card-header-flex">
                <div>
                  <h3 className="desk-section-title">Live Farmer Booking & Dispatch Queue</h3>
                  <span className="desk-section-sub">Manage and dispatch incoming requests from Bellary villages</span>
                </div>

                <div className="status-filter-pills">
                  {['All', 'Pending', 'Proposed', 'Accepted', 'Confirmed', 'Dispatched', 'Completed', 'Declined', 'Cancelled'].map(st => (
                    <button
                      key={st}
                      onClick={() => setFilterStatus(st)}
                      className={`status-pill-btn ${filterStatus === st ? 'active' : ''}`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              {loading ? (
                <div className="text-center py-8">
                  <div className="loading-spinner"></div>
                  <p>Loading dispatch queue...</p>
                </div>
              ) : filteredEnquiries.length === 0 ? (
                <div className="empty-table-state">
                  <Clock size={36} className="text-slate-400" />
                  <p>No enquiries found under {filterStatus} filter.</p>
                </div>
              ) : (
                <div className="table-responsive">
                  <table className="desk-table">
                    <thead>
                      <tr>
                        <th>ID</th>
                        <th>Farmer / Customer</th>
                        <th>Village Hub</th>
                        <th>Machinery</th>
                        <th>Duration</th>
                        <th>Status</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredEnquiries.map(enq => (
                        <tr key={enq.id}>
                          <td><strong>#ENQ-00{enq.id}</strong></td>
                          <td>
                            <div className="farmer-cell">
                              <span className="farmer-name">{enq.customer_name}</span>
                              <span className="farmer-phone">{enq.phone}</span>
                            </div>
                          </td>
                          <td>
                            <span className="village-badge">📍 {enq.village || enq.equipment_village || 'Bellary'}</span>
                          </td>
                          <td>
                            <span className="equip-cell-name">{enq.equipment_name || `Equipment #${enq.equipment_id}`}</span>
                          </td>
                          <td>
                            {enq.request_type === 'Rental' ? (
                              <span>{enq.rental_days || 1} Days (₹{enq.estimated_amount})</span>
                            ) : (
                              <span>Purchase (₹{enq.estimated_amount})</span>
                            )}
                          </td>
                          <td>
                            <span className={`status-tag status-${enq.status.toLowerCase()}`}>
                              {enq.status}
                            </span>
                          </td>
                          <td>
                            <div className="action-btn-group">
                              {enq.status === 'Pending' && (
                                <button
                                  onClick={() => handleStatusChange(enq.id, 'Confirmed')}
                                  className="btn btn-sm btn-confirm"
                                  title="Confirm Booking"
                                >
                                  Confirm
                                </button>
                              )}
                              {enq.status === 'Confirmed' && (
                                <button
                                  onClick={() => handleStatusChange(enq.id, 'Dispatched')}
                                  className="btn btn-sm btn-dispatch"
                                  title="Dispatch Machinery"
                                >
                                  Dispatch
                                </button>
                              )}
                              {enq.status === 'Dispatched' && (
                                <button
                                  onClick={() => handleStatusChange(enq.id, 'Completed')}
                                  className="btn btn-sm btn-complete"
                                  title="Complete Job"
                                >
                                  Complete
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Walk-in Registration & Village Hub Stock */}
          <div className="desk-side-col">
            {/* Walk-in Booking Form */}
            <div className="desk-card">
              <h3 className="desk-section-title">
                <PlusCircle size={18} className="text-emerald" />
                <span>Walk-In / Telephone Registration</span>
              </h3>
              <p className="desk-section-sub">Direct desk booking for farmers visiting the APMC center</p>

              {walkinSuccess && (
                <div className="alert alert-success mb-3 mt-2">
                  <CheckCircle2 size={16} />
                  <span>{walkinSuccess}</span>
                </div>
              )}

              <form onSubmit={handleQuickBooking} className="walkin-form">
                <div className="form-group">
                  <label className="form-label">Select Machinery</label>
                  <select
                    value={walkinEquipId}
                    onChange={(e) => setWalkinEquipId(Number(e.target.value))}
                    className="form-control"
                  >
                    {equipmentList.map(eq => (
                      <option key={eq.id} value={eq.id}>
                        {eq.name} ({eq.village} • ₹{eq.rental_price_per_day}/day)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Farmer Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Somanna Gowda"
                    value={walkinName}
                    onChange={(e) => setWalkinName(e.target.value)}
                    className="form-control"
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Phone Number</label>
                  <input
                    type="tel"
                    required
                    placeholder="e.g. 9845012345"
                    value={walkinPhone}
                    onChange={(e) => setWalkinPhone(e.target.value)}
                    className="form-control"
                  />
                </div>

                <div className="form-row">
                  <div className="form-group flex-1">
                    <label className="form-label">Farmer's Village</label>
                    <select
                      value={walkinVillage}
                      onChange={(e) => setWalkinVillage(e.target.value)}
                      className="form-control"
                    >
                      <option value="Siruguppa">Siruguppa</option>
                      <option value="Kampli">Kampli</option>
                      <option value="Kurugodu">Kurugodu</option>
                      <option value="Tekkalakote">Tekkalakote</option>
                      <option value="Hospet">Hospet</option>
                      <option value="Sandur">Sandur</option>
                      <option value="Moka">Moka</option>
                      <option value="Halakundi">Halakundi</option>
                    </select>
                  </div>

                  <div className="form-group w-32">
                    <label className="form-label">Rental Days</label>
                    <input
                      type="number"
                      min="1"
                      max="30"
                      value={walkinDays}
                      onChange={(e) => setWalkinDays(Number(e.target.value))}
                      className="form-control"
                    />
                  </div>
                </div>

                <button type="submit" className="btn btn-primary btn-block mt-3">
                  Create Desk Booking
                </button>
              </form>
            </div>

            {/* Village Equipment Distribution */}
            <div className="desk-card mt-4">
              <h3 className="desk-section-title">Village Hub Stock Overview</h3>
              <p className="desk-section-sub">Physical units stationed across Bellary taluks</p>

              <div className="village-stock-list">
                {stats?.village_breakdown && stats.village_breakdown.length > 0 ? (
                  stats.village_breakdown.map((vb) => (
                    <div key={vb.village} className="village-stock-item">
                      <div className="stock-info">
                        <strong>📍 {vb.village}</strong>
                        <span>{vb.listings} machinery models</span>
                      </div>
                      <div className="stock-pill">
                        <strong>{vb.units}</strong> Available Units
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-slate-500 text-sm">Stationed at Siruguppa, Kampli, Kurugodu, Tekkalakote, Hospet, Sandur, Moka.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default FrontDesk;
