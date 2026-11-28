import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Tractor, User as UserIcon, ShieldCheck, ArrowRight, AlertCircle, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const Login: React.FC = () => {
  const [selectedRole, setSelectedRole] = useState<'renter' | 'lender'>('renter');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { loginCustom, loginDemo, loading } = useAuth();
  const navigate = useNavigate();

  const handleStandardLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      await loginCustom(email, password);
      navigate('/dashboard');
    } catch (err: any) {
      setError(err.message || 'Login failed. Please check credentials.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDemoClick = async (role: 'renter' | 'lender' | 'frontdesk') => {
    setError(null);
    try {
      await loginDemo(role);
      navigate(role === 'frontdesk' ? '/frontdesk' : '/dashboard');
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

        {/* Role Toggle Tabs */}
        <div className="auth-role-tabs mb-4">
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
        </div>

        <form onSubmit={handleStandardLogin} className="auth-form">
          <div className="form-group mb-4">
            <label className="form-label">Email Address</label>
            <input
              type="email"
              required
              placeholder={selectedRole === 'renter' ? 'renter@smartequip.in' : 'lender@smartequip.in'}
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

          <button
            type="submit"
            disabled={isSubmitting || loading}
            className="btn btn-primary btn-block auth-submit-btn"
          >
            <span>{isSubmitting ? 'Signing In...' : `Sign In as ${selectedRole === 'renter' ? 'Farmer' : 'Lender'}`}</span>
            <ArrowRight size={18} />
          </button>
        </form>

        <div className="auth-footer mt-6 text-center">
          <p className="text-slate-600">
            Don't have an account yet?{' '}
            <Link to="/signup" className="auth-link text-emerald font-semibold">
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
