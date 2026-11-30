import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { User as UserIcon, MapPin, Phone, Mail, Lock, Eye, EyeOff, ArrowRight, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { VILLAGES } from '../data/equipment';
import { requestAuthOtp, verifyAuthOtp } from '../api';
import { getBookingContinuationPath } from '../utils/bookingDraft';

export const Signup: React.FC = () => {
  const [role, setRole] = useState<'renter' | 'lender'>('renter');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [village, setVillage] = useState('Siruguppa');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [otpStep, setOtpStep] = useState(false);
  const [otp, setOtp] = useState('');
  const [otpNotice, setOtpNotice] = useState<string | null>(null);

  const { register, loginCustom } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const postSignupPath = () => getBookingContinuationPath(location.search);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password !== confirmPassword) {
      setError('Passwords do not match. Please verify.');
      return;
    }

    if (!/^\d{10}$/.test(phone)) {
      setError('Please enter a 10-digit phone number.');
      return;
    }

    setIsSubmitting(true);
    try {
      const newUser = await register({
        name: name.trim(),
        phone,
        village,
        email: email.trim().toLowerCase(),
        password: password.trim(),
        role
      });
      setEmail(newUser.email);
      setOtpStep(true);
      const result = await requestAuthOtp(newUser.email, 'verify_email');
      setOtpNotice(
        result.development_otp
          ? `Development OTP: ${result.development_otp}`
          : 'A verification code has been sent to your email address.'
      );
    } catch (err: any) {
      setError(err.message || 'Registration failed. Please check information.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOtpVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      await verifyAuthOtp(email, otp, 'verify_email');
      await loginCustom(email, password.trim());
      navigate(postSignupPath());
    } catch (err: any) {
      setError(err.message || 'Could not verify the email address.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendOtp = async () => {
    setError(null);
    setOtpNotice(null);
    setIsSubmitting(true);
    try {
      const result = await requestAuthOtp(email, 'verify_email');
      setOtpNotice(
        result.development_otp
          ? `Development OTP: ${result.development_otp}`
          : 'A new verification code has been sent to your email address.'
      );
    } catch (err: any) {
      setError(err.message || 'Could not resend the verification code.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const bellaryVillages = VILLAGES.filter(v => v !== 'All');

  return (
    <div className="auth-page-container">
      <div className="auth-card signup-card">
        <div className="auth-header">
          <div className="auth-logo-icon">🌾</div>
          <h1 className="auth-title">Create SmartEquip Account</h1>
          <p className="auth-subtitle">
            Join Bellary District's Agricultural Equipment Rental Network
            <br />
            <span className="kannada-sub">ಹೊಸ ರೈತ ಅಥವಾ ಯಂತ್ರ ಮಾಲೀಕರ ಖಾತೆ ತೆರೆಯಿರಿ</span>
          </p>
        </div>

        {error && (
          <div className="alert alert-warning mb-4">
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        {otpStep ? (
          <div className="auth-form">
            <p className="auth-subtitle">
              Enter the 6-digit code sent to <strong>{email}</strong>. The code expires in 10 minutes.
            </p>
            {otpNotice && <div className="alert alert-warning mb-4" role="status">{otpNotice}</div>}
            <form onSubmit={handleOtpVerification}>
              <div className="form-group mb-4">
                <label htmlFor="signupOtp" className="form-label">Email verification code</label>
                <input
                  id="signupOtp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  pattern="[0-9]{6}"
                  required
                  value={otp}
                  onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="form-control"
                />
              </div>
              <button type="submit" disabled={isSubmitting} className="btn btn-primary btn-block auth-submit-btn">
                {isSubmitting ? 'Verifying...' : 'Verify Email and Continue'}
              </button>
            </form>
            <button type="button" onClick={handleResendOtp} disabled={isSubmitting} className="btn btn-outline btn-block mt-3">
              Resend code
            </button>
          </div>
        ) : (
          <>
        {/* Account Role Choice */}
        <div className="signup-role-selection mb-6">
          <label className="form-label font-bold mb-2 block">Choose Account Type (ಖಾತೆಯ ವಿಧ ಆಯ್ಕೆಮಾಡಿ):</label>
          <div className="role-cards-grid">
            <div
              className={`role-select-card ${role === 'renter' ? 'selected' : ''}`}
              onClick={() => setRole('renter')}
            >
              <div className="role-card-badge">👨‍🌾 Farmer / Renter</div>
              <h4 className="role-card-title">ರೈತರು (Farmer)</h4>
              <p className="role-card-desc">
                I want to rent tractors, harvesters, seed drills, or sprayers for my farm.
              </p>
            </div>

            <div
              className={`role-select-card ${role === 'lender' ? 'selected' : ''}`}
              onClick={() => setRole('lender')}
            >
              <div className="role-card-badge">🚜 Equipment Owner / Lender</div>
              <h4 className="role-card-title">ಯಂತ್ರ ಮಾಲೀಕರು (Lender)</h4>
              <p className="role-card-desc">
                I own agricultural machinery and want to list them for rent & accept farmer requests.
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleRegister} className="auth-form">
          <div className="form-group mb-4">
            <label className="form-label">Full Name (ಹೆಸರು)</label>
            <div className="input-with-icon">
              <UserIcon size={16} className="input-icon" />
              <input
                type="text"
                required
                placeholder="e.g. Basavaraj Patil"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="form-control pl-10"
              />
            </div>
          </div>

          <div className="form-row">
            <div className="form-group flex-1">
              <label className="form-label">Phone Number (ಮೊಬೈಲ್ ಸಂಖ್ಯೆ)</label>
              <div className="input-with-icon">
                <Phone size={16} className="input-icon" />
                <input
                  type="tel"
                  required
                  inputMode="numeric"
                  maxLength={10}
                  pattern="[0-9]{10}"
                  title="Enter exactly 10 digits"
                  placeholder="10-digit phone number"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  className="form-control pl-10"
                />
              </div>
            </div>

            <div className="form-group flex-1">
              <label className="form-label">Bellary Village Hub (ಗ್ರಾಮ / ಊರು)</label>
              <div className="input-with-icon">
                <MapPin size={16} className="input-icon" />
                <select
                  value={village}
                  onChange={(e) => setVillage(e.target.value)}
                  className="form-control pl-10"
                >
                  {bellaryVillages.map((v) => (
                    <option key={v} value={v}>
                      {v} Village Hub
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="form-group mb-4">
            <label className="form-label">Email Address (ಇಮೇಲ್)</label>
            <div className="input-with-icon">
              <Mail size={16} className="input-icon" />
              <input
                type="email"
                required
                placeholder="e.g. farmer@smartequip.in"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="form-control pl-10"
              />
            </div>
          </div>

          <div className="form-row">
            <div className="form-group flex-1">
              <label className="form-label">Password</label>
              <div className="input-with-icon">
                <Lock size={16} className="input-icon" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  placeholder="Create password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="form-control pl-10 password-input"
                />
                <button
                  type="button"
                  className="password-visibility-btn"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <div className="form-group flex-1">
              <label className="form-label">Confirm Password</label>
              <div className="input-with-icon">
                <Lock size={16} className="input-icon" />
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  required
                  placeholder="Repeat password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="form-control pl-10 password-input"
                />
                <button
                  type="button"
                  className="password-visibility-btn"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                  aria-pressed={showConfirmPassword}
                >
                  {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="btn btn-primary btn-block auth-submit-btn mt-6"
          >
            <span>{isSubmitting ? 'Creating Account...' : `Register as ${role === 'renter' ? 'Farmer' : 'Equipment Owner'}`}</span>
            <ArrowRight size={18} />
          </button>
        </form>
          </>
        )}

        <div className="auth-footer mt-6 text-center">
          <p className="text-slate-600">
            Already have an account?{' '}
            <Link
              to={new URLSearchParams(location.search).get('continueBooking') === '1' ? '/login?continueBooking=1' : '/login'}
              className="auth-link text-emerald font-semibold"
            >
              Sign In here (ಸೈನ್ ಇನ್)
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};

export default Signup;
