import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth';

export function AuthPage() {
  const { login, register } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [email, setEmail] = useState('');
  const [studentId, setStudentId] = useState('');
  const [department, setDepartment] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login({ identifier, password });
      } else {
        await register({ name, email, studentId, department, password });
      }
      navigate('/');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const quickDemoLogin = async (demoIdentifier) => {
    setError('');
    setSubmitting(true);
    try {
      await login({ identifier: demoIdentifier, password: 'password123' });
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
            {mode === 'login' ? 'Sign in to CampusActivities' : 'Create Student Account'}
          </h1>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setError('');
              setMode(mode === 'login' ? 'register' : 'login');
            }}
          >
            {mode === 'login' ? 'Student Sign Up' : 'Have an account?'}
          </button>
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit}>
          {mode === 'register' ? (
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
                  <label htmlFor="auth-student-id">Student ID</label>
                  <input
                    id="auth-student-id"
                    className="input"
                    value={studentId}
                    onChange={(e) => setStudentId(e.target.value)}
                    required
                    minLength={2}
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
            </>
          ) : (
            <div className="field">
              <label htmlFor="auth-identifier">Student ID or Campus Email</label>
              <input
                id="auth-identifier"
                type="text"
                className="input"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                required
                placeholder="STU-3190 or you@campus.edu"
              />
            </div>
          )}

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
                : 'Create Student Account'}
          </button>

          {mode === 'register' && (
            <p className="muted" style={{ margin: '10px 0 0', fontSize: '0.8rem' }}>
              Sign up with your Student ID to register for events and join clubs. Organizer
              permissions are assigned by a Campus Admin.
            </p>
          )}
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
                  onClick={() => quickDemoLogin('STU-3190')}
                >
                  Student Demo (STU-3190)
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
