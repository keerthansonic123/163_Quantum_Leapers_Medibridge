import { Doctor, MediBridgeState, Patient } from '../types';
import { AddonStoreState } from '../types/addons';
import { sendAlert } from './messagingService';
import { formatRelativeTime } from '../utils/clinicalLogic';

function formatShortTime(): string {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function dispatchCheckInAlerts(
  addonState: AddonStoreState,
  baseState: MediBridgeState,
  patient: Patient,
  escalated: boolean,
  reasons: string[]
): AddonStoreState {
  if (!escalated) return addonState;

  let next = addonState;
  const doctor: Doctor | undefined = baseState.doctors.find(
    (d) => d.id === patient.assignedDoctorId
  );
  const docProfile = doctor ? next.profiles[doctor.id] : undefined;
  const patProfile = next.profiles[patient.id];
  const valText = reasons.join(', ') || 'Threshold crossed';

  if (docProfile) {
    // 1. Threshold crossed alert to doctor
    const res1 = sendAlert(next, {
      to: docProfile,
      ruleId: 'doc_threshold_crossed',
      templateId: 'doc_threshold_crossed',
      isCritical: true,
      actionUrl: `/doctor?patient=${patient.id}`,
      variables: {
        patient_name: patient.name,
        severity: 'CRITICAL',
        value: valText,
        time: formatShortTime(),
        link: `/doctor?patient=${patient.id}`,
      },
    });
    next = res1.nextAddonState;

    // 2. Patient moved to critical list (if previously not critical)
    if (!patient.isCritical) {
      const res2 = sendAlert(next, {
        to: docProfile,
        ruleId: 'doc_critical_moved',
        templateId: 'doc_critical_moved',
        isCritical: true,
        actionUrl: `/doctor?patient=${patient.id}`,
        variables: {
          patient_name: patient.name,
          value: valText,
          time: formatShortTime(),
          link: `/doctor?patient=${patient.id}`,
        },
      });
      next = res2.nextAddonState;
    }
  }

  // 3. Friendly attention alert to patient in patient's preferred language
  if (patProfile) {
    const resPat = sendAlert(next, {
      to: patProfile,
      ruleId: 'pat_reading_attention',
      templateId: 'pat_reading_attention',
      isCritical: true,
      actionUrl: '/patient',
      variables: {
        patient_name: patient.name,
        doctor_name: doctor?.name || 'your doctor',
        value: valText,
      },
    });
    next = resPat.nextAddonState;
  }

  return next;
}

export function dispatchMedicationAlerts(
  addonState: AddonStoreState,
  baseState: MediBridgeState,
  patient: Patient,
  medName: string,
  action: 'taken' | 'missed',
  escalated: boolean
): AddonStoreState {
  if (action !== 'missed') return addonState;

  let next = addonState;
  const doctor = baseState.doctors.find((d) => d.id === patient.assignedDoctorId);
  const patProfile = next.profiles[patient.id];
  const docProfile = doctor ? next.profiles[doctor.id] : undefined;

  if (patProfile) {
    const resPat = sendAlert(next, {
      to: patProfile,
      ruleId: 'pat_missed_dose',
      templateId: 'pat_missed_dose',
      isCritical: false,
      variables: {
        patient_name: patient.name,
        medicine: medName,
        time: formatShortTime(),
      },
    });
    next = resPat.nextAddonState;
  }

  if (escalated && docProfile) {
    const resDoc = sendAlert(next, {
      to: docProfile,
      ruleId: 'doc_missed_doses',
      templateId: 'doc_missed_doses',
      isCritical: true,
      actionUrl: `/doctor?patient=${patient.id}`,
      variables: {
        patient_name: patient.name,
        medicine: medName,
        time: formatRelativeTime(new Date().toISOString()),
        link: `/doctor?patient=${patient.id}`,
      },
    });
    next = resDoc.nextAddonState;
  }

  return next;
}

export function dispatchSosAlert(
  addonState: AddonStoreState,
  baseState: MediBridgeState,
  patient: Patient,
  note?: string
): AddonStoreState {
  const doctor = baseState.doctors.find((d) => d.id === patient.assignedDoctorId);
  const docProfile = doctor ? addonState.profiles[doctor.id] : undefined;
  if (!docProfile) return addonState;

  const res = sendAlert(addonState, {
    to: docProfile,
    ruleId: 'doc_sos_pressed',
    templateId: 'doc_sos_pressed',
    isCritical: true,
    actionUrl: `/doctor?patient=${patient.id}`,
    variables: {
      patient_name: patient.name,
      time: formatShortTime(),
      value: note?.trim() || 'Urgent SOS callback requested',
      link: `/doctor?patient=${patient.id}`,
    },
  });
  return res.nextAddonState;
}

export function dispatchOrderUpdateAlert(
  addonState: AddonStoreState,
  patient: Patient,
  doctor: Doctor,
  itemName: string,
  statusLabel: string
): AddonStoreState {
  const patProfile = addonState.profiles[patient.id];
  if (!patProfile) return addonState;

  const res = sendAlert(addonState, {
    to: patProfile,
    ruleId: 'pat_doctor_update',
    templateId: 'pat_doctor_update',
    isCritical: false,
    actionUrl: '/patient',
    variables: {
      patient_name: patient.name,
      doctor_name: doctor.name,
      value: `${itemName} (${statusLabel})`,
      link: '/patient',
    },
  });
  return res.nextAddonState;
}
