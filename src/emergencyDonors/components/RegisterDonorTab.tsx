import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellOff,
  Calendar,
  CheckCircle2,
  ShieldCheck,
  Smartphone,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { Language } from '../../types';
import { LANGUAGE_LABELS, t } from '../../i18n/translations';
import { BLOOD_GROUPS, DONATION_RULES_CONFIG } from '../config';
import {
  evaluateDonorEligibility,
  getFirstName,
  maskPhoneNumber,
  normalizeMobile,
} from '../logic';
import {
  BloodDonor,
  BloodGroup,
  BloodRequest,
  ContactChannel,
  DonorSex,
  EligibilityQuestions,
} from '../types';

interface RegisterDonorTabProps {
  language: Language;
  donors: BloodDonor[];
  requests: BloodRequest[];
  myDonorId: string | null;
  onSelectMyDonorId: (id: string | null) => void;
  onAddDonor: (donor: BloodDonor) => void;
  onUpdateDonor: (donor: BloodDonor) => void;
  onDeleteDonor: (donorId: string) => void;
}

export const RegisterDonorTab: React.FC<RegisterDonorTabProps> = ({
  language,
  donors,
  requests,
  myDonorId,
  onSelectMyDonorId,
  onAddDonor,
  onUpdateDonor,
  onDeleteDonor,
}) => {
  const [subView, setSubView] = useState<'register' | 'profile'>('register');

  // Registration form fields
  const [fullName, setFullName] = useState('');
  const [age, setAge] = useState('28');
  const [sex, setSex] = useState<DonorSex>('male');
  const [weightKg, setWeightKg] = useState('65');
  const [bloodGroup, setBloodGroup] = useState<BloodGroup>('O+');
  const [city, setCity] = useState('Bengaluru');
  const [area, setArea] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [mobile, setMobile] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState<Language>(language);
  const [preferredChannel, setPreferredChannel] = useState<ContactChannel>('whatsapp');
  const [lastDonationDate, setLastDonationDate] = useState('');
  const [availableNow, setAvailableNow] = useState(true);
  const [availabilityRadiusKm, setAvailabilityRadiusKm] = useState(10);

  // Eligibility self-check
  const [questions, setQuestions] = useState<EligibilityQuestions>({
    noFeverOrInfection: true,
    notPregnantOrBreastfeeding: true,
    noRecentProcedure6Months: true,
    noOngoingDisqualifyingTreatment: true,
  });

  // Mock OTP
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [mobileVerified, setMobileVerified] = useState(false);
  const [otpMsg, setOtpMsg] = useState('');

  // Consents
  const [consentContact, setConsentContact] = useState(false);
  const [consentPublicFirstName, setConsentPublicFirstName] = useState(false);
  const [formError, setFormError] = useState('');
  const [savedNotice, setSavedNotice] = useState('');

  // Profile dashboard states
  const [newDonationDateInput, setNewDonationDateInput] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const liveEligibility = useMemo(
    () =>
      evaluateDonorEligibility(
        {
          age: Number(age),
          sex,
          weightKg: Number(weightKg),
          lastDonationDate: lastDonationDate || undefined,
        },
        questions,
        DONATION_RULES_CONFIG
      ),
    [age, sex, weightKg, lastDonationDate, questions]
  );

  const myDonor = useMemo(() => {
    if (!myDonorId) return null;
    return donors.find((d) => d.id === myDonorId) ?? null;
  }, [donors, myDonorId]);

  const myDonorEligibility = useMemo(() => {
    if (!myDonor) return null;
    return evaluateDonorEligibility(
      {
        age: myDonor.age,
        sex: myDonor.sex,
        weightKg: myDonor.weightKg,
        lastDonationDate: myDonor.lastDonationDate,
      },
      myDonor.eligibilityQuestions,
      DONATION_RULES_CONFIG
    );
  }, [myDonor]);

  const myPastRequests = useMemo(() => {
    if (!myDonor) return [];
    return requests.filter(
      (r) =>
        r.confirmedResponses.some((resp) => resp.donorId === myDonor.id) ||
        r.notifiedDonorIds.includes(myDonor.id)
    );
  }, [myDonor, requests]);

  const handleSendOtp = () => {
    if (normalizeMobile(mobile).length < 10) {
      setOtpMsg('Enter a valid 10-digit mobile number first.');
      return;
    }
    setOtpSent(true);
    setMobileVerified(false);
    setOtpMsg('Demo OTP sent (enter 1234 to verify).');
  };

  const handleVerifyOtp = () => {
    if (otpCode.trim() === '1234') {
      setMobileVerified(true);
      setOtpMsg('');
    } else {
      setOtpMsg('Invalid demo OTP. Enter 1234.');
    }
  };

  const handleRegisterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setSavedNotice('');

    if (!fullName.trim() || !city.trim() || !area.trim() || normalizeMobile(mobile).length < 10) {
      setFormError('Please fill full name, city, area, and a valid 10-digit mobile number.');
      return;
    }
    if (!mobileVerified) {
      setFormError('Please verify your mobile number using the demo OTP (1234).');
      return;
    }
    if (!consentContact || !consentPublicFirstName) {
      setFormError('Please agree to both donor consent checkboxes before registering.');
      return;
    }

    const newDonor: BloodDonor = {
      id: `edon-${Date.now()}`,
      fullName: fullName.trim(),
      age: Number(age) || 18,
      sex,
      weightKg: Number(weightKg) || 45,
      bloodGroup,
      city: city.trim(),
      area: area.trim(),
      pinCode: pinCode.trim(),
      mobile: mobile.trim(),
      mobileVerified: true,
      preferredLanguage,
      preferredChannel,
      lastDonationDate: lastDonationDate || undefined,
      availableNow,
      alertsPaused: false,
      availabilityRadiusKm: Number(availabilityRadiusKm) || 10,
      eligibilityQuestions: questions,
      consentContact: true,
      consentPublicFirstName: true,
      createdAt: new Date().toISOString(),
    };

    onAddDonor(newDonor);
    onSelectMyDonorId(newDonor.id);
    setSubView('profile');
    setSavedNotice('Blood donor profile registered. Thank you for volunteering.');
  };

  const handleRecordDonation = () => {
    if (!myDonor || !newDonationDateInput) return;
    onUpdateDonor({
      ...myDonor,
      lastDonationDate: newDonationDateInput,
      availableNow: false,
    });
    setSavedNotice(`Donation date recorded (${newDonationDateInput}). Next eligible date recalculated.`);
  };

  return (
    <div className="space-y-6">
      {/* Sub-view Switcher: Register Form vs My Donor Profile */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div role="tablist" className="inline-flex rounded-lg border border-slate-300 bg-slate-100 p-1">
          <button
            type="button"
            role="tab"
            aria-selected={subView === 'register'}
            onClick={() => setSubView('register')}
            className={`min-h-10 rounded-md px-4 py-2 text-base font-semibold transition-colors whitespace-nowrap ${
              subView === 'register'
                ? 'bg-teal-700 text-white'
                : 'text-slate-700 hover:text-slate-900'
            }`}
          >
            {t(language, 'edRegisterTabNew')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subView === 'profile'}
            onClick={() => setSubView('profile')}
            className={`min-h-10 rounded-md px-4 py-2 text-base font-semibold transition-colors whitespace-nowrap ${
              subView === 'profile'
                ? 'bg-slate-900 text-white'
                : 'text-slate-700 hover:text-slate-900'
            }`}
          >
            {t(language, 'edRegisterTabProfile')}
          </button>
        </div>

        <p className="text-base text-slate-600 font-mono-tabular">
          {donors.length} registered voluntary donors in network
        </p>
      </div>

      {savedNotice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg border border-teal-300 bg-teal-50 px-4 py-3 text-base font-medium text-teal-900"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0 text-teal-700" aria-hidden="true" />
          <span>{savedNotice}</span>
        </div>
      )}

      {subView === 'register' ? (
        <form
          onSubmit={handleRegisterSubmit}
          className="rounded-xl border border-slate-200 bg-white p-6 space-y-6"
          noValidate
        >
          {formError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-base font-medium text-red-900"
            >
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" aria-hidden="true" />
              <span>{formError}</span>
            </div>
          )}

          {/* Basic Donor Details */}
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <div className="sm:col-span-2 lg:col-span-1">
              <label htmlFor="ed-donor-name" className="block text-base font-semibold text-slate-800">
                {t(language, 'edFullName')} *
              </label>
              <input
                id="ed-donor-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Karthik Subramanian"
                className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-teal-700 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="ed-donor-age" className="block text-base font-semibold text-slate-800">
                {t(language, 'edAge')} *
              </label>
              <input
                id="ed-donor-age"
                type="number"
                min={14}
                max={80}
                value={age}
                onChange={(e) => setAge(e.target.value)}
                className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base font-mono-tabular text-slate-900 focus:border-teal-700 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="ed-donor-sex" className="block text-base font-semibold text-slate-800">
                {t(language, 'edSex')} *
              </label>
              <select
                id="ed-donor-sex"
                value={sex}
                onChange={(e) => setSex(e.target.value as DonorSex)}
                className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-teal-700 focus:outline-none"
              >
                <option value="male">{t(language, 'edSexMale')}</option>
                <option value="female">{t(language, 'edSexFemale')}</option>
                <option value="other">{t(language, 'edSexOther')}</option>
              </select>
            </div>

            <div>
              <label htmlFor="ed-donor-weight" className="block text-base font-semibold text-slate-800">
                {t(language, 'edWeightKg')} *
              </label>
              <input
                id="ed-donor-weight"
                type="number"
                min={30}
                max={180}
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base font-mono-tabular text-slate-900 focus:border-teal-700 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="ed-donor-bg" className="block text-base font-semibold text-slate-800">
                {t(language, 'edBloodGroup')} *
              </label>
              <select
                id="ed-donor-bg"
                value={bloodGroup}
                onChange={(e) => setBloodGroup(e.target.value as BloodGroup)}
                className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base font-mono-tabular text-slate-900 focus:border-teal-700 focus:outline-none"
              >
                {BLOOD_GROUPS.map((bg) => (
                  <option key={bg} value={bg}>
                    {bg}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="ed-donor-last" className="block text-base font-semibold text-slate-800">
                {t(language, 'edLastDonationDate')}
              </label>
              <input
                id="ed-donor-last"
                type="date"
                value={lastDonationDate}
                onChange={(e) => setLastDonationDate(e.target.value)}
                className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base font-mono-tabular text-slate-900 focus:border-teal-700 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="ed-donor-city" className="block text-base font-semibold text-slate-800">
                {t(language, 'edCity')} *
              </label>
              <input
                id="ed-donor-city"
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-teal-700 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="ed-donor-area" className="block text-base font-semibold text-slate-800">
                {t(language, 'edArea')} *
              </label>
              <input
                id="ed-donor-area"
                type="text"
                value={area}
                onChange={(e) => setArea(e.target.value)}
                placeholder="e.g. Indiranagar"
                className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-teal-700 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="ed-donor-pin" className="block text-base font-semibold text-slate-800">
                {t(language, 'edPinCode')}
              </label>
              <input
                id="ed-donor-pin"
                type="text"
                maxLength={6}
                value={pinCode}
                onChange={(e) => setPinCode(e.target.value.replace(/[^0-9]/g, ''))}
                placeholder="560038"
                className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base font-mono-tabular text-slate-900 focus:border-teal-700 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="ed-donor-lang" className="block text-base font-semibold text-slate-800">
                {t(language, 'edPreferredLanguage')}
              </label>
              <select
                id="ed-donor-lang"
                value={preferredLanguage}
                onChange={(e) => setPreferredLanguage(e.target.value as Language)}
                className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-teal-700 focus:outline-none"
              >
                {(['en', 'hi', 'kn', 'ta', 'te'] as Language[]).map((code) => (
                  <option key={code} value={code}>
                    {LANGUAGE_LABELS[code]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="ed-donor-channel" className="block text-base font-semibold text-slate-800">
                {t(language, 'edPreferredChannel')}
              </label>
              <select
                id="ed-donor-channel"
                value={preferredChannel}
                onChange={(e) => setPreferredChannel(e.target.value as ContactChannel)}
                className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-teal-700 focus:outline-none"
              >
                <option value="whatsapp">WhatsApp</option>
                <option value="sms">SMS</option>
                <option value="both">Both (WhatsApp + SMS)</option>
              </select>
            </div>

            <div>
              <label htmlFor="ed-donor-radius" className="block text-base font-semibold text-slate-800">
                {t(language, 'edRadiusKm')}
              </label>
              <select
                id="ed-donor-radius"
                value={availabilityRadiusKm}
                onChange={(e) => setAvailabilityRadiusKm(Number(e.target.value))}
                className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base font-mono-tabular text-slate-900 focus:border-teal-700 focus:outline-none"
              >
                {[5, 10, 15, 25, 40].map((km) => (
                  <option key={km} value={km}>
                    {km} km
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Mobile & Mock OTP Verification */}
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3">
            <div className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Smartphone className="h-5 w-5 text-teal-700" aria-hidden="true" />
              <span>{t(language, 'edOtpVerifyTitle')}</span>
            </div>
            <div className="grid gap-3 sm:grid-cols-3 items-end">
              <div>
                <label htmlFor="ed-donor-mobile" className="block text-base font-semibold text-slate-800">
                  {t(language, 'edMobileNumber')} *
                </label>
                <input
                  id="ed-donor-mobile"
                  type="tel"
                  value={mobile}
                  onChange={(e) => {
                    setMobile(e.target.value);
                    setMobileVerified(false);
                  }}
                  placeholder="+91 90000 12345"
                  className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-base font-mono-tabular text-slate-900"
                />
              </div>

              <div>
                <button
                  type="button"
                  onClick={handleSendOtp}
                  className="min-h-11 w-full rounded-lg border border-teal-700 bg-white px-4 py-2 text-base font-semibold text-teal-800 hover:bg-teal-50"
                >
                  {t(language, 'edSendDemoOtp')}
                </button>
              </div>

              {mobileVerified && (
                <div className="inline-flex min-h-11 items-center gap-2 font-semibold text-teal-800 text-base">
                  <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                  <span>{t(language, 'edOtpVerifiedBadge')}</span>
                </div>
              )}
            </div>

            {otpSent && !mobileVerified && (
              <div className="flex flex-wrap items-end gap-3 pt-2">
                <div className="w-48">
                  <label htmlFor="ed-donor-otp" className="block text-base font-medium text-slate-700">
                    {t(language, 'edEnterDemoOtp')}
                  </label>
                  <input
                    id="ed-donor-otp"
                    type="text"
                    maxLength={4}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="1234"
                    className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base font-mono-tabular tracking-widest text-slate-900"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleVerifyOtp}
                  className="min-h-11 rounded-lg bg-teal-700 px-4 py-2 text-base font-semibold text-white hover:bg-teal-800"
                >
                  {t(language, 'edVerifyOtpBtn')}
                </button>
              </div>
            )}

            {otpMsg && <p className="text-base font-medium text-slate-700">{otpMsg}</p>}
          </div>

          {/* Eligibility Self-Check */}
          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                {t(language, 'edEligibilityTitle')}
              </h3>
              <p className="mt-1 text-base text-slate-600">
                Default whole-blood donation gap: {DONATION_RULES_CONFIG.wholeBloodGapMonthsMen} months (men) /{' '}
                {DONATION_RULES_CONFIG.wholeBloodGapMonthsWomen} months (women).{' '}
                {t(language, 'edBankRulesNote')}
              </p>
            </div>

            <div className="space-y-3">
              {(
                [
                  ['noFeverOrInfection', t(language, 'edQNoFever')],
                  ['notPregnantOrBreastfeeding', t(language, 'edQNotPregnant')],
                  ['noRecentProcedure6Months', t(language, 'edQNoRecentProc')],
                  ['noOngoingDisqualifyingTreatment', t(language, 'edQNoTreatment')],
                ] as const
              ).map(([key, label]) => (
                <div
                  key={key}
                  className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3"
                >
                  <span className="text-base text-slate-800">{label}</span>
                  <div className="inline-flex rounded-lg border border-slate-300 bg-slate-50 p-0.5">
                    <button
                      type="button"
                      aria-pressed={questions[key]}
                      onClick={() => setQuestions((prev) => ({ ...prev, [key]: true }))}
                      className={`min-h-9 rounded-md px-3.5 py-1 text-base font-semibold ${
                        questions[key]
                          ? 'bg-teal-700 text-white'
                          : 'text-slate-700 hover:text-slate-900'
                      }`}
                    >
                      Yes
                    </button>
                    <button
                      type="button"
                      aria-pressed={!questions[key]}
                      onClick={() => setQuestions((prev) => ({ ...prev, [key]: false }))}
                      className={`min-h-9 rounded-md px-3.5 py-1 text-base font-semibold ${
                        !questions[key]
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-700 hover:text-slate-900'
                      }`}
                    >
                      No
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Live Friendly Eligibility Result */}
            <div
              role="status"
              className={`rounded-lg border p-4 text-base ${
                liveEligibility.status === 'eligible'
                  ? 'border-teal-300 bg-teal-50 text-teal-950'
                  : liveEligibility.status === 'ask_doctor'
                  ? 'border-amber-300 bg-amber-50 text-amber-950'
                  : 'border-red-200 bg-red-50 text-red-950'
              }`}
            >
              <p className="font-bold">
                {liveEligibility.status === 'eligible'
                  ? t(language, 'edEligEligible')
                  : liveEligibility.status === 'ask_doctor'
                  ? t(language, 'edEligAskDoctor')
                  : t(language, 'edEligNotEligible')}
              </p>
              {liveEligibility.reasons.length > 0 && (
                <ul className="mt-1.5 list-disc pl-5 space-y-1">
                  {liveEligibility.reasons.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              )}
              {liveEligibility.nextEligibleDate && (
                <p className="mt-2 font-mono-tabular font-semibold">
                  {t(language, 'edEligNextDateLabel')} {liveEligibility.nextEligibleDate}
                </p>
              )}
              <p className="mt-2 text-base opacity-90">{t(language, 'edBankRulesNote')}</p>
            </div>
          </div>

          {/* Availability Toggle & Consents */}
          <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={availableNow}
                onChange={(e) => setAvailableNow(e.target.checked)}
                className="mt-1 h-5 w-5 rounded border-slate-400 text-teal-700"
              />
              <span className="text-base font-semibold text-slate-900">
                {t(language, 'edAvailableToggle')}
              </span>
            </label>
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={consentContact}
                onChange={(e) => setConsentContact(e.target.checked)}
                className="mt-1 h-5 w-5 rounded border-slate-400 text-teal-700"
              />
              <span className="text-base text-slate-800">{t(language, 'edConsentContact')} *</span>
            </label>
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={consentPublicFirstName}
                onChange={(e) => setConsentPublicFirstName(e.target.checked)}
                className="mt-1 h-5 w-5 rounded border-slate-400 text-teal-700"
              />
              <span className="text-base text-slate-800">
                {t(language, 'edConsentPublicArea')} *
              </span>
            </label>
          </div>

          <button
            type="submit"
            className="inline-flex min-h-12 items-center gap-2 rounded-lg bg-teal-700 px-6 py-3 text-base font-bold text-white hover:bg-teal-800"
          >
            <UserCheck className="h-5 w-5" aria-hidden="true" />
            <span>{t(language, 'edSaveDonorBtn')}</span>
          </button>
        </form>
      ) : (
        /* MY DONOR PROFILE DASHBOARD */
        <div className="space-y-6">
          {/* Demo Profile Switcher so reviewers can inspect any registered donor */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
            <label htmlFor="ed-switch-donor" className="text-base font-semibold text-slate-800">
              Active Donor Profile:
            </label>
            <select
              id="ed-switch-donor"
              value={myDonorId || ''}
              onChange={(e) => {
                onSelectMyDonorId(e.target.value || null);
                setConfirmDeleteOpen(false);
              }}
              className="min-h-11 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900"
            >
              <option value="">-- None selected --</option>
              {donors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.fullName} ({d.bloodGroup} · {d.area})
                </option>
              ))}
            </select>
          </div>

          {!myDonor ? (
            <div className="rounded-xl border border-slate-200 bg-white p-6 text-center space-y-3">
              <p className="text-base text-slate-700">No donor profile is currently active.</p>
              <button
                type="button"
                onClick={() => setSubView('register')}
                className="min-h-11 rounded-lg bg-teal-700 px-5 py-2.5 text-base font-semibold text-white hover:bg-teal-800"
              >
                {t(language, 'edRegisterTabNew')}
              </button>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <h3 className="text-2xl font-bold text-slate-900">
                    {myDonor.fullName} ·{' '}
                    <span className="font-mono-tabular text-teal-800">{myDonor.bloodGroup}</span>
                  </h3>
                  <p className="mt-1 text-base text-slate-600">
                    {myDonor.area}, {myDonor.city} ({myDonor.pinCode || 'PIN n/a'}) · Public display:{' '}
                    <strong>{getFirstName(myDonor.fullName)}</strong> · Private mobile:{' '}
                    <span className="font-mono-tabular">{maskPhoneNumber(myDonor.mobile)}</span>
                  </p>
                  <p className="mt-1 text-base text-slate-600">
                    Preferred: {LANGUAGE_LABELS[myDonor.preferredLanguage]} ·{' '}
                    {myDonor.preferredChannel.toUpperCase()} · Radius: {myDonor.availabilityRadiusKm} km
                  </p>
                </div>

                {myDonorEligibility && (
                  <div
                    className={`rounded-lg border px-4 py-2.5 text-base font-semibold ${
                      myDonorEligibility.status === 'eligible'
                        ? 'border-teal-300 bg-teal-50 text-teal-900'
                        : 'border-amber-300 bg-amber-50 text-amber-900'
                    }`}
                  >
                    {myDonorEligibility.status === 'eligible'
                      ? t(language, 'edEligEligible')
                      : myDonorEligibility.nextEligibleDate
                      ? `${t(language, 'edEligNextDateLabel')} ${myDonorEligibility.nextEligibleDate}`
                      : t(language, 'edEligNotEligible')}
                  </div>
                )}
              </div>

              {/* Availability & Pause Alerts Controls */}
              <div className="grid gap-4 sm:grid-cols-2">
                <button
                  type="button"
                  aria-pressed={myDonor.availableNow}
                  onClick={() =>
                    onUpdateDonor({ ...myDonor, availableNow: !myDonor.availableNow })
                  }
                  className={`flex min-h-12 items-center justify-between rounded-lg border px-4 py-3 text-base font-semibold transition-colors ${
                    myDonor.availableNow
                      ? 'border-teal-700 bg-teal-50 text-teal-900'
                      : 'border-slate-300 bg-slate-50 text-slate-800'
                  }`}
                >
                  <span>{t(language, 'edAvailableToggle')}</span>
                  <span>{myDonor.availableNow ? 'ON' : 'OFF'}</span>
                </button>

                <button
                  type="button"
                  aria-pressed={myDonor.alertsPaused}
                  onClick={() =>
                    onUpdateDonor({ ...myDonor, alertsPaused: !myDonor.alertsPaused })
                  }
                  className={`flex min-h-12 items-center justify-between rounded-lg border px-4 py-3 text-base font-semibold transition-colors ${
                    myDonor.alertsPaused
                      ? 'border-amber-400 bg-amber-50 text-amber-950'
                      : 'border-slate-300 bg-white text-slate-800'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <BellOff className="h-4 w-4" aria-hidden="true" />
                    {t(language, 'edPauseAlertsToggle')}
                  </span>
                  <span>{myDonor.alertsPaused ? 'PAUSED' : 'ACTIVE'}</span>
                </button>
              </div>

              {/* Record New Donation Date */}
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <label
                  htmlFor="ed-record-donation-date"
                  className="flex items-center gap-2 text-base font-bold text-slate-900"
                >
                  <Calendar className="h-4 w-4 text-teal-700" aria-hidden="true" />
                  <span>{t(language, 'edRecordNewDonation')}</span>
                </label>
                <p className="mt-1 text-base text-slate-600">
                  Last recorded donation: <span className="font-mono-tabular">{myDonor.lastDonationDate || 'None recorded'}</span>
                </p>
                <div className="mt-3 flex flex-wrap gap-3">
                  <input
                    id="ed-record-donation-date"
                    type="date"
                    value={newDonationDateInput}
                    onChange={(e) => setNewDonationDateInput(e.target.value)}
                    className="min-h-11 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-base font-mono-tabular text-slate-900"
                  />
                  <button
                    type="button"
                    onClick={handleRecordDonation}
                    className="min-h-11 rounded-lg bg-slate-900 px-4 py-2 text-base font-semibold text-white hover:bg-slate-800"
                  >
                    {t(language, 'edSaveDonationDate')}
                  </button>
                </div>
              </div>

              {/* Past / Notified Requests */}
              <div>
                <h4 className="text-lg font-bold text-slate-900">
                  {t(language, 'edPastRequestsTitle')} ({myPastRequests.length})
                </h4>
                {myPastRequests.length === 0 ? (
                  <p className="mt-2 text-base text-slate-600">
                    No blood requests linked to this profile yet.
                  </p>
                ) : (
                  <div className="mt-3 divide-y divide-slate-200 border-t border-slate-200">
                    {myPastRequests.map((r) => (
                      <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-base">
                        <div>
                          <span className="font-mono-tabular font-bold text-slate-900">{r.id}</span> ·{' '}
                          <span className="font-semibold text-teal-800">{r.bloodGroupNeeded}</span> ·{' '}
                          {r.hospitalName}
                        </div>
                        <span className="font-semibold text-slate-700">{r.status}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Delete Profile with inline confirmation */}
              <div className="border-t border-slate-200 pt-4">
                {!confirmDeleteOpen ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteOpen(true)}
                    className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-red-300 bg-white px-4 py-2 text-base font-semibold text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    <span>{t(language, 'edDeleteProfileBtn')}</span>
                  </button>
                ) : (
                  <div className="flex flex-wrap items-center gap-3 rounded-lg border border-red-300 bg-red-50 p-4">
                    <span className="text-base font-semibold text-red-900">
                      Permanently remove {myDonor.fullName} from the donor registry?
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteDonor(myDonor.id);
                        setConfirmDeleteOpen(false);
                        setSavedNotice('Donor profile deleted.');
                      }}
                      className="min-h-11 rounded-lg bg-red-700 px-4 py-2 text-base font-semibold text-white hover:bg-red-800"
                    >
                      {t(language, 'edDeleteProfileConfirm')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteOpen(false)}
                      className="min-h-11 rounded-lg border border-slate-300 bg-white px-4 py-2 text-base font-semibold text-slate-800"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
