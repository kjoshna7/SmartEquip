import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Tractor, User as UserIcon, ShieldCheck, ArrowRight, AlertCircle, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { requestAuthOtp, verifyAuthOtp } from '../api';
import { getBookingContinuationPath } from '../utils/bookingDraft';

export const Login: React.FC = () => {
  const location = useLocation();
  const [selectedRole, setSelectedRole] = useState<'renter' | 'lender' | 'admin'>(() =>
    new URLSearchParams(location.search).get('role') === 'admin' ? 'admin' : 'renter'
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [verificationRequired, setVerificationRequired] = useState(false);
  const [verificationOtpSent, setVerificationOtpSent] = useState(false);
  const [verificationOtp, setVerificationOtp] = useState('');
  const [verificationNotice, setVerificationNotice] = useState<string | null>(null);
  const [forgotPassword, setForgotPassword] = useState(false);
  const [resetOtpSent, setResetOtpSent] = useState(false);
  const [resetOtp, setResetOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [resetNotice, setResetNotice] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const { loginCustom, loginDemo, loading } = useAuth();
  const navigate = useNavigate();
  const postLoginPath = () => getBookingContinuationPath(location.search);

  const handleStandardLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const authenticatedUser = await loginCustom(email, password);
      navigate(authenticatedUser.role === 'admin' ? '/admin' : postLoginPath());
    } catch (err: any) {
      setError(err.message || 'Login failed. Please check credentials.');
      setVerificationRequired(err.message?.includes('Verify your email address') || false);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSendVerificationOtp = async () => {
    setError(null);
    setIsSubmitting(true);
    try {
      const result = await requestAuthOtp(email, 'verify_email');
      setVerificationOtpSent(true);
      setVerificationNotice(
        result.development_otp
          ? `Development OTP: ${result.development_otp}`
          : 'A verification code has been sent to your email address.'
      );
    } catch (err: any) {
      setError(err.message || 'Could not send the verification code.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyExistingAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      await verifyAuthOtp(email, verificationOtp, 'verify_email');
      const authenticatedUser = await loginCustom(email, password);
      navigate(authenticatedUser.role === 'admin' ? '/admin' : postLoginPath());
    } catch (err: any) {
      setError(err.message || 'Could not verify the email address.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRequestPasswordResetOtp = async (e?: React.SyntheticEvent) => {
    e?.preventDefault();
    setError(null);
    setResetNotice(null);
    setIsSubmitting(true);
    try {
      const result = await requestAuthOtp(email.trim(), 'reset_password');
      setResetOtpSent(true);
      setResetNotice(
        result.development_otp
          ? `Development OTP: ${result.development_otp}`
          : `A password reset code has been sent to ${email.trim()}.`
      );
    } catch (err: any) {
      setError(err.message || 'Could not send a password reset code.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newPassword !== confirmNewPassword) {
      setError('The new passwords do not match.');
      return;
    }
    if (newPassword.length < 8) {
      setError('Your new password must be at least 8 characters.');
      return;
    }
    setIsSubmitting(true);
    try {
      await verifyAuthOtp(email.trim(), resetOtp, 'reset_password', newPassword);
      setForgotPassword(false);
      setResetOtpSent(false);
      setResetOtp('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPassword('');
      setSuccessMessage('Password reset successfully. Sign in with your new password.');
    } catch (err: any) {
      setError(err.message || 'Could not reset the password.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleForgotPassword = () => {
    setError(null);
    setSuccessMessage(null);
    setVerificationRequired(false);
    setForgotPassword(true);
    setResetOtpSent(false);
    setResetOtp('');
    setResetNotice(null);
  };

  const handleDemoClick = async (role: 'renter' | 'lender' | 'frontdesk') => {
    setError(null);
    try {
      await loginDemo(role);
      navigate(postLoginPath());
    } catch (err: any) {
      setError(err.message || 'Demo login failed');
    }
  };

  return (
    <div className="auth-page-container">
      <div className="auth-card">
        <div className="auth-header">
          <div className="auth-logo-icon">🌾</div>
          <h1 className="auth-title">Welcome to SmartEquip</h1>
          <p className="auth-subtitle">
            Sign in to access Bellary Agricultural Machinery Platform
            <br />
            <span className="kannada-sub">ಬಳ್ಳಾರಿ ರೈತರ ಯಂತ್ರೋಪಕರಣಗಳ ಬಾಡಿಗೆ ಕೇಂದ್ರ</span>
          </p>
        </div>

        {/* 1-Click Demo Logins Banner */}
        <div className="demo-login-box mb-6">
          <div className="demo-box-header">
            <Sparkles size={16} className="text-amber-500" />
            <span>Instant Demo Accounts (One-Click)</span>
          </div>
          <div className="demo-cards-row">
            <button
              type="button"
              onClick={() => handleDemoClick('renter')}
              disabled={loading}
              className="demo-profile-btn renter-demo"
            >
              <div className="demo-btn-title">👨‍🌾 Renter (Farmer)</div>
              <div className="demo-btn-sub">Basavaraj Patil • Kurugodu</div>
            </button>
            <button
              type="button"
              onClick={() => handleDemoClick('lender')}
              disabled={loading}
              className="demo-profile-btn lender-demo"
            >
              <div className="demo-btn-title">🚜 Lender (Owner)</div>
              <div className="demo-btn-sub">Manjunath Gowda • Siruguppa</div>
            </button>
          </div>
        </div>

        <div className="auth-divider">
          <span>OR SIGN IN WITH EMAIL</span>
        </div>

        {error && (
          <div className="alert alert-warning mb-4">
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}
        {successMessage && (
          <div className="alert alert-warning mb-4" role="status">{successMessage}</div>
        )}

        {/* Role Toggle Tabs */}
        <div className="auth-role-tabs mb-4" hidden={forgotPassword}>
          <button
            type="button"
            className={`role-tab ${selectedRole === 'renter' ? 'active' : ''}`}
            onClick={() => setSelectedRole('renter')}
          >
            👨‍🌾 Farmer / Renter (ರೈತ)
          </button>
          <button
            type="button"
            className={`role-tab ${selectedRole === 'lender' ? 'active' : ''}`}
            onClick={() => setSelectedRole('lender')}
          >
            🚜 Machinery Owner (ಮಾಲೀಕ)
          </button>
          <button
            type="button"
            className={`role-tab ${selectedRole === 'admin' ? 'active' : ''}`}
            onClick={() => setSelectedRole('admin')}
          >
            🛡️ Administrator
          </button>
        </div>

        <form onSubmit={handleStandardLogin} className="auth-form" hidden={forgotPassword}>
          <div className="form-group mb-4">
            <label className="form-label">Email Address</label>
            <input
              type="email"
              required
              placeholder={
                selectedRole === 'renter'
                  ? 'renter@smartequip.in'
                  : selectedRole === 'lender'
                    ? 'lender@smartequip.in'
                    : 'Administrator email'
              }
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="form-control"
            />
          </div>

          <div className="form-group mb-6">
            <label className="form-label">Password</label>
            <input
              type="password"
              required
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="form-control"
            />
          </div>

          <div className="text-right mb-4">
            <button type="button" onClick={handleForgotPassword} className="auth-link text-emerald font-semibold">
              Forgot password?
            </button>
          </div>

          <button
            type="submit"
            disabled={isSubmitting || loading}
            className="btn btn-primary btn-block auth-submit-btn"
          >
            <span>
              {isSubmitting
                ? 'Signing In...'
                : `Sign In as ${selectedRole === 'renter' ? 'Farmer' : selectedRole === 'lender' ? 'Lender' : 'Administrator'}`}
            </span>
            <ArrowRight size={18} />
          </button>
        </form>

        {forgotPassword && (
          <section className="auth-form mt-4" aria-label="Reset password">
            <h2 className="form-label font-bold">Reset your password</h2>
            {!resetOtpSent ? (
              <form onSubmit={handleRequestPasswordResetOtp}>
                <div className="form-group mb-4">
                  <label htmlFor="resetEmail" className="form-label">Account email address</label>
                  <input
                    id="resetEmail"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className="form-control"
                  />
                </div>
                <button type="submit" disabled={isSubmitting} className="btn btn-primary btn-block">
                  {isSubmitting ? 'Sending code...' : 'Send password reset code'}
                </button>
              </form>
            ) : (
              <>
                <p className="auth-subtitle">Enter the code sent to <strong>{email}</strong> and choose a new password.</p>
                {resetNotice && <div className="alert alert-warning mb-4" role="status">{resetNotice}</div>}
                <form onSubmit={handleResetPassword}>
                  <div className="form-group mb-4">
                    <label htmlFor="resetOtp" className="form-label">6-digit verification code</label>
                    <input
                      id="resetOtp"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      pattern="[0-9]{6}"
                      required
                      value={resetOtp}
                      onChange={(event) => setResetOtp(event.target.value.replace(/\D/g, '').slice(0, 6))}
                      className="form-control"
                    />
                  </div>
                  <div className="form-group mb-4">
                    <label htmlFor="newPassword" className="form-label">New password</label>
                    <input
                      id="newPassword"
                      type="password"
                      autoComplete="new-password"
                      minLength={8}
                      required
                      value={newPassword}
                      onChange={(event) => setNewPassword(event.target.value)}
                      className="form-control"
                    />
                  </div>
                  <div className="form-group mb-4">
                    <label htmlFor="confirmNewPassword" className="form-label">Confirm new password</label>
                    <input
                      id="confirmNewPassword"
                      type="password"
                      autoComplete="new-password"
                      minLength={8}
                      required
                      value={confirmNewPassword}
                      onChange={(event) => setConfirmNewPassword(event.target.value)}
                      className="form-control"
                    />
                  </div>
                  <button type="submit" disabled={isSubmitting} className="btn btn-primary btn-block">
                    {isSubmitting ? 'Resetting password...' : 'Verify code and reset password'}
                  </button>
                </form>
                <button
                  type="button"
                  onClick={handleRequestPasswordResetOtp}
                  disabled={isSubmitting}
                  className="btn btn-outline btn-block mt-3"
                >
                  Resend code
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => {
                setForgotPassword(false);
                setResetOtpSent(false);
                setError(null);
              }}
              className="btn btn-outline btn-block mt-3"
            >
              Back to sign in
            </button>
          </section>
        )}

        {verificationRequired && !forgotPassword && (
          <div className="mt-4">
            {!verificationOtpSent ? (
              <button
                type="button"
                onClick={handleSendVerificationOtp}
                disabled={isSubmitting || !email}
                className="btn btn-outline btn-block"
              >
                Send email verification code
              </button>
            ) : (
              <>
                {verificationNotice && (
                  <div className="alert alert-warning mt-3" role="status">{verificationNotice}</div>
                )}
                <form onSubmit={handleVerifyExistingAccount} className="auth-form mt-3">
                  <div className="form-group mb-4">
                    <label htmlFor="loginVerificationOtp" className="form-label">Email verification code</label>
                    <input
                      id="loginVerificationOtp"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      pattern="[0-9]{6}"
                      required
                      value={verificationOtp}
                      onChange={(event) => setVerificationOtp(event.target.value.replace(/\D/g, '').slice(0, 6))}
                      className="form-control"
                    />
                  </div>
                  <button type="submit" disabled={isSubmitting} className="btn btn-primary btn-block">
                    Verify Email and Sign In
                  </button>
                </form>
                <button
                  type="button"
                  onClick={handleSendVerificationOtp}
                  disabled={isSubmitting}
                  className="btn btn-outline btn-block mt-3"
                >
                  Resend code
                </button>
              </>
            )}
          </div>
        )}

        <div className="auth-footer mt-6 text-center">
          <p className="text-slate-600">
            Don't have an account yet?{' '}
            <Link
              to={new URLSearchParams(location.search).get('continueBooking') === '1' ? '/signup?continueBooking=1' : '/signup'}
              className="auth-link text-emerald font-semibold"
            >
              Create New Account (ಸೈನ್ ಅಪ್)
            </Link>
          </p>
          <div className="frontdesk-link-box mt-3">
            <Link to="/frontdesk" className="text-xs text-slate-500 hover:underline">
              🏛️ APMC Bellary Hub Front Desk Operator Login
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;
