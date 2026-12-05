import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  Droplets,
  ExternalLink,
  HeartHandshake,
  ListChecks,
  Phone,
  ShieldAlert,
  UserPlus,
} from 'lucide-react';
import { Language } from '../../types';
import { t } from '../../i18n/translations';
import { OFFICIAL_DIRECTORIES } from '../config';
import {
  loadAbuseReports,
  loadEmergencyAlerts,
  loadEmergencyDonors,
  loadEmergencyRequests,
  loadMyDonorId,
  loadMyPledgeId,
  loadOrganPledges,
  saveAbuseReports,
  saveEmergencyAlerts,
  saveEmergencyDonors,
  saveEmergencyRequests,
  saveMyDonorId,
  saveMyPledgeId,
  saveOrganPledges,
} from '../storage';
import {
  AbuseReport,
  BloodDonor,
  BloodRequest,
  DonorResponse,
  EmergencyAlertRecord,
  OrganPledge,
} from '../types';
import { NeedBloodTab } from './NeedBloodTab';
import { RegisterDonorTab } from './RegisterDonorTab';
import { OrganPledgeTab } from './OrganPledgeTab';
import { ActiveRequestsTab } from './ActiveRequestsTab';

export type EmergencyHubTab = 'need_blood' | 'register_donor' | 'organ_pledge' | 'active_requests';

interface EmergencyDonorHubProps {
  language: Language;
  backPath: string;
  onNavigateBack: () => void;
}

export const EmergencyDonorHub: React.FC<EmergencyDonorHubProps> = ({
  language,
  backPath,
  onNavigateBack,
}) => {
  const [activeTab, setActiveTab] = useState<EmergencyHubTab>('need_blood');
  const [requests, setRequests] = useState<BloodRequest[]>(() => loadEmergencyRequests());
  const [donors, setDonors] = useState<BloodDonor[]>(() => loadEmergencyDonors());
  const [pledges, setPledges] = useState<OrganPledge[]>(() => loadOrganPledges());
  const [alerts, setAlerts] = useState<EmergencyAlertRecord[]>(() => loadEmergencyAlerts());
  const [reports, setReports] = useState<AbuseReport[]>(() => loadAbuseReports());
  const [myDonorId, setMyDonorId] = useState<string | null>(() => loadMyDonorId());
  const [myPledgeId, setMyPledgeId] = useState<string | null>(() => loadMyPledgeId());
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);

  // Report modal state
  const [reportTarget, setReportTarget] = useState<{
    targetType: 'request' | 'donor';
    targetId: string;
    targetLabel: string;
  } | null>(null);
  const [reportReason, setReportReason] = useState('payment');
  const [reportDetails, setReportDetails] = useState('');
  const [reportNotice, setReportNotice] = useState('');

  // Persist strictly to isolated emergency_* localStorage keys
  useEffect(() => {
    saveEmergencyRequests(requests);
  }, [requests]);

  useEffect(() => {
    saveEmergencyDonors(donors);
  }, [donors]);

  useEffect(() => {
    saveOrganPledges(pledges);
  }, [pledges]);

  useEffect(() => {
    saveEmergencyAlerts(alerts);
  }, [alerts]);

  useEffect(() => {
    saveAbuseReports(reports);
  }, [reports]);

  useEffect(() => {
    saveMyDonorId(myDonorId);
  }, [myDonorId]);

  useEffect(() => {
    saveMyPledgeId(myPledgeId);
  }, [myPledgeId]);

  // Support optional ?req=ID query param from donor alert links
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const reqParam = params.get('req');
    if (reqParam && requests.some((r) => r.id === reqParam)) {
      setSelectedRequestId(reqParam);
      setActiveTab('need_blood');
    }
  }, [requests]);

  const handleCreateRequest = (req: BloodRequest, newAlerts: EmergencyAlertRecord[]) => {
    setRequests((prev) => [req, ...prev]);
    if (newAlerts.length > 0) {
      setAlerts((prev) => [...newAlerts, ...prev].slice(0, 150));
    }
  };

  const handleUpdateRequest = (updated: BloodRequest) => {
    setRequests((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
  };

  const handleDonorConfirmHelp = (requestId: string, response: DonorResponse) => {
    setRequests((prev) =>
      prev.map((r) =>
        r.id === requestId
          ? {
              ...r,
              status: 'Donor confirmed',
              confirmedResponses: [...r.confirmedResponses, response],
            }
          : r
      )
    );
  };

  const handleAddDonor = (donor: BloodDonor) => {
    setDonors((prev) => [donor, ...prev]);
  };

  const handleUpdateDonor = (updated: BloodDonor) => {
    setDonors((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
  };

  const handleDeleteDonor = (donorId: string) => {
    setDonors((prev) => prev.filter((d) => d.id !== donorId));
    if (myDonorId === donorId) {
      setMyDonorId(null);
    }
  };

  const handleSavePledge = (pledge: OrganPledge, isEdit: boolean) => {
    setPledges((prev) =>
      isEdit ? prev.map((p) => (p.id === pledge.id ? pledge : p)) : [pledge, ...prev]
    );
  };

  const handleWithdrawPledge = (pledgeId: string) => {
    setPledges((prev) =>
      prev.map((p) => (p.id === pledgeId ? { ...p, status: 'withdrawn' } : p))
    );
    if (myPledgeId === pledgeId) {
      setMyPledgeId(null);
    }
  };

  const handleSubmitReport = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTarget) return;
    const entry: AbuseReport = {
      id: `rep-${Date.now()}`,
      targetType: reportTarget.targetType,
      targetId: reportTarget.targetId,
      targetLabel: reportTarget.targetLabel,
      reason: reportReason,
      details: reportDetails.trim(),
      createdAt: new Date().toISOString(),
    };
    setReports((prev) => [entry, ...prev]);
    setReportTarget(null);
    setReportDetails('');
    setReportNotice(t(language, 'edReportSuccessMsg'));
  };

  const backLabel =
    backPath === '/login/doctor'
      ? `${t(language, 'edBackToLogin')} (${t(language, 'enterDoctorLogin')})`
      : backPath === '/login/patient'
      ? `${t(language, 'edBackToLogin')} (${t(language, 'enterPatientLogin')})`
      : t(language, 'edBackToLogin');

  const tabs: { id: EmergencyHubTab; label: string; icon: React.ReactNode }[] = [
    {
      id: 'need_blood',
      label: t(language, 'edTabNeedBlood'),
      icon: <Droplets className="h-5 w-5 shrink-0" aria-hidden="true" />,
    },
    {
      id: 'register_donor',
      label: t(language, 'edTabRegisterDonor'),
      icon: <UserPlus className="h-5 w-5 shrink-0" aria-hidden="true" />,
    },
    {
      id: 'organ_pledge',
      label: t(language, 'edTabOrganPledge'),
      icon: <HeartHandshake className="h-5 w-5 shrink-0" aria-hidden="true" />,
    },
    {
      id: 'active_requests',
      label: t(language, 'edTabActiveRequests'),
      icon: <ListChecks className="h-5 w-5 shrink-0" aria-hidden="true" />,
    },
  ];

  return (
    <main className="mx-auto max-w-6xl px-4 py-5 sm:px-6 lg:px-8 space-y-4">
      {/* Back link to previous login page */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onNavigateBack}
          className="inline-flex min-h-11 items-center gap-2 text-base font-semibold text-slate-700 hover:text-slate-950"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          <span>{backLabel}</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href="tel:108"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-red-700 px-3.5 py-2 text-base font-bold text-white hover:bg-red-800 whitespace-nowrap"
          >
            <Phone className="h-4 w-4" aria-hidden="true" />
            <span>{t(language, 'emergencyCall108Short')}</span>
          </a>
          <a
            href="tel:112"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-base font-bold text-white hover:bg-slate-800 whitespace-nowrap"
          >
            <Phone className="h-4 w-4" aria-hidden="true" />
            <span>{t(language, 'emergencyCall112Short')}</span>
          </a>
        </div>
      </div>

      {/* Persistent Emergency Notice */}
      <div
        role="region"
        aria-label="Emergency notice"
        className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-base font-bold text-red-950 flex items-start gap-3"
      >
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" aria-hidden="true" />
        <span>{t(language, 'edTopNotice')}</span>
      </div>

      {/* Page Heading & Anti-Payment Warning Banner */}
      <section className="space-y-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            {t(language, 'edHubTitle')}
          </h1>
          <p className="mt-0.5 text-base text-slate-600">{t(language, 'edHubSubtitle')}</p>
        </div>

        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-base font-semibold text-amber-950 flex items-start gap-3">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-800" aria-hidden="true" />
          <span>{t(language, 'edNoPaymentBanner')}</span>
        </div>
      </section>

      {reportNotice && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-lg border border-teal-300 bg-teal-50 px-4 py-3 text-base font-medium text-teal-900"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-teal-700" aria-hidden="true" />
            <span>{reportNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setReportNotice('')}
            className="text-base font-semibold text-teal-900 underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 4 Main Hub Tabs */}
      <nav aria-label="Emergency donor sections">
        <div
          role="tablist"
          className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-white p-2 lg:grid-cols-4"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`flex min-h-12 items-center justify-center gap-2 rounded-lg px-3 py-2 text-base font-bold ${
                  active
                    ? tab.id === 'need_blood'
                      ? 'bg-red-700 text-white'
                      : 'bg-teal-700 text-white'
                    : 'bg-slate-50 text-slate-800 hover:bg-slate-100'
                }`}
              >
                {tab.icon}
                <span className="text-center leading-tight">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Active Tab Panel */}
      <section role="tabpanel" className="pt-1">
        {activeTab === 'need_blood' && (
          <NeedBloodTab
            language={language}
            donors={donors}
            requests={requests}
            alerts={alerts}
            selectedRequestId={selectedRequestId}
            onSelectRequestId={setSelectedRequestId}
            onCreateRequest={handleCreateRequest}
            onUpdateRequest={handleUpdateRequest}
            onOpenReport={(targetType, targetId, targetLabel) =>
              setReportTarget({ targetType, targetId, targetLabel })
            }
          />
        )}

        {activeTab === 'register_donor' && (
          <RegisterDonorTab
            language={language}
            donors={donors}
            requests={requests}
            myDonorId={myDonorId}
            onSelectMyDonorId={setMyDonorId}
            onAddDonor={handleAddDonor}
            onUpdateDonor={handleUpdateDonor}
            onDeleteDonor={handleDeleteDonor}
          />
        )}

        {activeTab === 'organ_pledge' && (
          <OrganPledgeTab
            language={language}
            pledges={pledges}
            myPledgeId={myPledgeId}
            onSelectMyPledgeId={setMyPledgeId}
            onSavePledge={handleSavePledge}
            onWithdrawPledge={handleWithdrawPledge}
          />
        )}

        {activeTab === 'active_requests' && (
          <ActiveRequestsTab
            language={language}
            requests={requests}
            donors={donors}
            myDonorId={myDonorId}
            onDonorConfirmHelp={handleDonorConfirmHelp}
            onTrackRequest={(reqId) => {
              setSelectedRequestId(reqId);
              setActiveTab('need_blood');
            }}
            onOpenReport={(targetType, targetId, targetLabel) =>
              setReportTarget({ targetType, targetId, targetLabel })
            }
          />
        )}
      </section>

      {/* Disclaimer & Official Directories Footer */}
      <footer className="space-y-5 border-t border-slate-200 pt-6">
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
          <h2 className="text-lg font-bold text-slate-900">
            {t(language, 'edDisclaimerTitle')}
          </h2>
          <p className="text-base text-slate-700 leading-relaxed">
            {t(language, 'edDisclaimerBody')}
          </p>
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <h2 className="text-lg font-bold text-slate-900">
              {t(language, 'edOfficialDirTitle')}
            </h2>
            <ul className="space-y-2.5 text-base">
              <li>
                <a
                  href={OFFICIAL_DIRECTORIES.eraktkoshUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-semibold text-teal-800 underline hover:text-teal-950"
                >
                  <span>{OFFICIAL_DIRECTORIES.eraktkoshName}</span>
                  <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
                </a>
              </li>
              <li>
                <a
                  href={OFFICIAL_DIRECTORIES.nottoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-semibold text-teal-800 underline hover:text-teal-950"
                >
                  <span>{OFFICIAL_DIRECTORIES.nottoName}</span>
                  <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
                </a>
              </li>
              <li>
                <a
                  href={OFFICIAL_DIRECTORIES.jeevasarthakatheUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-semibold text-slate-800 underline hover:text-slate-950"
                >
                  <span>{OFFICIAL_DIRECTORIES.jeevasarthakatheName}</span>
                  <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
                </a>
              </li>
              <li>
                <a
                  href={OFFICIAL_DIRECTORIES.redCrossUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-semibold text-slate-800 underline hover:text-slate-950"
                >
                  <span>{OFFICIAL_DIRECTORIES.redCrossName}</span>
                  <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
                </a>
              </li>
            </ul>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <div className="flex items-center gap-2 text-lg font-bold text-slate-900">
              <Building2 className="h-5 w-5 text-teal-700" aria-hidden="true" />
              <h2>{t(language, 'edHospitalContactsTitle')}</h2>
            </div>
            <ul className="divide-y divide-slate-100 text-base">
              {OFFICIAL_DIRECTORIES.hospitalPlaceholders.map((h) => (
                <li key={h.name} className="py-2">
                  <p className="font-semibold text-slate-900">{h.name}</p>
                  <p className="text-slate-600">
                    {h.area} · <span className="font-mono-tabular">{h.helpline}</span>
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </footer>

      {/* Report Request or Donor Modal */}
      {reportTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ed-report-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <h3 id="ed-report-modal-title" className="text-xl font-bold text-slate-900">
              {t(language, 'edReportModalTitle')}
            </h3>
            <p className="text-base text-slate-700">
              Flagging: <strong>{reportTarget.targetLabel}</strong>
            </p>
            <form onSubmit={handleSubmitReport} className="space-y-4">
              <div>
                <label htmlFor="ed-rep-reason" className="block text-base font-semibold text-slate-800">
                  {t(language, 'edReportReasonLabel')}
                </label>
                <select
                  id="ed-rep-reason"
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900"
                >
                  <option value="payment">{t(language, 'edReportReasonPayment')}</option>
                  <option value="fake">{t(language, 'edReportReasonFake')}</option>
                  <option value="harassment">{t(language, 'edReportReasonHarassment')}</option>
                  <option value="other">{t(language, 'edReportReasonOther')}</option>
                </select>
              </div>
              <div>
                <label htmlFor="ed-rep-details" className="block text-base font-semibold text-slate-800">
                  {t(language, 'edReportDetailsLabel')}
                </label>
                <textarea
                  id="ed-rep-details"
                  rows={3}
                  value={reportDetails}
                  onChange={(e) => setReportDetails(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900"
                />
              </div>
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setReportTarget(null)}
                  className="min-h-11 rounded-lg border border-slate-300 bg-white px-4 py-2 text-base font-semibold text-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-11 rounded-lg bg-red-700 px-5 py-2 text-base font-bold text-white hover:bg-red-800"
                >
                  {t(language, 'edReportSubmitBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
};
