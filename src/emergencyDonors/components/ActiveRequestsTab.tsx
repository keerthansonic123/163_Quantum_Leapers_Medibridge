import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Flag,
  HeartPulse,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { Language } from '../../types';
import { t } from '../../i18n/translations';
import { BLOOD_GROUPS } from '../config';
import {
  estimateDistanceKm,
  filterAndSortRequests,
  getFirstName,
} from '../logic';
import { BloodDonor, BloodRequest, DonorResponse } from '../types';

interface ActiveRequestsTabProps {
  language: Language;
  requests: BloodRequest[];
  donors: BloodDonor[];
  myDonorId: string | null;
  onDonorConfirmHelp: (requestId: string, response: DonorResponse) => void;
  onTrackRequest: (requestId: string) => void;
  onOpenReport: (targetType: 'request' | 'donor', targetId: string, targetLabel: string) => void;
}

export const ActiveRequestsTab: React.FC<ActiveRequestsTabProps> = ({
  language,
  requests,
  donors,
  myDonorId,
  onDonorConfirmHelp,
  onTrackRequest,
  onOpenReport,
}) => {
  const [statusFilter, setStatusFilter] = useState<'open' | 'fulfilled' | 'expired'>('open');
  const [bloodGroupFilter, setBloodGroupFilter] = useState('all');
  const [urgencyFilter, setUrgencyFilter] = useState('all');
  const [cityQuery, setCityQuery] = useState('');
  const [sortBy, setSortBy] = useState<'urgency' | 'nearest'>('urgency');

  // "I can help" inline confirmation modal state
  const [respondingRequest, setRespondingRequest] = useState<BloodRequest | null>(null);
  const [chosenDonorId, setChosenDonorId] = useState<string>(myDonorId || donors[0]?.id || '');
  const [arrivalTime, setArrivalTime] = useState('Within 1 hour');
  const [arrivalPlace, setArrivalPlace] = useState('');
  const [confirmSuccessMsg, setConfirmSuccessMsg] = useState('');

  const activeDonor = useMemo(
    () => donors.find((d) => d.id === myDonorId) ?? donors[0],
    [donors, myDonorId]
  );

  const visibleRequests = useMemo(
    () =>
      filterAndSortRequests(requests, {
        statusFilter,
        bloodGroupFilter,
        cityQuery,
        urgencyFilter,
        sortBy,
        referenceCity: activeDonor?.city || 'Bengaluru',
        referencePin: activeDonor?.pinCode || '560038',
      }),
    [requests, statusFilter, bloodGroupFilter, cityQuery, urgencyFilter, sortBy, activeDonor]
  );

  const openCount = requests.filter(
    (r) => r.status === 'Open' || r.status === 'Donors notified' || r.status === 'Donor confirmed'
  ).length;
  const fulfilledCount = requests.filter((r) => r.status === 'Fulfilled').length;
  const expiredCount = requests.filter(
    (r) => r.status === 'Expired' || r.status === 'Cancelled'
  ).length;

  const openRespondModal = (req: BloodRequest) => {
    setRespondingRequest(req);
    setChosenDonorId(myDonorId || donors[0]?.id || '');
    setArrivalTime('Within 1 hour');
    setArrivalPlace(`${req.hospitalName} Blood Bank`);
    setConfirmSuccessMsg('');
  };

  const handleConfirmOffer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!respondingRequest) return;
    const donor = donors.find((d) => d.id === chosenDonorId);
    if (!donor) return;

    const dist = estimateDistanceKm(
      respondingRequest.city,
      respondingRequest.pinCode,
      donor.city,
      donor.pinCode
    );

    const response: DonorResponse = {
      id: `resp-${Date.now()}`,
      donorId: donor.id,
      donorFirstName: getFirstName(donor.fullName),
      donorBloodGroup: donor.bloodGroup,
      donorArea: `${donor.area}, ${donor.city}`,
      donorMobile: donor.mobile,
      approximateDistanceKm: dist,
      confirmedTime: arrivalTime.trim() || 'Within 1 hour',
      confirmedPlace: arrivalPlace.trim() || `${respondingRequest.hospitalName} Blood Bank`,
      respondedAt: new Date().toISOString(),
      contactRevealed: false,
    };

    onDonorConfirmHelp(respondingRequest.id, response);
    setConfirmSuccessMsg(
      `Confirmed! ${getFirstName(donor.fullName)} has offered to donate for ${respondingRequest.id}. The requester can now see safe contact options.`
    );
    setRespondingRequest(null);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">{t(language, 'edActiveBoardTitle')}</h2>
        <p className="mt-1 text-base text-slate-600">{t(language, 'edActiveBoardSubtitle')}</p>
      </div>

      {confirmSuccessMsg && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg border border-teal-300 bg-teal-50 px-4 py-3 text-base font-medium text-teal-900"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0 text-teal-700" aria-hidden="true" />
          <span>{confirmSuccessMsg}</span>
        </div>
      )}

      {/* Status Segmented Filter + Search / Dropdown Filters */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="group" aria-label="Request status filter" className="inline-flex flex-wrap rounded-lg border border-slate-300 bg-slate-100 p-1 gap-1">
            <button
              type="button"
              aria-pressed={statusFilter === 'open'}
              onClick={() => setStatusFilter('open')}
              className={`min-h-10 rounded-md px-3.5 py-1.5 text-base font-semibold whitespace-nowrap ${
                statusFilter === 'open'
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              {t(language, 'edFilterOpen')} ({openCount})
            </button>
            <button
              type="button"
              aria-pressed={statusFilter === 'fulfilled'}
              onClick={() => setStatusFilter('fulfilled')}
              className={`min-h-10 rounded-md px-3.5 py-1.5 text-base font-semibold whitespace-nowrap ${
                statusFilter === 'fulfilled'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              {t(language, 'edFilterFulfilled')} ({fulfilledCount})
            </button>
            <button
              type="button"
              aria-pressed={statusFilter === 'expired'}
              onClick={() => setStatusFilter('expired')}
              className={`min-h-10 rounded-md px-3.5 py-1.5 text-base font-semibold whitespace-nowrap ${
                statusFilter === 'expired'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              {t(language, 'edFilterExpired')} ({expiredCount})
            </button>
          </div>

          <div className="inline-flex rounded-lg border border-slate-300 bg-slate-100 p-1 gap-1">
            <button
              type="button"
              aria-pressed={sortBy === 'urgency'}
              onClick={() => setSortBy('urgency')}
              className={`min-h-10 rounded-md px-3 py-1.5 text-base font-semibold whitespace-nowrap ${
                sortBy === 'urgency'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              {t(language, 'edSortUrgency')}
            </button>
            <button
              type="button"
              aria-pressed={sortBy === 'nearest'}
              onClick={() => setSortBy('nearest')}
              className={`min-h-10 rounded-md px-3 py-1.5 text-base font-semibold whitespace-nowrap ${
                sortBy === 'nearest'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              {t(language, 'edSortNearest')}
            </button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="relative">
            <label htmlFor="ed-board-search" className="sr-only">
              Search city, PIN, or hospital
            </label>
            <Search
              className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-500"
              aria-hidden="true"
            />
            <input
              id="ed-board-search"
              type="text"
              value={cityQuery}
              onChange={(e) => setCityQuery(e.target.value)}
              placeholder={t(language, 'edSearchCityPlaceholder')}
              className="min-h-11 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-base text-slate-900 focus:border-teal-700 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="ed-board-bg" className="sr-only">
              Filter by blood group
            </label>
            <select
              id="ed-board-bg"
              value={bloodGroupFilter}
              onChange={(e) => setBloodGroupFilter(e.target.value)}
              className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900"
            >
              <option value="all">{t(language, 'edFilterAllGroups')}</option>
              {BLOOD_GROUPS.map((bg) => (
                <option key={bg} value={bg}>
                  {bg}
                </option>
              ))}
              <option value="unsure">{t(language, 'edBloodUnsure')}</option>
            </select>
          </div>

          <div>
            <label htmlFor="ed-board-urgency" className="sr-only">
              Filter by urgency
            </label>
            <select
              id="ed-board-urgency"
              value={urgencyFilter}
              onChange={(e) => setUrgencyFilter(e.target.value)}
              className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900"
            >
              <option value="all">{t(language, 'edFilterAllUrgencies')}</option>
              <option value="critical">{t(language, 'edUrgencyCritical')}</option>
              <option value="urgent">{t(language, 'edUrgencyUrgent')}</option>
              <option value="planned">{t(language, 'edUrgencyPlanned')}</option>
            </select>
          </div>
        </div>
      </div>

      {/* Request Cards */}
      {visibleRequests.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-base text-slate-600">
          {t(language, 'edNoRequestsFound')}
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {visibleRequests.map((req) => {
            const distKm = estimateDistanceKm(
              req.city,
              req.pinCode,
              activeDonor?.city || 'Bengaluru',
              activeDonor?.pinCode || '560038'
            );
            const isOpen =
              req.status === 'Open' ||
              req.status === 'Donors notified' ||
              req.status === 'Donor confirmed';

            return (
              <article
                key={req.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 space-y-4"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-base">
                    <div className="flex flex-wrap items-center gap-x-2 text-slate-600">
                      <span className="font-mono-tabular font-bold text-slate-900">{req.id}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          req.urgency === 'critical'
                            ? 'font-bold text-red-700'
                            : req.urgency === 'urgent'
                            ? 'font-semibold text-amber-800'
                            : 'font-medium text-slate-700'
                        }
                      >
                        {req.urgency === 'critical'
                          ? t(language, 'edUrgencyCritical')
                          : req.urgency === 'urgent'
                          ? t(language, 'edUrgencyUrgent')
                          : t(language, 'edUrgencyPlanned')}
                      </span>
                    </div>
                    <span className="font-semibold text-teal-800">{req.status}</span>
                  </div>

                  <h3 className="text-xl font-bold text-slate-900">
                    <span className="font-mono-tabular text-red-700 mr-2">
                      {req.bloodGroupNeeded === 'unsure' ? 'Blood' : req.bloodGroupNeeded}
                    </span>
                    <span>
                      {req.unitsNeeded} unit(s) · {req.component.replace('_', ' ')}
                    </span>
                  </h3>

                  <p className="text-base font-medium text-slate-800">
                    {req.hospitalName} · {req.city} {req.pinCode && `(${req.pinCode})`}
                  </p>

                  <p className="text-base text-slate-600">
                    Patient: <strong>{getFirstName(req.patientName)}</strong> · ~{distKm} km away
                    {req.hospitalVerified && (
                      <span className="ml-2 inline-flex items-center gap-1 font-semibold text-teal-800">
                        <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                        {t(language, 'edHospitalVerifiedBadge')}
                      </span>
                    )}
                  </p>

                  {req.confirmedResponses.length > 0 && (
                    <p className="text-base font-medium text-teal-800">
                      {req.confirmedResponses.length} voluntary donor(s) confirmed
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <div className="flex flex-wrap gap-2">
                    {isOpen && (
                      <button
                        type="button"
                        onClick={() => openRespondModal(req)}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-base font-semibold text-white hover:bg-teal-800 whitespace-nowrap"
                      >
                        <HeartPulse className="h-4 w-4" aria-hidden="true" />
                        <span>{t(language, 'edICanHelpBtn')}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onTrackRequest(req.id)}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-base font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                    >
                      <Clock className="h-4 w-4" aria-hidden="true" />
                      <span>{t(language, 'edViewRequestDetails')}</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onOpenReport('request', req.id, `${req.id} (${req.hospitalName})`)
                    }
                    className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2.5 py-2 text-base text-slate-600 hover:text-red-700"
                    aria-label={`Report request ${req.id}`}
                  >
                    <Flag className="h-4 w-4" aria-hidden="true" />
                    <span>Report</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* "I can help" Confirmation Dialog */}
      {respondingRequest && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ed-confirm-help-heading"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <h3 id="ed-confirm-help-heading" className="text-xl font-bold text-slate-900">
              {t(language, 'edConfirmDonateTitle')}
            </h3>
            <p className="text-base text-slate-700">
              Request <strong>{respondingRequest.id}</strong> —{' '}
              <strong className="font-mono-tabular">{respondingRequest.bloodGroupNeeded}</strong> at{' '}
              {respondingRequest.hospitalName}, {respondingRequest.city}.
            </p>
            <p className="text-base text-slate-600">
              Only after you confirm will your first name, blood group, approximate distance, and masked contact option be shared with the requester.
            </p>

            <form onSubmit={handleConfirmOffer} className="space-y-4">
              <div>
                <label htmlFor="ed-resp-donor" className="block text-base font-semibold text-slate-800">
                  {t(language, 'edSelectDonorProfile')}
                </label>
                <select
                  id="ed-resp-donor"
                  value={chosenDonorId}
                  onChange={(e) => setChosenDonorId(e.target.value)}
                  className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900"
                >
                  {donors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.fullName} ({d.bloodGroup} · {d.area})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="ed-resp-time" className="block text-base font-semibold text-slate-800">
                  {t(language, 'edArrivalTimeLabel')}
                </label>
                <input
                  id="ed-resp-time"
                  type="text"
                  required
                  value={arrivalTime}
                  onChange={(e) => setArrivalTime(e.target.value)}
                  className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900"
                />
              </div>

              <div>
                <label htmlFor="ed-resp-place" className="block text-base font-semibold text-slate-800">
                  {t(language, 'edArrivalPlaceLabel')}
                </label>
                <input
                  id="ed-resp-place"
                  type="text"
                  required
                  value={arrivalPlace}
                  onChange={(e) => setArrivalPlace(e.target.value)}
                  className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900"
                />
              </div>

              <div className="flex flex-wrap justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setRespondingRequest(null)}
                  className="min-h-11 rounded-lg border border-slate-300 bg-white px-4 py-2 text-base font-semibold text-slate-800 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-11 rounded-lg bg-teal-700 px-5 py-2 text-base font-bold text-white hover:bg-teal-800"
                >
                  {t(language, 'edConfirmOfferBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
