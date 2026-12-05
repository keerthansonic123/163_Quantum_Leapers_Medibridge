import React, { useState } from 'react';
import { AlertCircle, ArrowLeft, KeyRound, Phone, ShieldCheck, Smartphone, Stethoscope, UserRound } from 'lucide-react';
import { AuthSession, Doctor, Language, Patient, UserRole } from '../types';
import { t } from '../i18n/translations';

interface AuthScreenProps {
  role: UserRole;
  language: Language;
  doctors: Doctor[];
  patients: Patient[];
  onBackHome: () => void;
  onLoginSuccess: (session: AuthSession) => void;
  onOpenEmergencyDonors?: () => void;
}

function normalizePhone(val: string): string {
  return val.replace(/[^0-9]/g, '').slice(-10);
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  role,
  language,
  doctors,
  patients,
  onBackHome,
  onLoginSuccess,
  onOpenEmergencyDonors,
}) => {
  const [authMode, setAuthMode] = useState<'password' | 'otp'>('password');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [otpPhone, setOtpPhone] = useState('+91 99001 22334');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const cleanId = identifier.trim().toLowerCase();
    const cleanPhone = normalizePhone(identifier);

    if (!cleanId || !password.trim()) {
      setErrorMsg(t(language, 'invalidCreds'));
      return;
    }

    if (role === 'doctor') {
      const matched = doctors.find(
        (d) =>
          (d.email.toLowerCase() === cleanId ||
            (cleanPhone.length === 10 && normalizePhone(d.phone) === cleanPhone)) &&
          d.password === password
      );
      if (!matched) {
        setErrorMsg(t(language, 'invalidCreds'));
        return;
      }
      onLoginSuccess({ role: 'doctor', userId: matched.id });
    } else {
      const matched = patients.find(
        (p) =>
          (p.email.toLowerCase() === cleanId ||
            (cleanPhone.length === 10 && normalizePhone(p.phone) === cleanPhone)) &&
          p.password === password
      );
      if (!matched) {
        setErrorMsg(t(language, 'invalidCreds'));
        return;
      }
      onLoginSuccess({ role: 'patient', userId: matched.id });
    }
  };

  const handleSendOtp = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const cleanPhone = normalizePhone(otpPhone);
    const matched = patients.find((p) => normalizePhone(p.phone) === cleanPhone);
    if (!matched) {
      setErrorMsg(t(language, 'invalidCreds'));
      return;
    }
    setOtpSent(true);
  };

  const handleVerifyOtp = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const cleanPhone = normalizePhone(otpPhone);
    const matched = patients.find((p) => normalizePhone(p.phone) === cleanPhone);
    if (!matched || otpCode.trim() !== '1234') {
      setErrorMsg(t(language, 'invalidCreds'));
      return;
    }
    onLoginSuccess({ role: 'patient', userId: matched.id });
  };

  return (
    <main className="mx-auto max-w-lg px-4 py-8 sm:px-6 sm:py-12">
      <button
        type="button"
        onClick={onBackHome}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>{t(language, 'backToHome')}</span>
      </button>

      <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
            {role === 'doctor' ? (
              <Stethoscope className="h-5 w-5" aria-hidden="true" />
            ) : (
              <UserRound className="h-5 w-5" aria-hidden="true" />
            )}
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              {role === 'doctor' ? t(language, 'doctorLoginTitle') : t(language, 'patientLoginTitle')}
            </h1>
            <p className="mt-0.5 text-xs text-slate-600">
              {role === 'doctor' ? t(language, 'doctorLoginSubtitle') : t(language, 'patientLoginSubtitle')}
            </p>
          </div>
        </div>

        {/* Patient Auth Mode Switcher: Password vs OTP */}
        {role === 'patient' && (
          <div className="mt-6 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setAuthMode('password');
                setErrorMsg('');
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-medium transition-colors ${
                authMode === 'password'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t(language, 'loginWithPassword')}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('otp');
                setErrorMsg('');
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-medium transition-colors ${
                authMode === 'otp'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t(language, 'loginWithOtp')}</span>
            </button>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
          >
            {errorMsg}
          </div>
        )}

        {authMode === 'password' ? (
          <form onSubmit={handlePasswordSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="auth-identifier" className="block text-xs font-medium text-slate-700">
                {t(language, 'emailOrPhone')}
              </label>
              <input
                id="auth-identifier"
                type="text"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder={role === 'doctor' ? 'priya.nair@medibridge.org' : '+91 99001 22334'}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-xs font-medium text-slate-700">
                {t(language, 'password')}
              </label>
              <input
                id="auth-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              className="w-full rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 transition-colors"
            >
              {t(language, 'signIn')}
            </button>
          </form>
        ) : (
          <div className="mt-6 space-y-4">
            <form onSubmit={handleSendOtp} className="space-y-3">
              <div>
                <label htmlFor="otp-phone" className="block text-xs font-medium text-slate-700">
                  {t(language, 'emailOrPhone')}
                </label>
                <input
                  id="otp-phone"
                  type="tel"
                  value={otpPhone}
                  onChange={(e) => setOtpPhone(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-mono-tabular text-slate-900 focus:border-teal-700 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-lg border border-teal-700 bg-teal-50 px-4 py-2.5 text-sm font-semibold text-teal-800 hover:bg-teal-100 transition-colors"
              >
                {t(language, 'sendOtp')}
              </button>
            </form>

            {otpSent && (
              <form onSubmit={handleVerifyOtp} className="space-y-3 border-t border-slate-200 pt-4">
                <p className="text-xs font-medium text-teal-800">{t(language, 'otpSentMsg')}</p>
                <div>
                  <label htmlFor="otp-code" className="block text-xs font-medium text-slate-700">
                    {t(language, 'enterOtp')}
                  </label>
                  <input
                    id="otp-code"
                    type="text"
                    maxLength={4}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="1234"
                    className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-center text-base font-mono-tabular tracking-widest text-slate-900 focus:border-teal-700 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 transition-colors"
                >
                  {t(language, 'verifyOtp')}
                </button>
              </form>
            )}
          </div>
        )}

        {/* One-Click Demo Credentials for Judges */}
        <div className="mt-7 border-t border-slate-200 pt-5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            <ShieldCheck className="h-4 w-4 text-teal-700" aria-hidden="true" />
            <span>{t(language, 'demoCredentialsTitle')}</span>
          </div>

          <div className="mt-3 space-y-2">
            {role === 'doctor' ? (
              <>
                <button
                  type="button"
                  onClick={() => onLoginSuccess({ role: 'doctor', userId: 'doc-1' })}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left text-xs font-medium text-slate-800 hover:border-teal-700 hover:bg-teal-50/40 transition-colors"
                >
                  {t(language, 'useDemoDoctor1')}
                </button>
                <button
                  type="button"
                  onClick={() => onLoginSuccess({ role: 'doctor', userId: 'doc-2' })}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left text-xs font-medium text-slate-800 hover:border-teal-700 hover:bg-teal-50/40 transition-colors"
                >
                  {t(language, 'useDemoDoctor2')}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onLoginSuccess({ role: 'patient', userId: 'pat-1' })}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left text-xs font-medium text-slate-800 hover:border-teal-700 hover:bg-teal-50/40 transition-colors"
                >
                  {t(language, 'useDemoPatientRural')}
                </button>
                <button
                  type="button"
                  onClick={() => onLoginSuccess({ role: 'patient', userId: 'pat-3' })}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left text-xs font-medium text-slate-800 hover:border-teal-700 hover:bg-teal-50/40 transition-colors"
                >
                  {t(language, 'useDemoPatientUrban')}
                </button>
              </>
            )}
          </div>
        </div>
      </section>

      {onOpenEmergencyDonors && (
        <div className="mt-5 rounded-2xl border border-red-200 bg-white p-4 space-y-3">
          <button
            type="button"
            onClick={onOpenEmergencyDonors}
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-red-700 px-4 py-3 text-base font-bold text-white hover:bg-red-800 transition-colors"
          >
            <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{t(language, 'emergencyDonorBtn')}</span>
          </button>
          <div className="grid grid-cols-2 gap-2">
            <a
              href="tel:108"
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-base font-semibold text-red-800 hover:bg-red-100 whitespace-nowrap"
            >
              <Phone className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t(language, 'emergencyCall108Short')}</span>
            </a>
            <a
              href="tel:112"
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-base font-semibold text-slate-900 hover:bg-slate-100 whitespace-nowrap"
            >
              <Phone className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t(language, 'emergencyCall112Short')}</span>
            </a>
          </div>
          <p className="text-center text-base text-slate-600">
            {t(language, 'emergencyNoLoginHint')}
          </p>
        </div>
      )}
    </main>
  );
};
