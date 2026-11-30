import React from 'react';
import { createPortal } from 'react-dom';
import { X, Printer, Tractor } from 'lucide-react';
import { EnquiryResponse } from '../types';

interface EquipmentDispatchPassModalProps {
  enquiry: EnquiryResponse;
  onClose: () => void;
}

export const EquipmentDispatchPassModal: React.FC<EquipmentDispatchPassModalProps> = ({ enquiry, onClose }) => {
  const passId = `SE-DP-${String(enquiry.id).padStart(6, '0')}`;
  const issuedAt = new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
  const phoneNumber = (phone?: string | null) => {
    if (!phone) return 'Not provided';
    return phone.startsWith('+') ? phone : `+91 ${phone}`;
  };
  const displayValue = (value?: string | number | null) => value || 'Not provided';
  const formatDate = (value?: string | null) => {
    if (!value) return 'Not provided';
    const date = new Date(`${value.slice(0, 10)}T00:00:00`);
    return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('en-IN');
  };

  const handlePrint = () => {
    window.print();
  };

  return createPortal((
    <div className="gate-pass-overlay">
      <div className="gate-pass-modal">
        {/* Modal Controls - Hidden during print */}
        <div className="gate-pass-actions no-print">
          <button onClick={handlePrint} className="btn btn-primary btn-sm flex items-center gap-2">
            <Printer size={16} />
            <span>Print / Save as PDF</span>
          </button>
          <button onClick={onClose} className="btn btn-outline btn-sm p-2">
            <X size={18} />
          </button>
        </div>

        {/* Printable SmartEquip booking and dispatch record */}
        <div className="gate-pass-document print-container">
          <div className="pass-header">
            <div className="pass-brand">
              <span className="pass-brand-icon"><Tractor size={36} /></span>
              <div className="pass-brand-text">
                <h3>SmartEquip</h3>
                <h4>Equipment Dispatch Pass</h4>
                <p>Booking and dispatch details for renter and equipment owner</p>
              </div>
            </div>
            <div className="pass-id-block">
              <span className="pass-label">PASS REFERENCE</span>
              <span className="pass-number">{passId}</span>
              <span className="pass-date">Generated: {issuedAt}</span>
            </div>
          </div>

          <div className="pass-divider"></div>

          <div className="pass-title-band">
            <h2>SmartEquip Equipment Dispatch Pass</h2>
            <p>Booking reference #{enquiry.id}</p>
          </div>

          <div className="pass-grid">
            <div className="pass-col">
              <h4 className="pass-col-title">Equipment and booking</h4>
              <div className="pass-info-row">
                <span className="label">Equipment</span>
                <span className="val highlight">{displayValue(enquiry.equipment_name)}</span>
              </div>
              <div className="pass-info-row">
                <span className="label">Dispatch location</span>
                <span className="val">{displayValue(enquiry.equipment_village)}</span>
              </div>
              <div className="pass-info-row">
                <span className="label">Request type</span>
                <span className="val">{enquiry.request_type}</span>
              </div>
              {enquiry.request_type === 'Rental' && <>
                <div className="pass-info-row">
                  <span className="label">Start date</span>
                  <span className="val">{formatDate(enquiry.start_date)}</span>
                </div>
                <div className="pass-info-row">
                  <span className="label">Rental duration</span>
                  <span className="val">{enquiry.rental_days ? `${enquiry.rental_days} days` : 'Not provided'}</span>
                </div>
              </>}
              <div className="pass-info-row">
                <span className="label">Booking status</span>
                <span className="val status-pill confirmed">{enquiry.status}</span>
              </div>
              <div className="pass-info-row">
                <span className="label">Estimated amount</span>
                <span className="val total-val">₹{enquiry.estimated_amount.toLocaleString('en-IN')}</span>
              </div>
            </div>

            <div className="pass-col">
              <h4 className="pass-col-title">Renter and destination</h4>
              <div className="pass-info-row">
                <span className="label">Renter / farmer</span>
                <span className="val">{displayValue(enquiry.customer_name)}</span>
              </div>
              <div className="pass-info-row">
                <span className="label">Destination village</span>
                <span className="val">{displayValue(enquiry.village)}</span>
              </div>
              <div className="pass-info-row">
                <span className="label">Renter phone</span>
                <span className="val">{phoneNumber(enquiry.phone)}</span>
              </div>
              <div className="pass-info-row">
                <span className="label">Equipment owner</span>
                <span className="val">{displayValue(enquiry.owner_name)}</span>
              </div>
              <div className="pass-info-row">
                <span className="label">Owner phone</span>
                <span className="val">{phoneNumber(enquiry.owner_phone)}</span>
              </div>
            </div>
          </div>

          <div className="pass-owner-block">
            <div className="pass-info-row">
              <span className="label">Booking created</span>
              <span className="val">{formatDate(enquiry.created_at)}</span>
            </div>
            {enquiry.status_updated_at && <div className="pass-info-row">
              <span className="label">Last status update</span>
              <span className="val">{new Date(enquiry.status_updated_at).toLocaleString('en-IN')}</span>
            </div>}
            {(enquiry.owner_note || enquiry.status_note) && <div className="owner-note-pass">
              <strong>Dispatch / booking note:</strong>{' '}
              {displayValue(enquiry.owner_note || enquiry.status_note)}
            </div>}
          </div>

          <div className="pass-footer">
            <p>Keep this booking reference available when coordinating equipment dispatch with the owner.</p>
          </div>

          <div className="pass-notice">
            This document is generated by SmartEquip from the booking details above. It is not a government-issued permit, APMC approval, road authorization, or toll exemption.
          </div>
        </div>
      </div>
    </div>
  ), document.body);
};
