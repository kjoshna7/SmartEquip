import React from 'react';
import { X, Printer, ShieldCheck, QrCode, CheckCircle2, MapPin, Calendar, Clock, Phone, User, FileText } from 'lucide-react';
import { EnquiryResponse } from '../types';

interface APMCGatePassModalProps {
  enquiry: EnquiryResponse;
  onClose: () => void;
}

export const APMCGatePassModal: React.FC<APMCGatePassModalProps> = ({ enquiry, onClose }) => {
  const passId = `APMC-BLY-2026-ENQ${String(enquiry.id).padStart(4, '0')}`;
  const issueDate = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="gate-pass-overlay">
      <div className="gate-pass-modal">
        {/* Modal Controls - Hidden during print */}
        <div className="gate-pass-actions no-print">
          <button onClick={handlePrint} className="btn btn-primary btn-sm flex items-center gap-2">
            <Printer size={16} />
            <span>Print Official Gate Pass (ಮುದ್ರಿಸಿ)</span>
          </button>
          <button onClick={onClose} className="btn btn-outline btn-sm p-2">
            <X size={18} />
          </button>
        </div>

        {/* Official Printable Certificate Document */}
        <div className="gate-pass-document print-container">
          {/* Header */}
          <div className="pass-header">
            <div className="govt-seal">
              <span className="seal-emblem">🌾</span>
              <div className="seal-text">
                <h3>GOVERNMENT OF KARNATAKA</h3>
                <h4>AGRICULTURAL PRODUCE MARKET COMMITTEE (APMC) • BALLARI</h4>
                <p>ಕರ್ನಾಟಕ ಸರ್ಕಾರ • ಕೃಷಿ ಉತ್ಪನ್ನ ಮಾರುಕಟ್ಟೆ ಸಮಿತಿ (ಎ.ಪಿ.ಎಂ.ಸಿ) ಬಳ್ಳಾರಿ</p>
              </div>
            </div>
            <div className="pass-id-block">
              <span className="pass-label">OFFICIAL TRANSIT PERMIT</span>
              <span className="pass-number">{passId}</span>
              <span className="pass-date">Date: {issueDate}</span>
            </div>
          </div>

          <div className="pass-divider"></div>

          <div className="pass-title-band">
            <h2>AGRICULTURAL MACHINERY ROAD TRANSIT & FIELD ACCESS PERMIT</h2>
            <p>ಕೃಷಿ ಯಂತ್ರೋಪಕರಣ ರಸ್ತೆ ರವಾನೆ ಹಾಗೂ ಹೊಲ ಪ್ರವೇಶ ಅನುಮತಿ ಪತ್ರ</p>
          </div>

          {/* Core Info Grid */}
          <div className="pass-grid">
            <div className="pass-col">
              <h4 className="pass-col-title">🚜 Machinery & Equipment Details</h4>
              <div className="pass-info-row">
                <span className="label">Machinery:</span>
                <span className="val highlight">{enquiry.equipment_name || 'Agricultural Equipment'}</span>
              </div>
              <div className="pass-info-row">
                <span className="label">Dispatch Hub:</span>
                <span className="val">{enquiry.equipment_village || 'Kampli'}, Bellary District</span>
              </div>
              <div className="pass-info-row">
                <span className="label">Permit Type:</span>
                <span className="val">{enquiry.request_type} Transit (ಅನುಮತಿ)</span>
              </div>
              <div className="pass-info-row">
                <span className="label">Rental Duration:</span>
                <span className="val">{enquiry.rental_days || 1} Days (ದಿನಗಳು)</span>
              </div>
              <div className="pass-info-row">
                <span className="label">Effective Date:</span>
                <span className="val">{enquiry.start_date || issueDate}</span>
              </div>
            </div>

            <div className="pass-col">
              <h4 className="pass-col-title">👤 Beneficiary Farmer (ಬಾಡಿಗೆದಾರ)</h4>
              <div className="pass-info-row">
                <span className="label">Farmer Name:</span>
                <span className="val">{enquiry.customer_name}</span>
              </div>
              <div className="pass-info-row">
                <span className="label">Destination Farm:</span>
                <span className="val">{enquiry.village || 'Bellary Rural'}, Bellary</span>
              </div>
              <div className="pass-info-row">
                <span className="label">Registered Phone:</span>
                <span className="val">+91 {enquiry.phone}</span>
              </div>
              <div className="pass-info-row">
                <span className="label">Estimated Fee:</span>
                <span className="val total-val">₹{enquiry.estimated_amount?.toLocaleString('en-IN')}</span>
              </div>
              <div className="pass-info-row">
                <span className="label">Booking Status:</span>
                <span className="val status-pill confirmed">● {enquiry.status || 'Accepted'}</span>
              </div>
            </div>
          </div>

          {/* Owner & Custodian Block */}
          <div className="pass-owner-block">
            <div className="owner-pass-info">
              <strong>Machinery Owner / Custodian:</strong> {enquiry.owner_name || 'Verified Bellary Lender'} • Contact: <strong>+91 {enquiry.owner_phone || '98450 33445'}</strong>
            </div>
            {enquiry.owner_note && (
              <div className="owner-note-pass">
                <strong>Driver / Transport Dispatch Note:</strong> <em>"{enquiry.owner_note}"</em>
              </div>
            )}
          </div>

          {/* Verification & Seals */}
          <div className="pass-footer">
            <div className="qr-box">
              <div className="qr-mock">
                <QrCode size={64} className="text-slate-800" />
                <span className="qr-hash">APMC-VERIFY-{enquiry.id}</span>
              </div>
              <div className="qr-desc">
                <span>Scan for Checkpost & RTO Verification</span>
                <small>Valid on all Bellary - Siruguppa - Hospet highways</small>
              </div>
            </div>

            <div className="apmc-stamp">
              <div className="stamp-circle">
                <ShieldCheck size={28} className="text-emerald" />
                <span>APMC BELLARI</span>
                <small>DIGITALLY CERTIFIED</small>
                <strong>APPROVED</strong>
              </div>
            </div>

            <div className="signature-box">
              <div className="sign-line"></div>
              <span>Authorized APMC Officer / Hub Officer</span>
              <small>Bellary Agricultural Hub, Karnataka</small>
            </div>
          </div>

          <div className="pass-notice">
            ⚠️ <strong>Notice for Traffic & Highway Authorities:</strong> Under the Karnataka Agricultural Mechanization & Equipment Sharing Initiative, agricultural tractors, harvesters, and sprayers carrying this valid permit are exempt from commercial transit tolls between rural farmlands.
          </div>
        </div>
      </div>
    </div>
  );
};
