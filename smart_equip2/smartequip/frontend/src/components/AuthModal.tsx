import React, { useState } from 'react';
import { X, User, Lock, Tractor, ArrowRight, ShieldCheck, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose }) => {
  const { loginDemo, loginCustom, loading } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleDemoSelect = async (role: 'renter' | 'lender' | 'frontdesk' | 'admin') => {
    setError(null);
    try {
      await loginDemo(role);
      onClose();
    } catch (e: any) {
      setError(e.message || 'Login failed');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await loginCustom(email, password);
      onClose();
    } catch (e: any) {
      setError(e.message || 'Invalid email or password');
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-content auth-modal">
        <button onClick={onClose} className="modal-close-btn" title="Close">
          <X size={20} />
        </button>

        <div className="auth-modal-header text-center">
          <span className="logo-icon-lg">🌾</span>
          <h2 className="modal-title">Bellary SmartEquip Login</h2>
          <p className="modal-subtitle">
            Sign in as a <strong>Renter Farmer (ಬಾಡಿಗೆದಾರರು)</strong> or <strong>Equipment Lender (ಯಂತ್ರ ಮಾಲೀಕರು)</strong>
          </p>
        </div>

        {error && (
          <div className="alert alert-danger mb-4">
            <span>{error}</span>
          </div>
        )}

        {/* 1-Click Demo Login Box */}
        <div className="demo-login-section">
          <div className="demo-header">
            <Sparkles size={16} className="text-amber" />
            <span>Select Instant Demo Account:</span>
          </div>

          <div className="demo-buttons-grid">
            <button
              onClick={() => handleDemoSelect('renter')}
              disabled={loading}
              className="demo-btn demo-renter-btn"
            >
              <div className="demo-btn-top">
                <span className="demo-role-badge badge-renter">Kisan / Renter</span>
                <span className="demo-village">Kurugodu Village</span>
              </div>
              <h4 className="demo-user-name">Basavaraj Patil</h4>
              <span className="demo-kannada-name">ಬಸವರಾಜ್ ಪಾಟೀಲ್</span>
              <p className="demo-user-desc">Rents tractors & tillers for paddy & cotton fields</p>
            </button>

            <button
              onClick={() => handleDemoSelect('lender')}
              disabled={loading}
              className="demo-btn demo-lender-btn"
            >
              <div className="demo-btn-top">
                <span className="demo-role-badge badge-lender">Raitha Mitra / Lender</span>
                <span className="demo-village">Siruguppa Hub</span>
              </div>
              <h4 className="demo-user-name">Manjunath Gowda</h4>
              <span className="demo-kannada-name">ಮಂಜುನಾಥ್ ಗೌಡ</span>
              <p className="demo-user-desc">Owns tractors, harvesters & sprayers for rental</p>
            </button>
          </div>

          <button
            onClick={() => handleDemoSelect('frontdesk')}
            disabled={loading}
            className="demo-frontdesk-link"
          >
            🏢 Login as Bellary Central Front Desk Operator
          </button>
          <button
            onClick={() => handleDemoSelect('admin')}
            disabled={loading}
            className="demo-frontdesk-link"
          >
            🛡️ Login as Administrator
          </button>
        </div>

        <div className="auth-divider">
          <span>OR SIGN IN WITH CREDENTIALS</span>
        </div>

        {/* Custom Credential Form */}
        <form onSubmit={handleSubmit} className="auth-form">
          <div className="form-group">
            <label className="form-label">Email Address</label>
            <div className="input-with-icon">
              <User size={18} className="field-icon" />
              <input
                type="email"
                required
                placeholder="renter@smartequip.in or lender@smartequip.in"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="form-control"
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Password</label>
            <div className="input-with-icon">
              <Lock size={18} className="field-icon" />
              <input
                type="password"
                required
                placeholder="renter123 or lender123"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="form-control"
              />
            </div>
          </div>

          <button type="submit" disabled={loading} className="btn btn-primary btn-block">
            {loading ? 'Authenticating...' : 'Sign In'}
          </button>
        </form>

        <div className="auth-modal-footer">
          <ShieldCheck size={14} className="text-emerald" />
          <span>Verified Bellary Agricultural Equipment Network</span>
        </div>
      </div>
    </div>
  );
};

export default AuthModal;
