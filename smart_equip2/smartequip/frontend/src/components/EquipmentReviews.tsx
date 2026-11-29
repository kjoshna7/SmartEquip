import React, { useState, useEffect } from 'react';
import { Star, MessageSquare, CheckCircle, ShieldCheck, User, Sprout, Send } from 'lucide-react';
import { Review, ReviewCreate } from '../types';
import { getEquipmentReviews, addEquipmentReview } from '../api';
import { useAuth } from '../context/AuthContext';

interface EquipmentReviewsProps {
  equipmentId: number;
  equipmentName: string;
}

export const EquipmentReviews: React.FC<EquipmentReviewsProps> = ({ equipmentId, equipmentName }) => {
  const { user } = useAuth();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddForm, setShowAddForm] = useState(false);

  // Form states
  const [farmerName, setFarmerName] = useState(user?.name || '');
  const [farmerVillage, setFarmerVillage] = useState(user?.village || 'Siruguppa');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [cropUsed, setCropUsed] = useState('Paddy (ಭತ್ತ)');
  const [submitting, setSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);

  useEffect(() => {
    loadReviews();
  }, [equipmentId]);

  const loadReviews = async () => {
    setLoading(true);
    const data = await getEquipmentReviews(equipmentId);
    setReviews(data);
    setLoading(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!comment.trim() || !farmerName.trim()) return;

    setSubmitting(true);
    try {
      const payload: ReviewCreate = {
        farmer_name: farmerName,
        farmer_village: farmerVillage,
        rating,
        comment,
        crop_used: cropUsed
      };
      const created = await addEquipmentReview(equipmentId, payload);
      setReviews([created, ...reviews]);
      setComment('');
      setSubmitSuccess(true);
      setShowAddForm(false);
      setTimeout(() => setSubmitSuccess(false), 4000);
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  const avgRating = reviews.length > 0
    ? (reviews.reduce((acc, review) => acc + review.rating, 0) / reviews.length).toFixed(1)
    : null;

  return (
    <div className="equipment-reviews-section">
      <div className="reviews-header-row">
        <div>
          <h3 className="section-subheading flex items-center gap-2">
            <MessageSquare size={20} className="text-emerald" />
            <span>Bellary Farmer Reviews & Experience</span>
          </h3>
          <p className="text-sm text-slate-500">
            Real field performance ratings from farmers across Bellary district villages.
          </p>
        </div>

        <div className="reviews-summary-badge">
          <div className="rating-score-large">
            {avgRating && <Star size={24} className="fill-amber-400 text-amber-400" />}
            <span>{avgRating ?? '—'}</span>
          </div>
          <span className="rating-count">({reviews.length} Reviews)</span>
          <button
            type="button"
            className="btn btn-outline btn-sm mt-1"
            onClick={() => setShowAddForm(!showAddForm)}
          >
            {showAddForm ? 'Cancel Review' : '+ Write Farmer Review'}
          </button>
        </div>
      </div>

      {submitSuccess && (
        <div className="alert alert-success mt-3 flex items-center gap-2">
          <CheckCircle size={18} />
          <span>Dhanyavadagalu! Your field review has been published for Bellary farmers.</span>
        </div>
      )}

      {showAddForm && (
        <form onSubmit={handleSubmit} className="add-review-form-card mt-4">
          <h4 className="font-semibold text-slate-800 mb-2">Share your experience with {equipmentName}</h4>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-3">
            <div>
              <label className="text-xs font-medium text-slate-700">Your Full Name</label>
              <input
                type="text"
                required
                className="form-control text-sm"
                value={farmerName}
                onChange={(e) => setFarmerName(e.target.value)}
                placeholder="e.g. Basavaraj Gowda"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-700">Your Village in Bellary</label>
              <input
                type="text"
                required
                className="form-control text-sm"
                value={farmerVillage}
                onChange={(e) => setFarmerVillage(e.target.value)}
                placeholder="e.g. Siruguppa, Kampli"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-3">
            <div>
              <label className="text-xs font-medium text-slate-700">Star Rating</label>
              <div className="flex items-center gap-1 mt-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    className="p-1 text-slate-300 hover:text-amber-400"
                  >
                    <Star
                      size={22}
                      className={star <= rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}
                    />
                  </button>
                ))}
                <span className="text-xs text-slate-600 ml-2">({rating} of 5 Stars)</span>
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-slate-700">Crop Type Operated On</label>
              <select
                className="form-control text-sm"
                value={cropUsed}
                onChange={(e) => setCropUsed(e.target.value)}
              >
                <option value="Paddy (ಭತ್ತ)">Paddy (ಭತ್ತ - Sona Masoori)</option>
                <option value="Byadgi Chilli (ಮೆಣಸಿನಕಾಯಿ)">Chilli (ಮೆಣಸಿನಕಾಯಿ)</option>
                <option value="Bt Cotton (ಹತ್ತಿ)">Cotton (ಹತ್ತಿ)</option>
                <option value="Maize (ಮೆಕ್ಕೆಜೋಳ)">Maize (ಮೆಕ್ಕೆಜೋಳ)</option>
                <option value="Sugarcane (ಕಬ್ಬು)">Sugarcane (ಕಬ್ಬು)</option>
                <option value="Pomegranate & Orchard (ದಾಳಿಂಬೆ)">Pomegranate / Orchard</option>
              </select>
            </div>
          </div>

          <div className="mb-3">
            <label className="text-xs font-medium text-slate-700">Practical Field Feedback</label>
            <textarea
              required
              rows={3}
              className="form-control text-sm"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="How was the engine power, fuel consumption, speed, or owner's support?"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setShowAddForm(false)}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="btn btn-primary btn-sm flex items-center gap-2"
            >
              <Send size={14} />
              <span>{submitting ? 'Submitting...' : 'Post Verified Review'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Reviews List */}
      <div className="reviews-list mt-4">
        {reviews.length === 0 ? (
          <div className="text-center py-6 text-slate-500 bg-slate-50 rounded-lg">
            Be the first Bellary farmer to review this machinery!
          </div>
        ) : (
          reviews.map((rev) => (
            <div key={rev.id} className="review-card">
              <div className="review-top-row">
                <div className="farmer-profile">
                  <div className="avatar-circle">
                    <User size={16} />
                  </div>
                  <div>
                    <h5 className="farmer-name-title">{rev.farmer_name}</h5>
                    <div className="farmer-meta-village">
                      <span>{rev.farmer_village}, Bellary</span>
                      <span className="bullet-sep">•</span>
                      <span className="badge-verified-renter">
                        <ShieldCheck size={12} className="text-emerald" />
                        <span>Verified Farmer</span>
                      </span>
                    </div>
                  </div>
                </div>

                <div className="stars-and-crop">
                  <div className="stars-row">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        size={15}
                        className={s <= rev.rating ? 'fill-amber-400 text-amber-400' : 'text-slate-200'}
                      />
                    ))}
                  </div>
                  {rev.crop_used && (
                    <span className="crop-tag-chip">
                      <Sprout size={12} />
                      <span>{rev.crop_used}</span>
                    </span>
                  )}
                </div>
              </div>

              <p className="review-text-body">{rev.comment}</p>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
