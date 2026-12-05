import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Flag,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { Language } from '../../types';
import { LANGUAGE_LABELS, t } from '../../i18n/translations';
import { PhoneFramePreview } from '../../components/PhoneFramePreview';
import {
  BLOOD_GROUPS,
  CAN_DONATE_TO_BY_DONOR,
  DONATION_RULES_CONFIG,
} from '../config';
import {
  canCreateRequestForMobile,
  getFirstName,
  maskPhoneNumber,
  normalizeMobile,
  rankMatchingDonors,
} from '../logic';
import { notifyMatchingDonorsForRequest } from '../notifier';
import {
  BloodComponent,
  BloodDonor,
  BloodRequest,
  DonorResponse,
  EmergencyAlertRecord,
  NeededBloodGroup,
  RequestStatus,
  RequestUrgency,
} from '../types';

interface NeedBloodTabProps {
  language: Language;
  donors: BloodDonor[];
  requests: BloodRequest[];
  alerts: EmergencyAlertRecord[];
  selectedRequestId: string | null;
  onSelectRequestId: (id: string | null) => void;
  onCreateRequest: (req: BloodRequest, newAlerts: EmergencyAlertRecord[]) => void;
  onUpdateRequest: (req: BloodRequest) => void;
  onOpenReport: (targetType: 'request' | 'donor', targetId: string, targetLabel: string) => void;
}

const TRACKER_STEPS: RequestStatus[] = [
  'Open',
  'Donors notified',
  'Donor confirmed',
  'Fulfilled',
];

function formatExpiry(expiresAt: string): string {
  const diffMs = new Date(expiresAt).getTime() - Date.now();
  if (diffMs <= 0) return 'Expired';
  const hrs = Math.floor(diffMs / 3600000);
  const mins = Math.floor((diffMs % 3600000) / 60000);
  return `${hrs}h ${mins}m left`;
}

export const NeedBloodTab: React.FC<NeedBloodTabProps> = ({
  language,
  donors,
  requests,
  alerts,
  selectedRequestId,
  onSelectRequestId,
  onCreateRequest,
  onUpdateRequest,
  onOpenReport,
}) => {
  const [patientName, setPatientName] = useState('');
  const [bloodGroupNeeded, setBloodGroupNeeded] = useState<NeededBloodGroup>('O+');
  const [component, setComponent] = useState<BloodComponent>('whole_blood');
  const [unitsNeeded, setUnitsNeeded] = useState(1);
  const [urgency, setUrgency] = useState<RequestUrgency>('critical');
  const [hospitalName, setHospitalName] = useState('');
  const [city, setCity] = useState('Bengaluru');
  const [pinCode, setPinCode] = useState('');
  const [geoCoords, setGeoCoords] = useState<{ lat: number; lng: number } | undefined>(undefined);
  const [geoStatus, setGeoStatus] = useState('');
  const [requesterName, setRequesterName] = useState('');
  const [requesterMobile, setRequesterMobile] = useState('');
  const [relationship, setRelationship] = useState('');
  const [note, setNote] = useState('');
  const [hospitalOrDoctorRef, setHospitalOrDoctorRef] = useState('');
  const [genuineConfirmed, setGenuineConfirmed] = useState(false);
  const [formError, setFormError] = useState('');
  const [showCompatTable, setShowCompatTable] = useState(false);
  const [selectedAlertIdx, setSelectedAlertIdx] = useState(0);

  const activeRequest = useMemo(() => {
    if (!selectedRequestId) return null;
    return requests.find((r) => r.id === selectedRequestId) ?? null;
  }, [requests, selectedRequestId]);

  const rankedMatches = useMemo(() => {
    if (!activeRequest) return [];
    return rankMatchingDonors(activeRequest, donors);
  }, [activeRequest, donors]);

  const requestAlerts = useMemo(() => {
    if (!activeRequest) return [];
    return alerts.filter((a) => a.requestId === activeRequest.id);
  }, [activeRequest, alerts]);

  const handleRequestLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoStatus('Location unavailable on this browser. Enter city or PIN code.');
      return;
    }
    setGeoStatus('Requesting permission...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoCoords({
          lat: Number(pos.coords.latitude.toFixed(4)),
          lng: Number(pos.coords.longitude.toFixed(4)),
        });
        setGeoStatus(
          `Location shared (${pos.coords.latitude.toFixed(3)}, ${pos.coords.longitude.toFixed(3)})`
        );
      },
      () => {
        setGeoStatus('Location permission not granted. Please enter city or PIN code.');
      },
      { timeout: 6000 }
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!patientName.trim() || !hospitalName.trim() || (!city.trim() && !pinCode.trim())) {
      setFormError('Please enter patient name, hospital name, and city or PIN code.');
      return;
    }
    if (!requesterName.trim() || normalizeMobile(requesterMobile).length < 10 || !relationship.trim()) {
      setFormError('Please enter requester name, valid 10-digit mobile number, and relationship.');
      return;
    }
    if (!genuineConfirmed) {
      setFormError('Please confirm this is a genuine medical need before submitting.');
      return;
    }

    const rateCheck = canCreateRequestForMobile(requests, requesterMobile);
    if (!rateCheck.allowed) {
      setFormError(t(language, 'edRateLimitError'));
      return;
    }

    const now = new Date();
    const expiresAt = new Date(
      now.getTime() + DONATION_RULES_CONFIG.defaultRequestExpiryHours * 3600 * 1000
    ).toISOString();
    const uniqueId = `REQ-BLD-${now.getFullYear()}-${String(
      Math.floor(100 + Math.random() * 899)
    )}`;

    const draftRequest: BloodRequest = {
      id: uniqueId,
      patientName: patientName.trim(),
      bloodGroupNeeded,
      component,
      unitsNeeded: Math.max(1, Math.min(10, Number(unitsNeeded) || 1)),
      urgency,
      hospitalName: hospitalName.trim(),
      city: city.trim() || 'Bengaluru',
      pinCode: pinCode.trim(),
      geoCoords,
      requesterName: requesterName.trim(),
      requesterMobile: requesterMobile.trim(),
      relationship: relationship.trim(),
      note: note.trim(),
      hospitalOrDoctorRef: hospitalOrDoctorRef.trim() || undefined,
      hospitalVerified: false, // Display-only until a doctor later confirms
      genuineConfirmed: true,
      status: 'Open',
      createdAt: now.toISOString(),
      expiresAt,
      notifiedDonorIds: [],
      confirmedResponses: [],
    };

    const matches = rankMatchingDonors(draftRequest, donors, DONATION_RULES_CONFIG, now);
    const notifySummary = notifyMatchingDonorsForRequest(
      draftRequest,
      matches,
      alerts,
      now
    );

    const finalRequest: BloodRequest = {
      ...draftRequest,
      notifiedDonorIds: notifySummary.notifiedDonorIds,
      status: notifySummary.notifiedDonorIds.length > 0 ? 'Donors notified' : 'Open',
    };

    onCreateRequest(finalRequest, notifySummary.newAlerts);
    onSelectRequestId(finalRequest.id);
    setSelectedAlertIdx(0);

    // Reset form fields cleanly
    setPatientName('');
    setHospitalName('');
    setPinCode('');
    setRequesterName('');
    setRequesterMobile('');
    setRelationship('');
    setNote('');
    setHospitalOrDoctorRef('');
    setGenuineConfirmed(false);
  };

  const handleSimulateTopDonorAccept = () => {
    if (!activeRequest) return;
    const eligibleAvailable = rankedMatches.find(
      (m) =>
        m.eligibility.status === 'eligible' &&
        m.donor.availableNow &&
        !activeRequest.confirmedResponses.some((r) => r.donorId === m.donor.id)
    );
    const fallbackMatch = rankedMatches.find(
      (m) => !activeRequest.confirmedResponses.some((r) => r.donorId === m.donor.id)
    );
    const chosen = eligibleAvailable ?? fallbackMatch;
    if (!chosen) return;

    const newResponse: DonorResponse = {
      id: `resp-${Date.now()}`,
      donorId: chosen.donor.id,
      donorFirstName: getFirstName(chosen.donor.fullName),
      donorBloodGroup: chosen.donor.bloodGroup,
      donorArea: `${chosen.donor.area}, ${chosen.donor.city}`,
      donorMobile: chosen.donor.mobile,
      approximateDistanceKm: chosen.approximateDistanceKm,
      confirmedTime: 'Within 45 minutes',
      confirmedPlace: `${activeRequest.hospitalName} Blood Bank`,
      respondedAt: new Date().toISOString(),
      contactRevealed: false,
    };

    onUpdateRequest({
      ...activeRequest,
      status: 'Donor confirmed',
      confirmedResponses: [...activeRequest.confirmedResponses, newResponse],
    });
  };

  const handleRevealDonorContact = (responseId: string) => {
    if (!activeRequest) return;
    onUpdateRequest({
      ...activeRequest,
      confirmedResponses: activeRequest.confirmedResponses.map((resp) =>
        resp.id === responseId ? { ...resp, contactRevealed: true } : resp
      ),
    });
  };

  const handleMarkFulfilled = () => {
    if (!activeRequest) return;
    onUpdateRequest({
      ...activeRequest,
      status: 'Fulfilled',
      completedAt: new Date().toISOString(),
    });
  };

  const handleNeedMoreDonors = () => {
    if (!activeRequest) return;
    onUpdateRequest({
      ...activeRequest,
      status: 'Donors notified',
    });
  };

  const handleCancelRequest = () => {
    if (!activeRequest) return;
    onUpdateRequest({
      ...activeRequest,
      status: 'Cancelled',
    });
  };

  const activeAlert = requestAlerts[selectedAlertIdx] ?? requestAlerts[0];
  const openSeedRequests = requests.filter(
    (r) => r.status === 'Open' || r.status === 'Donors notified' || r.status === 'Donor confirmed'
  );

  return (
    <div className="space-y-8">
      {/* Quick selector for tracking an existing open request or creating a new one */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            {activeRequest ? `${t(language, 'edRequestTrackerTitle')} — ${activeRequest.id}` : t(language, 'edNeedBloodHeading')}
          </h2>
          <p className="mt-1 text-base text-slate-600">
            {t(language, 'edNeedBloodDesc')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {activeRequest && (
            <button
              type="button"
              onClick={() => onSelectRequestId(null)}
              className="min-h-11 rounded-lg border border-slate-300 bg-white px-4 py-2 text-base font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
            >
              + New Blood Request
            </button>
          )}
          {!activeRequest && openSeedRequests.length > 0 && (
            <button
              type="button"
              onClick={() => onSelectRequestId(openSeedRequests[0].id)}
              className="min-h-11 rounded-lg border border-teal-700 bg-white px-4 py-2 text-base font-semibold text-teal-800 hover:bg-teal-50 whitespace-nowrap"
            >
              Track Open Request ({openSeedRequests[0].id})
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Blood Compatibility Helper */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <button
          type="button"
          aria-expanded={showCompatTable}
          onClick={() => setShowCompatTable((prev) => !prev)}
          className="flex w-full items-center justify-between px-5 py-4 text-left text-base font-semibold text-slate-900 hover:bg-slate-50"
        >
          <span>{t(language, 'edCompatHelperTitle')}</span>
          {showCompatTable ? (
            <ChevronUp className="h-5 w-5 text-slate-600" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-5 w-5 text-slate-600" aria-hidden="true" />
          )}
        </button>
        {showCompatTable && (
          <div className="border-t border-slate-200 px-5 py-4">
            <p className="mb-3 text-base text-slate-700">{t(language, 'edCompatHelperNote')}</p>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-base">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-800">
                    <th className="px-3 py-2 font-semibold">{t(language, 'edCompatDonorCol')}</th>
                    <th className="px-3 py-2 font-semibold">{t(language, 'edCompatCanDonateCol')}</th>
                  </tr>
                </thead>
                <tbody>
                  {BLOOD_GROUPS.map((bg) => (
                    <tr key={bg} className="border-b border-slate-100">
                      <td className="px-3 py-2 font-mono-tabular font-bold text-slate-900">{bg}</td>
                      <td className="px-3 py-2 font-mono-tabular text-slate-700">
                        {CAN_DONATE_TO_BY_DONOR[bg].join(', ')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* ACTIVE REQUEST TRACKER + SMART MATCHING + SAFE CONTACT + ALERTS */}
      {activeRequest ? (
        <div className="space-y-6">
          {/* Request Summary & Status Stepper */}
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-base text-slate-600">
                  <span className="font-mono-tabular font-bold text-slate-900">{activeRequest.id}</span>
                  <span aria-hidden="true">·</span>
                  <span className={activeRequest.urgency === 'critical' ? 'font-bold text-red-700' : 'font-semibold text-teal-800'}>
                    {activeRequest.urgency === 'critical'
                      ? t(language, 'edUrgencyCritical')
                      : activeRequest.urgency === 'urgent'
                      ? t(language, 'edUrgencyUrgent')
                      : t(language, 'edUrgencyPlanned')}
                  </span>
                  {activeRequest.hospitalVerified && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 font-semibold text-teal-800">
                        <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                        {t(language, 'edHospitalVerifiedBadge')}
                      </span>
                    </>
                  )}
                </div>
                <h3 className="mt-2 text-2xl font-bold text-slate-900">
                  {activeRequest.bloodGroupNeeded === 'unsure'
                    ? t(language, 'edBloodUnsure')
                    : activeRequest.bloodGroupNeeded}{' '}
                  ({activeRequest.component.replace('_', ' ')}) — {activeRequest.unitsNeeded} unit(s)
                </h3>
                <p className="mt-1 text-base text-slate-700">
                  {activeRequest.hospitalName}, {activeRequest.city}{' '}
                  {activeRequest.pinCode && `(${activeRequest.pinCode})`}
                </p>
                <p className="mt-1 text-base text-slate-600">
                  Patient: {getFirstName(activeRequest.patientName)} · Requester: {getFirstName(activeRequest.requesterName)} ({activeRequest.relationship})
                  {activeRequest.hospitalOrDoctorRef ? ` · Ref: ${activeRequest.hospitalOrDoctorRef}` : ''}
                </p>
                {activeRequest.note && (
                  <p className="mt-2 text-base text-slate-700">{activeRequest.note}</p>
                )}
              </div>

              <div className="flex flex-col items-start gap-2 sm:items-end">
                <div className="inline-flex items-center gap-1.5 text-base font-medium text-slate-700 font-mono-tabular">
                  <Clock className="h-4 w-4 text-slate-500" aria-hidden="true" />
                  <span>
                    {t(language, 'edExpiresIn')}: {formatExpiry(activeRequest.expiresAt)}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {activeRequest.status !== 'Cancelled' && activeRequest.status !== 'Fulfilled' && (
                    <button
                      type="button"
                      onClick={handleCancelRequest}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-red-300 bg-white px-4 py-2 text-base font-semibold text-red-700 hover:bg-red-50 whitespace-nowrap"
                    >
                      <XCircle className="h-4 w-4" aria-hidden="true" />
                      <span>{t(language, 'edCancelRequestBtn')}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      onOpenReport('request', activeRequest.id, `${activeRequest.id} (${activeRequest.hospitalName})`)
                    }
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-base font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Flag className="h-4 w-4" aria-hidden="true" />
                    <span>{t(language, 'edReportBtn')}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Simple Status Stepper */}
            <div className="mt-6 border-t border-slate-200 pt-5">
              {activeRequest.status === 'Cancelled' || activeRequest.status === 'Expired' ? (
                <div className="rounded-lg border border-slate-300 bg-slate-50 px-4 py-3 text-base font-semibold text-slate-800">
                  Current Status: {activeRequest.status}
                </div>
              ) : (
                <ol className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Request progress">
                  {TRACKER_STEPS.map((step, idx) => {
                    const currentIdx = TRACKER_STEPS.indexOf(activeRequest.status);
                    const done = idx <= currentIdx;
                    return (
                      <li
                        key={step}
                        className={`rounded-lg border px-3.5 py-3 text-base ${
                          done
                            ? 'border-teal-700 bg-teal-50 text-teal-900 font-semibold'
                            : 'border-slate-200 bg-slate-50 text-slate-600'
                        }`}
                      >
                        <span className="font-mono-tabular mr-2">{idx + 1}.</span>
                        <span>{step}</span>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          </section>

          {/* Safe Contact Section: Confirmed Donors */}
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-lg font-bold text-slate-900">
                {t(language, 'edConfirmedDonorsTitle')}
              </h3>
              {activeRequest.status !== 'Fulfilled' &&
                activeRequest.status !== 'Cancelled' &&
                activeRequest.status !== 'Expired' && (
                  <button
                    type="button"
                    onClick={handleSimulateTopDonorAccept}
                    className="min-h-11 rounded-lg bg-teal-700 px-4 py-2 text-base font-semibold text-white hover:bg-teal-800 whitespace-nowrap"
                  >
                    {t(language, 'edSimulateDonorAccept')}
                  </button>
                )}
            </div>

            {activeRequest.confirmedResponses.length === 0 ? (
              <p className="mt-3 text-base text-slate-600">{t(language, 'edNoConfirmedYet')}</p>
            ) : (
              <div className="mt-4 space-y-4">
                {activeRequest.confirmedResponses.map((resp) => {
                  const cleanDigits = normalizeMobile(resp.donorMobile);
                  const waHref = `https://wa.me/91${cleanDigits}?text=${encodeURIComponent(
                    `Hello ${resp.donorFirstName}, thank you for confirming blood donation for ${activeRequest.id} at ${activeRequest.hospitalName}.`
                  )}`;
                  return (
                    <div
                      key={resp.id}
                      className="rounded-lg border border-teal-200 bg-teal-50/40 p-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="text-lg font-bold text-slate-900">
                            {resp.donorFirstName} ·{' '}
                            <span className="font-mono-tabular text-teal-800">
                              {resp.donorBloodGroup}
                            </span>
                          </p>
                          <p className="mt-1 text-base text-slate-700">
                            ~{resp.approximateDistanceKm} km away · {resp.donorArea}
                          </p>
                          <p className="mt-1 text-base text-slate-700">
                            Confirmed arrival: <strong>{resp.confirmedTime}</strong> at{' '}
                            <strong>{resp.confirmedPlace}</strong>
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {!resp.contactRevealed ? (
                            <button
                              type="button"
                              onClick={() => handleRevealDonorContact(resp.id)}
                              className="min-h-11 rounded-lg bg-slate-900 px-4 py-2 text-base font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                            >
                              {t(language, 'edRevealContactBtn')}
                            </button>
                          ) : (
                            <>
                              <a
                                href={`tel:+91${cleanDigits}`}
                                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-base font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                              >
                                <Phone className="h-4 w-4" aria-hidden="true" />
                                <span className="font-mono-tabular">
                                  {t(language, 'edCallDonorBtn')} ({resp.donorMobile})
                                </span>
                              </a>
                              <a
                                href={waHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-base font-semibold text-white hover:bg-teal-800 whitespace-nowrap"
                              >
                                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                                <span>{t(language, 'edWhatsappDonorBtn')}</span>
                              </a>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              onOpenReport(
                                'donor',
                                resp.donorId,
                                `Donor ${resp.donorFirstName} (${resp.donorBloodGroup})`
                              )
                            }
                            className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-700 hover:bg-slate-50"
                          >
                            <Flag className="h-4 w-4" aria-hidden="true" />
                            <span>Report</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}

                {activeRequest.status !== 'Fulfilled' && activeRequest.status !== 'Cancelled' && (
                  <div className="flex flex-wrap gap-3 pt-2">
                    <button
                      type="button"
                      onClick={handleMarkFulfilled}
                      className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-base font-semibold text-white hover:bg-teal-800"
                    >
                      <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                      <span>{t(language, 'edMarkCompletedBtn')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleNeedMoreDonors}
                      className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-base font-semibold text-slate-800 hover:bg-slate-50"
                    >
                      <span>{t(language, 'edNeedMoreDonorsBtn')}</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Ranked Compatible Donors (Strict Privacy: First Name + Area Only, No Phone) */}
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <h3 className="text-lg font-bold text-slate-900">
              {t(language, 'edMatchedDonorsTitle')} ({rankedMatches.length})
            </h3>
            <p className="mt-1 text-base text-slate-600">{t(language, 'edPrivacyMaskNote')}</p>

            <div className="mt-4 divide-y divide-slate-200 border-t border-slate-200">
              {rankedMatches.map((m, idx) => (
                <div
                  key={m.donor.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3.5"
                >
                  <div>
                    <p className="text-base font-bold text-slate-900">
                      <span className="font-mono-tabular text-slate-500 mr-2">#{idx + 1}</span>
                      {getFirstName(m.donor.fullName)} ·{' '}
                      <span className="font-mono-tabular text-teal-800">{m.donor.bloodGroup}</span>
                    </p>
                    <p className="mt-0.5 text-base text-slate-600">
                      {m.matchType === 'exact'
                        ? t(language, 'edExactMatch')
                        : m.matchType === 'compatible'
                        ? t(language, 'edCompatibleMatch')
                        : t(language, 'edUniversalHelper')}{' '}
                      · {m.donor.area}, {m.donor.city} (~{m.approximateDistanceKm} km) ·{' '}
                      {LANGUAGE_LABELS[m.donor.preferredLanguage]}
                    </p>
                  </div>
                  <div className="text-base text-right">
                    <p
                      className={
                        m.donor.availableNow && !m.donor.alertsPaused && m.eligibility.status === 'eligible'
                          ? 'font-semibold text-teal-800'
                          : 'text-slate-600'
                      }
                    >
                      {m.eligibility.status === 'eligible'
                        ? m.donor.availableNow && !m.donor.alertsPaused
                          ? t(language, 'edAvailableNow')
                          : t(language, 'edNotAvailable')
                        : m.eligibility.nextEligibleDate
                        ? `Eligible from ${m.eligibility.nextEligibleDate}`
                        : t(language, 'edEligNotEligible')}
                    </p>
                    <p className="text-base text-slate-500 font-mono-tabular">
                      Contact hidden until donor accepts
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Outgoing Alert Phone-Frame Preview */}
          {requestAlerts.length > 0 && activeAlert && (
            <section className="rounded-xl border border-slate-200 bg-white p-6">
              <h3 className="text-lg font-bold text-slate-900">
                {t(language, 'edOutgoingAlertsTitle')}
              </h3>
              <p className="mt-1 text-base text-slate-600">{t(language, 'edAlertsCapNote')}</p>

              <div className="mt-4 grid gap-6 lg:grid-cols-2">
                <div className="space-y-2">
                  {requestAlerts.map((a, i) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => setSelectedAlertIdx(i)}
                      className={`w-full rounded-lg border p-3.5 text-left transition-colors ${
                        i === selectedAlertIdx
                          ? 'border-teal-700 bg-teal-50/50'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-base">
                        <span className="font-bold text-slate-900">
                          {a.donorFirstName} ({a.donorMaskedPhone})
                        </span>
                        <span className="font-semibold text-teal-800">{a.status}</span>
                      </div>
                      <p className="mt-1 text-base text-slate-600">
                        {a.effectiveChannel.toUpperCase()} · {LANGUAGE_LABELS[a.language]}
                        {a.bypassedQuietHours ? ' · Critical bypass' : ''}
                      </p>
                    </button>
                  ))}
                </div>

                <div>
                  <PhoneFramePreview
                    uiLanguage={language}
                    messageLanguage={activeAlert.language}
                    recipientName={activeAlert.donorFirstName}
                    recipientPhone={activeAlert.donorMaskedPhone}
                    channel={activeAlert.effectiveChannel}
                    messageBody={activeAlert.messageBody}
                    statusLabel={activeAlert.status}
                    isCritical={activeAlert.isCritical}
                    showPhoneDeepLinks={false}
                  />
                </div>
              </div>
            </section>
          )}
        </div>
      ) : (
        /* CREATE BLOOD REQUEST FORM */
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-slate-200 bg-white p-6 space-y-6"
          noValidate
        >
          {formError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-base font-medium text-red-900"
            >
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" aria-hidden="true" />
              <span>{formError}</span>
            </div>
          )}

          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="ed-patient-name" className="block text-base font-semibold text-slate-800">
                {t(language, 'edPatientName')} *
              </label>
              <input
                id="ed-patient-name"
                type="text"
                required
                value={patientName}
                onChange={(e) => setPatientName(e.target.value)}
                placeholder="e.g. Suresh Hegde"
                className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-teal-700 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="ed-blood-needed" className="block text-base font-semibold text-slate-800">
                {t(language, 'edBloodGroupNeeded')} *
              </label>
              <select
                id="ed-blood-needed"
                value={bloodGroupNeeded}
                onChange={(e) => setBloodGroupNeeded(e.target.value as NeededBloodGroup)}
                className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-teal-700 focus:outline-none"
              >
                {BLOOD_GROUPS.map((bg) => (
                  <option key={bg} value={bg}>
                    {bg}
                  </option>
                ))}
                <option value="unsure">{t(language, 'edBloodUnsure')}</option>
              </select>
            </div>

            <div>
              <label htmlFor="ed-component" className="block text-base font-semibold text-slate-800">
                {t(language, 'edComponent')} *
              </label>
              <select
                id="ed-component"
                value={component}
                onChange={(e) => setComponent(e.target.value as BloodComponent)}
                className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-teal-700 focus:outline-none"
              >
                <option value="whole_blood">{t(language, 'edCompWholeBlood')}</option>
                <option value="platelets">{t(language, 'edCompPlatelets')}</option>
                <option value="plasma">{t(language, 'edCompPlasma')}</option>
              </select>
            </div>

            <div>
              <label htmlFor="ed-units" className="block text-base font-semibold text-slate-800">
                {t(language, 'edUnitsNeeded')} *
              </label>
              <input
                id="ed-units"
                type="number"
                min={1}
                max={10}
                value={unitsNeeded}
                onChange={(e) => setUnitsNeeded(Number(e.target.value))}
                className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base font-mono-tabular text-slate-900 focus:border-teal-700 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <fieldset>
                <legend className="block text-base font-semibold text-slate-800">
                  {t(language, 'edUrgency')} *
                </legend>
                <div className="mt-2 grid gap-2 sm:grid-cols-3">
                  {(
                    [
                      ['critical', t(language, 'edUrgencyCritical')],
                      ['urgent', t(language, 'edUrgencyUrgent')],
                      ['planned', t(language, 'edUrgencyPlanned')],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      aria-pressed={urgency === val}
                      onClick={() => setUrgency(val)}
                      className={`min-h-11 rounded-lg border px-3.5 py-2.5 text-base font-semibold transition-colors ${
                        urgency === val
                          ? val === 'critical'
                            ? 'border-red-700 bg-red-700 text-white'
                            : 'border-teal-700 bg-teal-700 text-white'
                          : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </fieldset>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="ed-hospital" className="block text-base font-semibold text-slate-800">
                {t(language, 'edHospitalName')} *
              </label>
              <input
                id="ed-hospital"
                type="text"
                required
                value={hospitalName}
                onChange={(e) => setHospitalName(e.target.value)}
                placeholder="e.g. Manipal Hospital, Old Airport Road"
                className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-teal-700 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="ed-city" className="block text-base font-semibold text-slate-800">
                {t(language, 'edCity')} *
              </label>
              <input
                id="ed-city"
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Bengaluru"
                className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-teal-700 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="ed-pin" className="block text-base font-semibold text-slate-800">
                {t(language, 'edPinCode')}
              </label>
              <input
                id="ed-pin"
                type="text"
                maxLength={6}
                value={pinCode}
                onChange={(e) => setPinCode(e.target.value.replace(/[^0-9]/g, ''))}
                placeholder="560038"
                className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base font-mono-tabular text-slate-900 focus:border-teal-700 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleRequestLocation}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-4 py-2 text-base font-medium text-slate-800 hover:bg-slate-100"
              >
                <MapPin className="h-4 w-4 text-teal-700" aria-hidden="true" />
                <span>{t(language, 'edUseLocationBtn')}</span>
              </button>
              <span className="text-base text-slate-600">
                {geoStatus || t(language, 'edLocationOptionalNote')}
              </span>
            </div>

            <div>
              <label htmlFor="ed-req-name" className="block text-base font-semibold text-slate-800">
                {t(language, 'edRequesterName')} *
              </label>
              <input
                id="ed-req-name"
                type="text"
                required
                value={requesterName}
                onChange={(e) => setRequesterName(e.target.value)}
                placeholder="e.g. Vinay Hegde"
                className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-teal-700 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="ed-req-mobile" className="block text-base font-semibold text-slate-800">
                {t(language, 'edRequesterMobile')} *
              </label>
              <input
                id="ed-req-mobile"
                type="tel"
                required
                value={requesterMobile}
                onChange={(e) => setRequesterMobile(e.target.value)}
                placeholder="+91 90000 12345"
                className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base font-mono-tabular text-slate-900 focus:border-teal-700 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="ed-relation" className="block text-base font-semibold text-slate-800">
                {t(language, 'edRelationship')} *
              </label>
              <input
                id="ed-relation"
                type="text"
                required
                value={relationship}
                onChange={(e) => setRelationship(e.target.value)}
                placeholder="e.g. Son, Spouse, Sister, Friend"
                className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-teal-700 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="ed-hosp-ref" className="block text-base font-semibold text-slate-800">
                {t(language, 'edHospitalRef')}
              </label>
              <input
                id="ed-hosp-ref"
                type="text"
                value={hospitalOrDoctorRef}
                onChange={(e) => setHospitalOrDoctorRef(e.target.value)}
                placeholder="e.g. Dr. K. Prasad · Blood Bank Slip #214"
                className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-teal-700 focus:outline-none"
              />
              <p className="mt-1 text-base text-slate-600">{t(language, 'edHospitalRefHint')}</p>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="ed-note" className="block text-base font-semibold text-slate-800">
                {t(language, 'edShortNote')}
              </label>
              <textarea
                id="ed-note"
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. ICU Ward 2, blood bank counter open 24x7."
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-teal-700 focus:outline-none"
              />
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={genuineConfirmed}
                onChange={(e) => setGenuineConfirmed(e.target.checked)}
                className="mt-1 h-5 w-5 rounded border-slate-400 text-teal-700 focus:ring-teal-700"
              />
              <span className="text-base font-semibold text-slate-900">
                {t(language, 'edGenuineConfirm')}
              </span>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-base text-slate-600">
              Max {DONATION_RULES_CONFIG.maxOpenRequestsPerMobilePerDay} open requests per mobile number per day.
            </p>
            <button
              type="submit"
              className="inline-flex min-h-12 items-center gap-2 rounded-lg bg-red-700 px-6 py-3 text-base font-bold text-white hover:bg-red-800 transition-colors"
            >
              <UserCheck className="h-5 w-5" aria-hidden="true" />
              <span>{t(language, 'edSubmitRequestBtn')}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
