import React, { FormEvent, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { createComplaint } from '../api';

const ComplaintSubmission: React.FC = () => {
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [equipmentId, setEquipmentId] = useState('');
  const [enquiryId, setEnquiryId] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await createComplaint({
        subject: subject.trim(),
        description: description.trim(),
        equipment_id: equipmentId ? Number(equipmentId) : undefined,
        enquiry_id: enquiryId ? Number(enquiryId) : undefined,
      });
      setSubject('');
      setDescription('');
      setEquipmentId('');
      setEnquiryId('');
      setMessage('Your complaint has been sent to the administration team.');
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Could not submit your complaint.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="admin-panel complaint-submit-panel">
      <div className="admin-panel-heading">
        <div><h2>Report a problem</h2><p>Send a complaint to the SmartEquip administration team.</p></div>
        <AlertTriangle size={22} />
      </div>
      {message && <div className="admin-alert admin-alert-success" role="status">{message}</div>}
      {error && <div className="admin-alert admin-alert-error" role="alert">{error}</div>}
      <form className="admin-form-grid" onSubmit={(event) => void submit(event)}>
        <label>Subject<input required minLength={3} maxLength={160} value={subject} onChange={(event) => setSubject(event.target.value)} /></label>
        <label>Listing ID (optional)<input type="number" min="1" value={equipmentId} onChange={(event) => setEquipmentId(event.target.value)} /></label>
        <label>Booking ID (optional)<input type="number" min="1" value={enquiryId} onChange={(event) => setEnquiryId(event.target.value)} /></label>
        <label className="admin-form-wide">Details<textarea required minLength={10} maxLength={4000} value={description} onChange={(event) => setDescription(event.target.value)} /></label>
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Sending…' : 'Submit complaint'}</button>
      </form>
    </section>
  );
};

export default ComplaintSubmission;
