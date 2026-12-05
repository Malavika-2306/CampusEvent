import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth';

export function AuthPage() {
  const { login, register } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [studentId, setStudentId] = useState('');
  const [department, setDepartment] = useState('');
  const [role, setRole] = useState('STUDENT');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login({ email, password });
      } else {
        await register({ name, email, studentId, department, role, password });
      }
      navigate('/');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const quickDemoLogin = async (demoEmail) => {
    setError('');
    setSubmitting(true);
    try {
      await login({ email: demoEmail, password: 'password123' });
      navigate('/');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container page" style={{ maxWidth: 500 }}>
      <div className="card">
        <div className="row-between" style={{ marginBottom: 18 }}>
          <h1 style={{ margin: 0, fontSize: '1.4rem' }}>
            {mode === 'login' ? 'Sign in to CampusActivities' : 'Create your account'}
          </h1>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setError('');
              setMode(mode === 'login' ? 'register' : 'login');
            }}
          >
            {mode === 'login' ? 'Need an account?' : 'Have an account?'}
          </button>
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit}>
          {mode === 'register' && (
            <>
              <div className="field">
                <label htmlFor="auth-name">Full Name</label>
                <input
                  id="auth-name"
                  className="input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  placeholder="Jordan Patel"
                />
              </div>
              <div className="grid-2" style={{ gap: 12 }}>
                <div className="field">
                  <label htmlFor="auth-student-id">Student / Staff ID</label>
                  <input
                    id="auth-student-id"
                    className="input"
                    value={studentId}
                    onChange={(e) => setStudentId(e.target.value)}
                    placeholder="STU-4021"
                  />
                </div>
                <div className="field">
                  <label htmlFor="auth-dept">Department</label>
                  <input
                    id="auth-dept"
                    className="input"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    placeholder="Computer Science"
                  />
                </div>
              </div>
              <div className="field">
                <label htmlFor="auth-role">Account Type</label>
                <select
                  id="auth-role"
                  className="select"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                >
                  <option value="STUDENT">Student</option>
                  <option value="ORGANIZER">Club Organizer</option>
                </select>
              </div>
            </>
          )}

          <div className="field">
            <label htmlFor="auth-email">Campus Email</label>
            <input
              id="auth-email"
              type="email"
              className="input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              placeholder="you@campus.edu"
            />
          </div>

          <div className="field">
            <label htmlFor="auth-password">Password</label>
            <input
              id="auth-password"
              type="password"
              className="input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              placeholder="At least 6 characters"
            />
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%' }}
            disabled={submitting}
          >
            {submitting
              ? 'Please wait...'
              : mode === 'login'
                ? 'Sign in'
                : 'Create Account'}
          </button>
        </form>

        {import.meta.env.DEV && (
          <>
            <hr style={{ border: 0, borderTop: '1px solid var(--border)', margin: '20px 0' }} />

            <div>
              <p className="muted" style={{ margin: '0 0 10px', fontSize: '0.84rem' }}>
                Quick sign-in with local dev demo accounts:
              </p>
              <div className="row-gap">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={submitting}
                  onClick={() => quickDemoLogin('student@campus.edu')}
                >
                  Student Demo
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={submitting}
                  onClick={() => quickDemoLogin('organizer@campus.edu')}
                >
                  Organizer Demo
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={submitting}
                  onClick={() => quickDemoLogin('admin@campus.edu')}
                >
                  Admin Demo
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
