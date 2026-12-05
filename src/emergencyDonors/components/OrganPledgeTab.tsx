import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Edit3,
  ExternalLink,
  HeartHandshake,
  Printer,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { Language } from '../../types';
import { LANGUAGE_LABELS, t } from '../../i18n/translations';
import {
  BLOOD_GROUPS,
  MEDICAL_CONDITION_ITEMS,
  OFFICIAL_DIRECTORIES,
  ORGAN_ITEMS,
} from '../config';
import { generatePledgeCode, validateOrganPledge } from '../logic';
import {
  BloodGroup,
  DonorSex,
  MedicalConditionItem,
  OrganItem,
  OrganPledge,
  PledgeType,
} from '../types';
import { QrCodeSvg, renderQrSvgMarkup } from './QrCodeSvg';

interface OrganPledgeTabProps {
  language: Language;
  pledges: OrganPledge[];
  myPledgeId: string | null;
  onSelectMyPledgeId: (id: string | null) => void;
  onSavePledge: (pledge: OrganPledge, isEdit: boolean) => void;
  onWithdrawPledge: (pledgeId: string) => void;
}

const ORGAN_LABEL_KEYS: Record<OrganItem, Parameters<typeof t>[1]> = {
  kidneys: 'edOrganKidneys',
  liver: 'edOrganLiver',
  heart: 'edOrganHeart',
  lungs: 'edOrganLungs',
  pancreas: 'edOrganPancreas',
  intestines: 'edOrganIntestines',
  corneas: 'edOrganCorneas',
  skin: 'edOrganSkin',
  bone: 'edOrganBone',
  heart_valves: 'edOrganHeartValves',
};

const COND_LABEL_KEYS: Record<MedicalConditionItem, Parameters<typeof t>[1]> = {
  diabetes: 'edCondDiabetes',
  hypertension: 'edCondHypertension',
  heart_disease: 'edCondHeart',
  kidney_liver_disease: 'edCondKidneyLiver',
  cancer_history: 'edCondCancer',
  infections: 'edCondInfections',
  smoking_alcohol: 'edCondSmokingAlcohol',
  current_medicines: 'edCondMedicines',
  allergies: 'edCondAllergies',
};

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildDownloadableCardSvg(pledge: OrganPledge, cardLang: Language): string {
  const qrInner = renderQrSvgMarkup(pledge.pledgeCode, 130)
    .replace(/^<svg[^>]*>/, '')
    .replace(/<\/svg>$/, '');
  const organsText = pledge.allSuitableOrgans
    ? t(cardLang, 'edAllSuitableOrgans')
    : pledge.organs.map((o) => t(cardLang, ORGAN_LABEL_KEYS[o])).join(', ');
  const pledgeTypeLabel =
    pledge.pledgeType === 'after_death'
      ? t(cardLang, 'edPledgeAfterDeath')
      : pledge.pledgeType === 'living_donor'
      ? t(cardLang, 'edPledgeLiving')
      : t(cardLang, 'edPledgeBoth');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="760" height="440" viewBox="0 0 760 440">
  <rect width="760" height="440" rx="16" fill="#FFFFFF" stroke="#0F172A" stroke-width="3"/>
  <rect x="0" y="0" width="760" height="78" rx="14" fill="#0F172A"/>
  <rect x="0" y="64" width="760" height="14" fill="#0F172A"/>
  <text x="28" y="34" font-family="sans-serif" font-size="15" font-weight="700" fill="#5EEAD4">MEDIBRIDGE VOLUNTARY REGISTRY OF INTENT</text>
  <text x="28" y="60" font-family="sans-serif" font-size="22" font-weight="700" fill="#FFFFFF">${escapeXml(t(cardLang, 'edOrganCardTitle'))}</text>
  <text x="732" y="48" text-anchor="end" font-family="monospace" font-size="18" font-weight="700" fill="#FFFFFF">${escapeXml(pledge.pledgeCode)}</text>

  <text x="28" y="116" font-family="sans-serif" font-size="14" fill="#475569">Donor Name</text>
  <text x="28" y="142" font-family="sans-serif" font-size="24" font-weight="700" fill="#0F172A">${escapeXml(pledge.fullName)}</text>

  <text x="410" y="116" font-family="sans-serif" font-size="14" fill="#475569">Blood Group</text>
  <text x="410" y="144" font-family="monospace" font-size="26" font-weight="700" fill="#0F766E">${escapeXml(pledge.bloodGroup)}</text>

  <text x="28" y="182" font-family="sans-serif" font-size="14" fill="#475569">Pledge Type</text>
  <text x="28" y="204" font-family="sans-serif" font-size="16" font-weight="600" fill="#0F172A">${escapeXml(pledgeTypeLabel)}</text>

  <text x="28" y="242" font-family="sans-serif" font-size="14" fill="#475569">Pledged Organs &amp; Tissues</text>
  <text x="28" y="264" font-family="sans-serif" font-size="15" font-weight="600" fill="#0F172A">${escapeXml(organsText.slice(0, 68))}</text>

  <text x="28" y="304" font-family="sans-serif" font-size="14" fill="#475569">Next of Kin / Witness</text>
  <text x="28" y="328" font-family="sans-serif" font-size="16" font-weight="600" fill="#0F172A">${escapeXml(pledge.nextOfKinName)} (${escapeXml(pledge.nextOfKinRelationship)}) · ${escapeXml(pledge.nextOfKinMobile)}</text>

  <text x="28" y="366" font-family="sans-serif" font-size="14" fill="#475569">Signed: ${escapeXml(pledge.typedSignature)} · Date: ${escapeXml(pledge.signedDate)} · City: ${escapeXml(pledge.city)}</text>
  <text x="28" y="408" font-family="sans-serif" font-size="13" fill="#B91C1C" font-weight="600">${escapeXml(t(cardLang, 'edOrganLegalNote'))}</text>

  <g transform="translate(595, 110)">
    <svg viewBox="0 0 29 29" width="136" height="136">${qrInner}</svg>
    <text x="68" y="156" text-anchor="middle" font-family="monospace" font-size="12" fill="#334155">${escapeXml(pledge.pledgeCode)}</text>
  </g>
</svg>`;
}

export const OrganPledgeTab: React.FC<OrganPledgeTabProps> = ({
  language,
  pledges,
  myPledgeId,
  onSelectMyPledgeId,
  onSavePledge,
  onWithdrawPledge,
}) => {
  const [mode, setMode] = useState<'card' | 'form'>(myPledgeId ? 'card' : 'form');
  const [editingPledgeId, setEditingPledgeId] = useState<string | null>(null);
  const [confirmWithdrawOpen, setConfirmWithdrawOpen] = useState(false);

  // Form fields
  const [fullName, setFullName] = useState('');
  const [age, setAge] = useState('30');
  const [sex, setSex] = useState<DonorSex>('female');
  const [bloodGroup, setBloodGroup] = useState<BloodGroup>('O+');
  const [city, setCity] = useState('Bengaluru');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState<Language>(language);
  const [pledgeType, setPledgeType] = useState<PledgeType>('after_death');
  const [allSuitableOrgans, setAllSuitableOrgans] = useState(true);
  const [selectedOrgans, setSelectedOrgans] = useState<OrganItem[]>([...ORGAN_ITEMS]);
  const [medicalConditions, setMedicalConditions] = useState<MedicalConditionItem[]>([]);
  const [medicalNotes, setMedicalNotes] = useState('');
  const [nextOfKinName, setNextOfKinName] = useState('');
  const [nextOfKinRelationship, setNextOfKinRelationship] = useState('');
  const [nextOfKinMobile, setNextOfKinMobile] = useState('');
  const [familyInformedConfirmed, setFamilyInformedConfirmed] = useState(false);
  const [consentChecked, setConsentChecked] = useState(false);
  const [typedSignature, setTypedSignature] = useState('');
  const [signedDate, setSignedDate] = useState(new Date().toISOString().slice(0, 10));
  const [formErrors, setFormErrors] = useState<string[]>([]);
  const [statusMessage, setStatusMessage] = useState('');

  const activePledges = useMemo(
    () => pledges.filter((p) => p.status === 'active'),
    [pledges]
  );

  const viewedPledge = useMemo(() => {
    if (!myPledgeId) return activePledges[0] ?? null;
    return pledges.find((p) => p.id === myPledgeId) ?? activePledges[0] ?? null;
  }, [pledges, activePledges, myPledgeId]);

  const startNewPledge = () => {
    setEditingPledgeId(null);
    setFullName('');
    setAge('30');
    setSex('female');
    setBloodGroup('O+');
    setCity('Bengaluru');
    setMobile('');
    setEmail('');
    setPreferredLanguage(language);
    setPledgeType('after_death');
    setAllSuitableOrgans(true);
    setSelectedOrgans([...ORGAN_ITEMS]);
    setMedicalConditions([]);
    setMedicalNotes('');
    setNextOfKinName('');
    setNextOfKinRelationship('');
    setNextOfKinMobile('');
    setFamilyInformedConfirmed(false);
    setConsentChecked(false);
    setTypedSignature('');
    setSignedDate(new Date().toISOString().slice(0, 10));
    setFormErrors([]);
    setMode('form');
  };

  const startEditPledge = (p: OrganPledge) => {
    setEditingPledgeId(p.id);
    setFullName(p.fullName);
    setAge(String(p.age));
    setSex(p.sex);
    setBloodGroup(p.bloodGroup);
    setCity(p.city);
    setMobile(p.mobile);
    setEmail(p.email || '');
    setPreferredLanguage(p.preferredLanguage);
    setPledgeType(p.pledgeType);
    setAllSuitableOrgans(p.allSuitableOrgans);
    setSelectedOrgans([...p.organs]);
    setMedicalConditions([...p.medicalConditions]);
    setMedicalNotes(p.medicalNotes);
    setNextOfKinName(p.nextOfKinName);
    setNextOfKinRelationship(p.nextOfKinRelationship);
    setNextOfKinMobile(p.nextOfKinMobile);
    setFamilyInformedConfirmed(p.familyInformedConfirmed);
    setConsentChecked(p.consentChecked);
    setTypedSignature(p.typedSignature);
    setSignedDate(p.signedDate);
    setFormErrors([]);
    setMode('form');
  };

  const toggleOrgan = (item: OrganItem) => {
    setAllSuitableOrgans(false);
    setSelectedOrgans((prev) =>
      prev.includes(item) ? prev.filter((o) => o !== item) : [...prev, item]
    );
  };

  const toggleCondition = (item: MedicalConditionItem) => {
    setMedicalConditions((prev) =>
      prev.includes(item) ? prev.filter((c) => c !== item) : [...prev, item]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormErrors([]);
    setStatusMessage('');

    const parsedAge = Number(age);
    const check = validateOrganPledge({
      fullName,
      age: parsedAge,
      city,
      mobile,
      allSuitableOrgans,
      organs: selectedOrgans,
      nextOfKinName,
      nextOfKinRelationship,
      nextOfKinMobile,
      familyInformedConfirmed,
      consentChecked,
      typedSignature,
      medicalNotes,
    });

    if (!check.valid) {
      setFormErrors(check.errors);
      return;
    }

    const existing = editingPledgeId
      ? pledges.find((p) => p.id === editingPledgeId)
      : undefined;
    const nowIso = new Date().toISOString();

    const saved: OrganPledge = {
      id: existing ? existing.id : `pledge-${Date.now()}`,
      pledgeCode: existing ? existing.pledgeCode : generatePledgeCode(pledges.length + 1),
      fullName: fullName.trim(),
      age: parsedAge,
      sex,
      bloodGroup,
      city: city.trim(),
      mobile: mobile.trim(),
      email: email.trim() || undefined,
      preferredLanguage,
      pledgeType,
      allSuitableOrgans,
      organs: allSuitableOrgans ? [...ORGAN_ITEMS] : selectedOrgans,
      medicalConditions,
      medicalNotes: medicalNotes.trim(),
      nextOfKinName: nextOfKinName.trim(),
      nextOfKinRelationship: nextOfKinRelationship.trim(),
      nextOfKinMobile: nextOfKinMobile.trim(),
      familyInformedConfirmed: true,
      consentChecked: true,
      typedSignature: typedSignature.trim(),
      signedDate,
      status: 'active',
      createdAt: existing ? existing.createdAt : nowIso,
      updatedAt: nowIso,
    };

    onSavePledge(saved, Boolean(existing));
    onSelectMyPledgeId(saved.id);
    setEditingPledgeId(null);
    setMode('card');
    setStatusMessage(
      existing
        ? 'Your organ donor pledge has been updated.'
        : `Organ donor pledge registered. Card ID: ${saved.pledgeCode}`
    );
  };

  const handleDownloadCard = (pledge: OrganPledge) => {
    const cardLang = language || pledge.preferredLanguage;
    const svg = buildDownloadableCardSvg(pledge, cardLang);
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `MediBridge-Organ-Donor-Card-${pledge.pledgeCode}.svg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handlePrintCard = () => {
    if (typeof window !== 'undefined') {
      window.print();
    }
  };

  const isMinorAge = age !== '' && Number(age) < 18;

  return (
    <div className="space-y-6">
      {/* Purpose, Legal & Ethics Notice, Official NOTTO Link */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl space-y-2">
            <div className="flex items-center gap-2 text-teal-800 font-bold text-base">
              <HeartHandshake className="h-5 w-5" aria-hidden="true" />
              <span>{t(language, 'edTabOrganPledge')}</span>
            </div>
            <p className="text-base text-slate-800 leading-relaxed">
              {t(language, 'edOrganPurpose')}
            </p>
            <p className="text-base font-medium text-slate-700">
              {t(language, 'edOrganIntentNote')}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={startNewPledge}
              className="min-h-11 rounded-lg bg-teal-700 px-4 py-2 text-base font-semibold text-white hover:bg-teal-800 whitespace-nowrap"
            >
              + {t(language, 'edNewPledgeBtn')}
            </button>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-base font-semibold text-red-900 flex items-start gap-2.5">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-700" aria-hidden="true" />
            <span>{t(language, 'edOrganLegalNote')}</span>
          </div>
          <div className="rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-base font-medium text-teal-950 flex items-start gap-2.5">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-teal-700" aria-hidden="true" />
            <span>{t(language, 'edOrganPrivacyNote')}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 border-t border-slate-200 pt-3 text-base">
          <a
            href={OFFICIAL_DIRECTORIES.nottoUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-semibold text-teal-800 underline hover:text-teal-950"
          >
            <span>{OFFICIAL_DIRECTORIES.nottoName}</span>
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </a>
          <a
            href={OFFICIAL_DIRECTORIES.jeevasarthakatheUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-semibold text-slate-800 underline hover:text-slate-950"
          >
            <span>{OFFICIAL_DIRECTORIES.jeevasarthakatheName}</span>
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </a>
        </div>
      </section>

      {statusMessage && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg border border-teal-300 bg-teal-50 px-4 py-3 text-base font-medium text-teal-900"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0 text-teal-700" aria-hidden="true" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Registered Pledges Switcher */}
      {activePledges.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
          <span className="text-base font-semibold text-slate-800">
            {t(language, 'edSamplePledgesLabel')}:
          </span>
          <div className="flex flex-wrap gap-2">
            {activePledges.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  onSelectMyPledgeId(p.id);
                  setMode('card');
                  setConfirmWithdrawOpen(false);
                }}
                className={`min-h-10 rounded-lg border px-3.5 py-2 text-base font-semibold transition-colors ${
                  mode === 'card' && viewedPledge?.id === p.id
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                }`}
              >
                {p.fullName} ({p.bloodGroup} · {p.pledgeCode})
              </button>
            ))}
          </div>
        </div>
      )}

      {/* GENERATED ORGAN DONOR CARD VIEW */}
      {mode === 'card' && viewedPledge && viewedPledge.status === 'active' ? (
        <section className="space-y-5">
          <article
            id="organ-donor-printable-card"
            className="mx-auto max-w-3xl overflow-hidden rounded-xl border-2 border-slate-900 bg-white"
          >
            {/* Card Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900 px-6 py-4 text-white">
              <div>
                <p className="text-base font-semibold text-teal-300">
                  MediBridge · Registry of Voluntary Intent
                </p>
                <h3 className="text-xl font-bold">{t(language, 'edOrganCardTitle')}</h3>
              </div>
              <div className="text-left sm:text-right">
                <p className="text-base text-slate-300">{t(language, 'edPledgeIdLabel')}</p>
                <p className="font-mono-tabular text-lg font-bold">{viewedPledge.pledgeCode}</p>
              </div>
            </div>

            {/* Card Body */}
            <div className="grid gap-6 p-6 sm:grid-cols-[1fr_auto] items-start">
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <p className="text-base text-slate-600">{t(language, 'edFullName')}</p>
                    <p className="text-xl font-bold text-slate-900">{viewedPledge.fullName}</p>
                    <p className="text-base text-slate-700">
                      Age {viewedPledge.age} · {viewedPledge.city} ·{' '}
                      {LANGUAGE_LABELS[viewedPledge.preferredLanguage]}
                    </p>
                  </div>
                  <div>
                    <p className="text-base text-slate-600">{t(language, 'edBloodGroup')}</p>
                    <p className="font-mono-tabular text-2xl font-bold text-teal-800">
                      {viewedPledge.bloodGroup}
                    </p>
                  </div>
                </div>

                <div>
                  <p className="text-base text-slate-600">{t(language, 'edPledgeTypeLabel')}</p>
                  <p className="text-base font-semibold text-slate-900">
                    {viewedPledge.pledgeType === 'after_death'
                      ? t(language, 'edPledgeAfterDeath')
                      : viewedPledge.pledgeType === 'living_donor'
                      ? t(language, 'edPledgeLiving')
                      : t(language, 'edPledgeBoth')}
                  </p>
                </div>

                <div>
                  <p className="text-base text-slate-600">{t(language, 'edOrgansSelectTitle')}</p>
                  <p className="text-base font-semibold text-slate-900">
                    {viewedPledge.allSuitableOrgans
                      ? t(language, 'edAllSuitableOrgans')
                      : viewedPledge.organs.map((o) => t(language, ORGAN_LABEL_KEYS[o])).join(', ')}
                  </p>
                </div>

                <div className="border-t border-slate-200 pt-3">
                  <p className="text-base text-slate-600">{t(language, 'edNextOfKinTitle')}</p>
                  <p className="text-base font-bold text-slate-900">
                    {viewedPledge.nextOfKinName} ({viewedPledge.nextOfKinRelationship}) ·{' '}
                    <span className="font-mono-tabular">{viewedPledge.nextOfKinMobile}</span>
                  </p>
                  <p className="mt-1 text-base text-teal-800 font-medium">
                    Family informed: Yes · Signed by {viewedPledge.typedSignature} on{' '}
                    <span className="font-mono-tabular">{viewedPledge.signedDate}</span>
                  </p>
                </div>
              </div>

              <div className="flex flex-col items-center gap-2">
                <QrCodeSvg
                  value={viewedPledge.pledgeCode}
                  size={132}
                  label={`QR code for pledge ${viewedPledge.pledgeCode}`}
                />
                <span className="font-mono-tabular text-base font-semibold text-slate-700">
                  {viewedPledge.pledgeCode}
                </span>
              </div>
            </div>

            <div className="border-t border-slate-200 bg-slate-50 px-6 py-3 text-base text-slate-700">
              {t(language, 'edOrganLegalNote')}
            </div>
          </article>

          {/* Card Actions: Print, Download, Edit, Withdraw */}
          <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handlePrintCard}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-base font-semibold text-white hover:bg-slate-800"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              <span>{t(language, 'edPrintCardBtn')}</span>
            </button>
            <button
              type="button"
              onClick={() => handleDownloadCard(viewedPledge)}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-base font-semibold text-white hover:bg-teal-800"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>{t(language, 'edDownloadCardBtn')}</span>
            </button>
            <button
              type="button"
              onClick={() => startEditPledge(viewedPledge)}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-base font-semibold text-slate-800 hover:bg-slate-50"
            >
              <Edit3 className="h-4 w-4" aria-hidden="true" />
              <span>{t(language, 'edEditPledgeBtn')}</span>
            </button>

            {!confirmWithdrawOpen ? (
              <button
                type="button"
                onClick={() => setConfirmWithdrawOpen(true)}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-red-300 bg-white px-4 py-2.5 text-base font-semibold text-red-700 hover:bg-red-50"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>{t(language, 'edWithdrawPledgeBtn')}</span>
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-red-300 bg-red-50 px-3.5 py-2">
                <span className="text-base font-semibold text-red-900">
                  Withdraw pledge {viewedPledge.pledgeCode}?
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onWithdrawPledge(viewedPledge.id);
                    setConfirmWithdrawOpen(false);
                    setStatusMessage(`Pledge ${viewedPledge.pledgeCode} has been withdrawn.`);
                    setMode('form');
                  }}
                  className="min-h-10 rounded-md bg-red-700 px-3 py-1.5 text-base font-semibold text-white"
                >
                  Confirm Withdraw
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmWithdrawOpen(false)}
                  className="min-h-10 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-base text-slate-800"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </section>
      ) : (
        /* ORGAN DONOR PLEDGE FORM */
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-slate-200 bg-white p-6 space-y-6"
          noValidate
        >
          {formErrors.length > 0 && (
            <div
              role="alert"
              className="rounded-lg border border-red-300 bg-red-50 p-4 text-base text-red-950 space-y-1"
            >
              <div className="flex items-center gap-2 font-bold">
                <AlertTriangle className="h-5 w-5 text-red-700" aria-hidden="true" />
                <span>Please correct the following:</span>
              </div>
              <ul className="list-disc pl-6">
                {formErrors.map((err) => (
                  <li key={err}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Personal Info (No Govt IDs or Bank Details) */}
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <label htmlFor="ed-org-name" className="block text-base font-semibold text-slate-800">
                {t(language, 'edFullName')} *
              </label>
              <input
                id="ed-org-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Arundhati Shenoy"
                className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-teal-700 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="ed-org-age" className="block text-base font-semibold text-slate-800">
                {t(language, 'edAge')} (18+) *
              </label>
              <input
                id="ed-org-age"
                type="number"
                min={1}
                max={100}
                value={age}
                onChange={(e) => setAge(e.target.value)}
                className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base font-mono-tabular text-slate-900 focus:border-teal-700 focus:outline-none"
              />
              {isMinorAge && (
                <p role="alert" className="mt-1 text-base font-semibold text-red-700">
                  {t(language, 'edMinorBlockedMsg')}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="ed-org-sex" className="block text-base font-semibold text-slate-800">
                {t(language, 'edSex')} *
              </label>
              <select
                id="ed-org-sex"
                value={sex}
                onChange={(e) => setSex(e.target.value as DonorSex)}
                className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900"
              >
                <option value="male">{t(language, 'edSexMale')}</option>
                <option value="female">{t(language, 'edSexFemale')}</option>
                <option value="other">{t(language, 'edSexOther')}</option>
              </select>
            </div>

            <div>
              <label htmlFor="ed-org-bg" className="block text-base font-semibold text-slate-800">
                {t(language, 'edBloodGroup')} *
              </label>
              <select
                id="ed-org-bg"
                value={bloodGroup}
                onChange={(e) => setBloodGroup(e.target.value as BloodGroup)}
                className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base font-mono-tabular text-slate-900"
              >
                {BLOOD_GROUPS.map((bg) => (
                  <option key={bg} value={bg}>
                    {bg}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="ed-org-city" className="block text-base font-semibold text-slate-800">
                {t(language, 'edCity')} *
              </label>
              <input
                id="ed-org-city"
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900"
              />
            </div>

            <div>
              <label htmlFor="ed-org-mobile" className="block text-base font-semibold text-slate-800">
                {t(language, 'edMobileNumber')} *
              </label>
              <input
                id="ed-org-mobile"
                type="tel"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="+91 90000 12345"
                className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base font-mono-tabular text-slate-900"
              />
            </div>

            <div>
              <label htmlFor="ed-org-email" className="block text-base font-semibold text-slate-800">
                {t(language, 'edEmailOptional')}
              </label>
              <input
                id="ed-org-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.org"
                className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="ed-org-lang" className="block text-base font-semibold text-slate-800">
                {t(language, 'edPreferredLanguage')}
              </label>
              <select
                id="ed-org-lang"
                value={preferredLanguage}
                onChange={(e) => setPreferredLanguage(e.target.value as Language)}
                className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900"
              >
                {(['en', 'hi', 'kn', 'ta', 'te'] as Language[]).map((code) => (
                  <option key={code} value={code}>
                    {LANGUAGE_LABELS[code]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Pledge Type */}
          <fieldset className="space-y-2 border-t border-slate-200 pt-5">
            <legend className="text-base font-bold text-slate-900">
              {t(language, 'edPledgeTypeLabel')} *
            </legend>
            <div className="grid gap-3 md:grid-cols-3">
              {(
                [
                  ['after_death', t(language, 'edPledgeAfterDeath')],
                  ['living_donor', t(language, 'edPledgeLiving')],
                  ['both', t(language, 'edPledgeBoth')],
                ] as const
              ).map(([val, label]) => (
                <label
                  key={val}
                  className={`flex items-start gap-3 rounded-lg border p-3.5 cursor-pointer text-base ${
                    pledgeType === val
                      ? 'border-teal-700 bg-teal-50 text-teal-950 font-semibold'
                      : 'border-slate-300 bg-white text-slate-800'
                  }`}
                >
                  <input
                    type="radio"
                    name="pledge-type"
                    checked={pledgeType === val}
                    onChange={() => setPledgeType(val)}
                    className="mt-1 h-4 w-4 text-teal-700"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </fieldset>

          {/* Organs & Tissues */}
          <fieldset className="space-y-3 border-t border-slate-200 pt-5">
            <legend className="text-base font-bold text-slate-900">
              {t(language, 'edOrgansSelectTitle')} *
            </legend>
            <label className="flex items-center gap-3 rounded-lg border border-teal-300 bg-teal-50/50 p-3.5 cursor-pointer text-base font-semibold text-teal-950">
              <input
                type="checkbox"
                checked={allSuitableOrgans}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setAllSuitableOrgans(checked);
                  setSelectedOrgans(checked ? [...ORGAN_ITEMS] : []);
                }}
                className="h-5 w-5 rounded border-slate-400 text-teal-700"
              />
              <span>{t(language, 'edAllSuitableOrgans')}</span>
            </label>

            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
              {ORGAN_ITEMS.map((item) => {
                const checked = allSuitableOrgans || selectedOrgans.includes(item);
                return (
                  <label
                    key={item}
                    className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-base text-slate-800 cursor-pointer hover:bg-slate-50"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleOrgan(item)}
                      className="h-4 w-4 rounded border-slate-400 text-teal-700"
                    />
                    <span>{t(language, ORGAN_LABEL_KEYS[item])}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          {/* Medical Conditions */}
          <fieldset className="space-y-3 border-t border-slate-200 pt-5">
            <legend className="text-base font-bold text-slate-900">
              {t(language, 'edMedicalConditionsTitle')}
            </legend>
            <p className="text-base text-slate-600">{t(language, 'edMedicalConditionsNote')}</p>

            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {MEDICAL_CONDITION_ITEMS.map((cond) => (
                <label
                  key={cond}
                  className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-base text-slate-800 cursor-pointer hover:bg-slate-50"
                >
                  <input
                    type="checkbox"
                    checked={medicalConditions.includes(cond)}
                    onChange={() => toggleCondition(cond)}
                    className="h-4 w-4 rounded border-slate-400 text-teal-700"
                  />
                  <span>{t(language, COND_LABEL_KEYS[cond])}</span>
                </label>
              ))}
            </div>

            <div>
              <label htmlFor="ed-org-med-notes" className="block text-base font-semibold text-slate-800">
                {t(language, 'edMedicalFreeText')}
              </label>
              <textarea
                id="ed-org-med-notes"
                rows={2}
                value={medicalNotes}
                onChange={(e) => setMedicalNotes(e.target.value)}
                placeholder="e.g. Current medicines or allergies (never enter Aadhaar or ID numbers)"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900"
              />
            </div>
          </fieldset>

          {/* Next of Kin / Witness & Family Consent */}
          <div className="space-y-4 rounded-lg border border-slate-200 bg-slate-50 p-5">
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                {t(language, 'edNextOfKinTitle')}
              </h3>
              <p className="mt-1 text-base text-slate-700">{t(language, 'edFamilyConsentWhy')}</p>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="ed-kin-name" className="block text-base font-semibold text-slate-800">
                  {t(language, 'edKinName')} *
                </label>
                <input
                  id="ed-kin-name"
                  type="text"
                  value={nextOfKinName}
                  onChange={(e) => setNextOfKinName(e.target.value)}
                  placeholder="e.g. Vivek Shenoy"
                  className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900"
                />
              </div>
              <div>
                <label htmlFor="ed-kin-rel" className="block text-base font-semibold text-slate-800">
                  {t(language, 'edKinRelation')} *
                </label>
                <input
                  id="ed-kin-rel"
                  type="text"
                  value={nextOfKinRelationship}
                  onChange={(e) => setNextOfKinRelationship(e.target.value)}
                  placeholder="e.g. Spouse, Parent, Sibling"
                  className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900"
                />
              </div>
              <div>
                <label htmlFor="ed-kin-mobile" className="block text-base font-semibold text-slate-800">
                  {t(language, 'edKinMobile')} *
                </label>
                <input
                  id="ed-kin-mobile"
                  type="tel"
                  value={nextOfKinMobile}
                  onChange={(e) => setNextOfKinMobile(e.target.value)}
                  placeholder="+91 90000 12346"
                  className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-base font-mono-tabular text-slate-900"
                />
              </div>
            </div>

            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={familyInformedConfirmed}
                onChange={(e) => setFamilyInformedConfirmed(e.target.checked)}
                className="mt-1 h-5 w-5 rounded border-slate-400 text-teal-700"
              />
              <span className="text-base font-semibold text-slate-900">
                {t(language, 'edFamilyInformedCheck')} *
              </span>
            </label>
          </div>

          {/* Pledge Consent & Typed Signature */}
          <div className="space-y-4 border-t border-slate-200 pt-5">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={consentChecked}
                onChange={(e) => setConsentChecked(e.target.checked)}
                className="mt-1 h-5 w-5 rounded border-slate-400 text-teal-700"
              />
              <span className="text-base text-slate-900">
                {t(language, 'edPledgeConsentCheck')} *
              </span>
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="ed-org-sig" className="block text-base font-semibold text-slate-800">
                  {t(language, 'edTypedSignature')} *
                </label>
                <input
                  id="ed-org-sig"
                  type="text"
                  value={typedSignature}
                  onChange={(e) => setTypedSignature(e.target.value)}
                  placeholder="Type your full name"
                  className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-lg italic font-serif text-slate-900"
                />
              </div>
              <div>
                <label htmlFor="ed-org-date" className="block text-base font-semibold text-slate-800">
                  {t(language, 'edSignedDate')}
                </label>
                <input
                  id="ed-org-date"
                  type="date"
                  value={signedDate}
                  onChange={(e) => setSignedDate(e.target.value)}
                  className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base font-mono-tabular text-slate-900"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={isMinorAge}
              className="min-h-12 rounded-lg bg-teal-700 px-6 py-3 text-base font-bold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-slate-400"
            >
              {editingPledgeId
                ? t(language, 'edUpdatePledgeBtn')
                : t(language, 'edSubmitPledgeBtn')}
            </button>
            {viewedPledge && viewedPledge.status === 'active' && (
              <button
                type="button"
                onClick={() => setMode('card')}
                className="min-h-12 rounded-lg border border-slate-300 bg-white px-5 py-3 text-base font-semibold text-slate-800 hover:bg-slate-50"
              >
                Back to Donor Card
              </button>
            )}
          </div>
        </form>
      )}
    </div>
  );
};
