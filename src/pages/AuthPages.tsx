import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../services/api';
import type { User } from '../types';

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

const registerSchema = z.object({
  full_name: z.string().min(2, 'Full name is required'),
  email: z.string().email('Enter a valid email address'),
  phone: z.string().min(10, 'Enter a 10-digit phone number'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  state: z.string().min(2, 'State is required'),
  district: z.string().min(2, 'District is required'),
  village: z.string().min(2, 'Village is required'),
  preferred_language: z.string().min(2),
});

const INDIAN_STATES = [
  'Maharashtra',
  'Punjab',
  'Haryana',
  'Uttar Pradesh',
  'Madhya Pradesh',
  'Karnataka',
  'Tamil Nadu',
  'Telangana',
  'Andhra Pradesh',
  'Gujarat',
  'Rajasthan',
  'Bihar',
  'West Bengal',
];

const LANGUAGES = ['English', 'Hindi', 'Kannada', 'Tamil', 'Telugu', 'Marathi'];

export function LoginPage() {
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<z.infer<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: z.infer<typeof loginSchema>) => {
    setSubmitting(true);
    try {
      const user = await login(values.email, values.password);
      showToast(`Welcome back, ${user.full_name}`, 'success');
      navigate(user.role === 'admin' ? '/admin' : '/dashboard');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Login failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemoFarmer = () => {
    setValue('email', 'ramesh.farmer@krishimitra.in');
    setValue('password', 'Farmer@2026');
  };

  return (
    <div className="min-h-screen bg-[#F5F7F3] flex flex-col justify-center py-12 px-4 sm:px-6">
      <div className="max-w-md w-full mx-auto">
        <div className="text-center mb-8">
          <Link to="/" className="font-display text-2xl font-bold text-[#183B2B]">
            KrishiMitra
          </Link>
          <h1 className="font-display text-2xl font-semibold text-[#183B2B] mt-4">Sign In to Your Farm</h1>
          <p className="text-sm text-[#14231B]/70 mt-1">
            Access personalized crop, weather, soil, and mandi advisories
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-[#183B2B]/10 p-6 sm:p-8">
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-xs font-medium text-[#14231B] mb-1.5">
                Email Address
              </label>
              <input
                id="login-email"
                type="email"
                {...register('email')}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#183B2B]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#347653]"
                placeholder="farmer@example.in"
              />
              {errors.email && <p className="text-xs text-red-600 mt-1">{errors.email.message}</p>}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="login-password" className="block text-xs font-medium text-[#14231B]">
                  Password
                </label>
                <Link to="/forgot-password" className="text-xs text-[#347653] hover:underline">
                  Forgot password?
                </Link>
              </div>
              <input
                id="login-password"
                type="password"
                {...register('password')}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#183B2B]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#347653]"
                placeholder="Enter your password"
              />
              {errors.password && <p className="text-xs text-red-600 mt-1">{errors.password.message}</p>}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-lg bg-[#183B2B] hover:bg-[#347653] disabled:opacity-60 text-white text-sm font-medium transition-colors"
            >
              {submitting ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          <div className="mt-5 pt-5 border-t border-[#183B2B]/10 space-y-2.5">
            <button
              type="button"
              onClick={fillDemoFarmer}
              className="w-full py-2 px-3 rounded-lg bg-[#E8F3E5] hover:bg-[#347653]/15 text-[#183B2B] text-xs font-medium transition-colors"
            >
              Fill Demo Farmer Credentials (Baramati, Maharashtra)
            </button>
            <div className="flex items-center justify-between text-xs text-[#14231B]/70 pt-1">
              <span>
                New farmer?{' '}
                <Link to="/register" className="text-[#347653] font-medium hover:underline">
                  Register here
                </Link>
              </span>
              <Link to="/admin-setup" className="text-[#183B2B] hover:underline">
                Admin Setup
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function RegisterPage() {
  const { register: registerFarmer } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<z.infer<typeof registerSchema>>({
    resolver: zodResolver(registerSchema),
    defaultValues: { state: 'Maharashtra', preferred_language: 'English' },
  });

  const onSubmit = async (values: z.infer<typeof registerSchema>) => {
    setSubmitting(true);
    try {
      await registerFarmer(values);
      showToast('Farmer account created successfully!', 'success');
      navigate('/dashboard');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Registration failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F7F3] py-10 px-4 sm:px-6 flex flex-col justify-center">
      <div className="max-w-xl w-full mx-auto">
        <div className="text-center mb-6">
          <Link to="/" className="font-display text-2xl font-bold text-[#183B2B]">
            KrishiMitra
          </Link>
          <h1 className="font-display text-2xl font-semibold text-[#183B2B] mt-3">Farmer Registration</h1>
          <p className="text-sm text-[#14231B]/70 mt-1">
            Set up your location and preferred advisory language
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-[#183B2B]/10 p-6 sm:p-8">
          <form onSubmit={handleSubmit(onSubmit)} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="reg-name" className="block text-xs font-medium text-[#14231B] mb-1.5">
                Full Name
              </label>
              <input
                id="reg-name"
                type="text"
                {...register('full_name')}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#183B2B]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#347653]"
                placeholder="e.g., Suresh Deshmukh"
              />
              {errors.full_name && <p className="text-xs text-red-600 mt-1">{errors.full_name.message}</p>}
            </div>

            <div>
              <label htmlFor="reg-email" className="block text-xs font-medium text-[#14231B] mb-1.5">
                Email Address
              </label>
              <input
                id="reg-email"
                type="email"
                {...register('email')}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#183B2B]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#347653]"
                placeholder="suresh@example.in"
              />
              {errors.email && <p className="text-xs text-red-600 mt-1">{errors.email.message}</p>}
            </div>

            <div>
              <label htmlFor="reg-phone" className="block text-xs font-medium text-[#14231B] mb-1.5">
                Phone Number
              </label>
              <input
                id="reg-phone"
                type="tel"
                {...register('phone')}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#183B2B]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#347653]"
                placeholder="9823012345"
              />
              {errors.phone && <p className="text-xs text-red-600 mt-1">{errors.phone.message}</p>}
            </div>

            <div>
              <label htmlFor="reg-state" className="block text-xs font-medium text-[#14231B] mb-1.5">
                State
              </label>
              <select
                id="reg-state"
                {...register('state')}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#183B2B]/20 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#347653]"
              >
                {INDIAN_STATES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="reg-district" className="block text-xs font-medium text-[#14231B] mb-1.5">
                District
              </label>
              <input
                id="reg-district"
                type="text"
                {...register('district')}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#183B2B]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#347653]"
                placeholder="e.g., Nashik"
              />
              {errors.district && <p className="text-xs text-red-600 mt-1">{errors.district.message}</p>}
            </div>

            <div>
              <label htmlFor="reg-village" className="block text-xs font-medium text-[#14231B] mb-1.5">
                Village / Taluka
              </label>
              <input
                id="reg-village"
                type="text"
                {...register('village')}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#183B2B]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#347653]"
                placeholder="e.g., Niphad"
              />
              {errors.village && <p className="text-xs text-red-600 mt-1">{errors.village.message}</p>}
            </div>

            <div>
              <label htmlFor="reg-lang" className="block text-xs font-medium text-[#14231B] mb-1.5">
                Preferred Language
              </label>
              <select
                id="reg-lang"
                {...register('preferred_language')}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#183B2B]/20 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#347653]"
              >
                {LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="reg-password" className="block text-xs font-medium text-[#14231B] mb-1.5">
                Password
              </label>
              <input
                id="reg-password"
                type="password"
                {...register('password')}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#183B2B]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#347653]"
                placeholder="Minimum 6 characters"
              />
              {errors.password && <p className="text-xs text-red-600 mt-1">{errors.password.message}</p>}
            </div>

            <div className="sm:col-span-2 pt-2">
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-lg bg-[#183B2B] hover:bg-[#347653] disabled:opacity-60 text-white text-sm font-medium transition-colors"
              >
                {submitting ? 'Creating Account...' : 'Register Farmer Account'}
              </button>
            </div>
          </form>

          <p className="mt-5 text-center text-xs text-[#14231B]/70">
            Already registered?{' '}
            <Link to="/login" className="text-[#347653] font-medium hover:underline">
              Sign in here
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

export function ForgotPasswordPage() {
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [step, setStep] = useState<'request' | 'reset'>('request');
  const [hasDemoToken, setHasDemoToken] = useState(false);

  const requestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ message: string; demo_reset_token?: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      showToast(res.message, 'info');
      if (res.demo_reset_token) {
        setResetToken(res.demo_reset_token);
        setHasDemoToken(true);
      } else {
        setHasDemoToken(false);
      }
      setStep('reset');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Request failed', 'error');
    }
  };

  const confirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ email, reset_token: resetToken, new_password: newPassword }),
      });
      showToast(res.message, 'success');
      navigate('/login');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Reset failed', 'error');
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F7F3] flex flex-col justify-center px-4">
      <div className="max-w-md w-full mx-auto bg-white rounded-2xl border border-[#183B2B]/10 p-6 sm:p-8">
        <h1 className="font-display text-xl font-semibold text-[#183B2B]">
          {step === 'request' ? 'Forgot Password' : 'Reset Password'}
        </h1>
        {step === 'request' ? (
          <form onSubmit={requestReset} className="mt-4 space-y-4">
            <div>
              <label htmlFor="fp-email" className="block text-xs font-medium mb-1">
                Registered Email
              </label>
              <input
                id="fp-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#183B2B]/20 text-sm"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-[#183B2B] text-white text-sm font-medium"
            >
              Send Reset Token
            </button>
          </form>
        ) : (
          <form onSubmit={confirmReset} className="mt-4 space-y-4">
            {!hasDemoToken && (
              <p className="text-xs bg-amber-50 border border-amber-200 text-amber-900 rounded-lg p-3">
                Production mode hides inline reset tokens. Enter the token delivered to your administrator or configure outbound email delivery before relying on self-service resets.
              </p>
            )}
            <div>
              <label htmlFor="rp-token" className="block text-xs font-medium mb-1">
                Reset Token
              </label>
              <input
                id="rp-token"
                type="text"
                required
                value={resetToken}
                onChange={(e) => setResetToken(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#183B2B]/20 text-sm font-mono"
              />
            </div>
            <div>
              <label htmlFor="rp-pass" className="block text-xs font-medium mb-1">
                New Password
              </label>
              <input
                id="rp-pass"
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#183B2B]/20 text-sm"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-[#183B2B] text-white text-sm font-medium"
            >
              Update Password
            </button>
          </form>
        )}
        <div className="mt-4 text-center">
          <Link to="/login" className="text-xs text-[#347653] hover:underline">
            Back to Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}

export function AdminSetupPage() {
  const { setSession } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [status, setStatus] = useState<{ hasAdmin: boolean; envPasscodeConfigured: boolean } | null>(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passcode, setPasscode] = useState('');

  useEffect(() => {
    apiRequest<{ hasAdmin: boolean; envPasscodeConfigured: boolean }>('/api/admin/bootstrap-status')
      .then(setStatus)
      .catch(() => {});
  }, []);

  const handleBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ access_token: string; refresh_token: string; user: User }>(
        '/api/admin/bootstrap',
        {
          method: 'POST',
          body: JSON.stringify({ full_name: fullName, email, password, passcode }),
        }
      );
      setSession(res.access_token, res.refresh_token, res.user);
      showToast('Admin account initialized!', 'success');
      navigate('/admin');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Admin setup failed', 'error');
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F7F3] flex flex-col justify-center px-4">
      <div className="max-w-md w-full mx-auto bg-white rounded-2xl border border-[#183B2B]/10 p-6 sm:p-8">
        <h1 className="font-display text-xl font-semibold text-[#183B2B]">First-Run Admin Account Setup</h1>
        {!status ? (
          <p className="text-sm text-[#14231B]/65 mt-3">Checking admin initialization status...</p>
        ) : status.hasAdmin ? (
          <div className="mt-4 space-y-4">
            <p className="text-sm text-[#14231B]/80">
              An administrator account is already active. Please sign in with your administrator credentials.
            </p>
            <Link
              to="/login"
              className="block w-full py-2.5 rounded-lg bg-[#183B2B] text-white text-sm font-medium text-center"
            >
              Go to Sign In
            </Link>
          </div>
        ) : (
          <form onSubmit={handleBootstrap} className="mt-4 space-y-4">
            <p className="text-xs text-[#14231B]/70">
              No administrator account exists yet. Create the initial admin account to manage ICAR knowledge documents and system analytics.
            </p>
            <div>
              <label htmlFor="adm-name" className="block text-xs font-medium mb-1">
                Admin Full Name
              </label>
              <input
                id="adm-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3.5 py-2 rounded-lg border border-[#183B2B]/20 text-sm"
                placeholder="Dr. Ananya Rao"
              />
            </div>
            <div>
              <label htmlFor="adm-email" className="block text-xs font-medium mb-1">
                Admin Email
              </label>
              <input
                id="adm-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2 rounded-lg border border-[#183B2B]/20 text-sm"
                placeholder="admin@krishimitra.in"
              />
            </div>
            <div>
              <label htmlFor="adm-pass" className="block text-xs font-medium mb-1">
                Password (8+ characters)
              </label>
              <input
                id="adm-pass"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2 rounded-lg border border-[#183B2B]/20 text-sm"
              />
            </div>
            {status.envPasscodeConfigured && (
              <div>
                <label htmlFor="adm-code" className="block text-xs font-medium mb-1">
                  Server Bootstrap Passcode
                </label>
                <input
                  id="adm-code"
                  type="password"
                  required
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg border border-[#183B2B]/20 text-sm"
                />
              </div>
            )}
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-[#183B2B] hover:bg-[#347653] text-white text-sm font-medium"
            >
              Claim Administrator Access
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
