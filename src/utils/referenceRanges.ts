import { Language, Patient } from '../types';
import {
  EvaluatedHealthParam,
  HealthParamKey,
  HealthStatusLevel,
  PatientRangeOverride,
  ReferenceRangeDef,
  SimpleExplanationContent,
} from '../types/addons';

export const REFERENCE_RANGES: Record<HealthParamKey, ReferenceRangeDef> = {
  systolicBP: {
    key: 'systolicBP',
    medicalName: 'Blood Pressure (BP) — Systolic (Top)',
    unit: 'mmHg',
    minScale: 70,
    maxScale: 210,
    normalMin: 90,
    normalMax: 129,
    amberLowMin: 85,
    amberHighMax: 159,
    plainNormalRange: '90 to 129 mmHg (top number)',
    category: 'vitals',
  },
  diastolicBP: {
    key: 'diastolicBP',
    medicalName: 'Blood Pressure (BP) — Diastolic (Bottom)',
    unit: 'mmHg',
    minScale: 45,
    maxScale: 130,
    normalMin: 60,
    normalMax: 84,
    amberLowMin: 55,
    amberHighMax: 99,
    plainNormalRange: '60 to 84 mmHg (bottom number)',
    category: 'vitals',
  },
  fastingSugar: {
    key: 'fastingSugar',
    medicalName: 'Fasting Blood Sugar',
    unit: 'mg/dL',
    minScale: 50,
    maxScale: 340,
    normalMin: 70,
    normalMax: 130,
    amberLowMin: 65,
    amberHighMax: 199,
    plainNormalRange: '70 to 130 mg/dL before food',
    category: 'vitals',
  },
  postMealSugar: {
    key: 'postMealSugar',
    medicalName: 'Post-Meal Blood Sugar (PP)',
    unit: 'mg/dL',
    minScale: 60,
    maxScale: 360,
    normalMin: 80,
    normalMax: 159,
    amberLowMin: 70,
    amberHighMax: 220,
    plainNormalRange: 'Under 160 mg/dL after a meal',
    category: 'labs',
  },
  hba1c: {
    key: 'hba1c',
    medicalName: 'HbA1c (3-Month Sugar Average)',
    unit: '%',
    minScale: 4,
    maxScale: 13,
    normalMin: 4.0,
    normalMax: 6.4,
    amberLowMin: 3.8,
    amberHighMax: 7.9,
    plainNormalRange: 'Below 6.5% (3-month sugar average)',
    category: 'labs',
  },
  heartRate: {
    key: 'heartRate',
    medicalName: 'Heart Rate (Pulse)',
    unit: 'bpm',
    minScale: 40,
    maxScale: 150,
    normalMin: 60,
    normalMax: 100,
    amberLowMin: 50,
    amberHighMax: 115,
    plainNormalRange: '60 to 100 beats per minute',
    category: 'vitals',
  },
  temperatureF: {
    key: 'temperatureF',
    medicalName: 'Body Temperature',
    unit: '°F',
    minScale: 95,
    maxScale: 105,
    normalMin: 97.0,
    normalMax: 99.2,
    amberLowMin: 96.0,
    amberHighMax: 101.4,
    plainNormalRange: '97.0 to 99.2 °F',
    category: 'vitals',
  },
  spo2: {
    key: 'spo2',
    medicalName: 'SpO2 (Blood Oxygen)',
    unit: '%',
    minScale: 80,
    maxScale: 100,
    normalMin: 95,
    normalMax: 100,
    amberLowMin: 92,
    amberHighMax: 100,
    plainNormalRange: '95% to 100% oxygen in blood',
    category: 'vitals',
  },
  bmi: {
    key: 'bmi',
    medicalName: 'Weight / BMI',
    unit: 'kg/m²',
    minScale: 14,
    maxScale: 40,
    normalMin: 18.5,
    normalMax: 24.9,
    amberLowMin: 17.0,
    amberHighMax: 29.9,
    plainNormalRange: '18.5 to 24.9 kg/m²',
    category: 'vitals',
  },
  cholesterol: {
    key: 'cholesterol',
    medicalName: 'LDL Cholesterol',
    unit: 'mg/dL',
    minScale: 40,
    maxScale: 240,
    normalMin: 40,
    normalMax: 100,
    amberLowMin: 35,
    amberHighMax: 139,
    plainNormalRange: 'Below 100 mg/dL',
    category: 'labs',
  },
  hemoglobin: {
    key: 'hemoglobin',
    medicalName: 'Haemoglobin (Hb)',
    unit: 'g/dL',
    minScale: 6,
    maxScale: 18,
    normalMin: 12.0,
    normalMax: 17.0,
    amberLowMin: 9.5,
    amberHighMax: 18.0,
    plainNormalRange: '12.0 to 17.0 g/dL',
    category: 'labs',
  },
  creatinine: {
    key: 'creatinine',
    medicalName: 'Serum Creatinine (Kidney)',
    unit: 'mg/dL',
    minScale: 0.4,
    maxScale: 3.5,
    normalMin: 0.6,
    normalMax: 1.2,
    amberLowMin: 0.5,
    amberHighMax: 1.7,
    plainNormalRange: '0.6 to 1.2 mg/dL',
    category: 'labs',
  },
};

export function computeParameterStatus(
  key: HealthParamKey,
  value: number,
  override?: PatientRangeOverride
): HealthStatusLevel {
  const base = REFERENCE_RANGES[key];
  const normalMin = override?.normalMin ?? base.normalMin;
  const normalMax = override?.normalMax ?? base.normalMax;
  const amberLowMin = override?.amberLowMin ?? base.amberLowMin ?? normalMin;
  const amberHighMax = override?.amberHighMax ?? base.amberHighMax;

  if (value >= normalMin && value <= normalMax) {
    return 'green';
  }
  if (value >= amberLowMin && value <= amberHighMax) {
    return 'amber';
  }
  return 'red';
}

export function computeMarkerPercent(key: HealthParamKey, value: number): number {
  const def = REFERENCE_RANGES[key];
  const pct = ((value - def.minScale) / (def.maxScale - def.minScale)) * 100;
  return Math.max(4, Math.min(96, Math.round(pct)));
}

export function evaluateSingleParameter(
  key: HealthParamKey,
  numericValue: number,
  options: {
    displayValue?: string;
    sourceLabel: string;
    recordedAt: string;
    override?: PatientRangeOverride;
  }
): EvaluatedHealthParam {
  const def = REFERENCE_RANGES[key];
  const normalMin = options.override?.normalMin ?? def.normalMin;
  const normalMax = options.override?.normalMax ?? def.normalMax;
  const amberLowMin = options.override?.amberLowMin ?? def.amberLowMin;
  const amberHighMax = options.override?.amberHighMax ?? def.amberHighMax;

  return {
    key,
    medicalName: def.medicalName,
    displayValue: options.displayValue ?? `${numericValue} ${def.unit}`,
    numericValue,
    unit: def.unit,
    status: computeParameterStatus(key, numericValue, options.override),
    range: def,
    effectiveNormalMin: normalMin,
    effectiveNormalMax: normalMax,
    effectiveAmberLowMin: amberLowMin,
    effectiveAmberHighMax: amberHighMax,
    markerPercent: computeMarkerPercent(key, numericValue),
    sourceLabel: options.sourceLabel,
    recordedAt: options.recordedAt,
  };
}

export function extractPatientParameters(
  patient: Patient,
  customRanges?: Partial<Record<HealthParamKey, PatientRangeOverride>>
): EvaluatedHealthParam[] {
  const items: EvaluatedHealthParam[] = [];
  const latest =
    patient.vitalsHistory.length > 0
      ? patient.vitalsHistory[patient.vitalsHistory.length - 1]
      : null;

  if (latest) {
    items.push(
      evaluateSingleParameter('systolicBP', latest.systolicBP, {
        displayValue: `${latest.systolicBP} / ${latest.diastolicBP} mmHg`,
        sourceLabel: latest.source.toUpperCase(),
        recordedAt: latest.timestamp,
        override: customRanges?.systolicBP,
      }),
      evaluateSingleParameter('fastingSugar', latest.bloodSugar, {
        displayValue: `${latest.bloodSugar} mg/dL`,
        sourceLabel: latest.source.toUpperCase(),
        recordedAt: latest.timestamp,
        override: customRanges?.fastingSugar,
      }),
      evaluateSingleParameter('spo2', latest.spo2, {
        displayValue: `${latest.spo2}%`,
        sourceLabel: latest.source.toUpperCase(),
        recordedAt: latest.timestamp,
        override: customRanges?.spo2,
      }),
      evaluateSingleParameter('temperatureF', latest.temperatureF, {
        displayValue: `${latest.temperatureF.toFixed(1)} °F`,
        sourceLabel: latest.source.toUpperCase(),
        recordedAt: latest.timestamp,
        override: customRanges?.temperatureF,
      }),
      evaluateSingleParameter('heartRate', latest.heartRate, {
        displayValue: `${latest.heartRate} bpm`,
        sourceLabel: latest.source.toUpperCase(),
        recordedAt: latest.timestamp,
        override: customRanges?.heartRate,
      })
    );
  }

  // Parse common lab markers from patient's health records summaries
  const seenKeys = new Set<HealthParamKey>();
  for (const rec of patient.records) {
    const text = `${rec.title} ${rec.summary}`;

    const hba1cMatch = text.match(/HbA1c\s*[:=]?\s*(\d+(?:\.\d+)?)\s*%/i);
    if (hba1cMatch && !seenKeys.has('hba1c')) {
      seenKeys.add('hba1c');
      const val = parseFloat(hba1cMatch[1]);
      items.push(
        evaluateSingleParameter('hba1c', val, {
          displayValue: `${val}%`,
          sourceLabel: rec.title,
          recordedAt: rec.date,
          override: customRanges?.hba1c,
        })
      );
    }

    const ppMatch = text.match(/PP\s*(?:avg|sugar|glucose)?\s*[:=]?\s*(\d+(?:\.\d+)?)\s*mg\/dL/i);
    if (ppMatch && !seenKeys.has('postMealSugar')) {
      seenKeys.add('postMealSugar');
      const val = parseFloat(ppMatch[1]);
      items.push(
        evaluateSingleParameter('postMealSugar', val, {
          displayValue: `${val} mg/dL`,
          sourceLabel: rec.title,
          recordedAt: rec.date,
          override: customRanges?.postMealSugar,
        })
      );
    }

    const ldlMatch = text.match(/(?:LDL|Cholesterol)\s*[:=]?\s*(\d+(?:\.\d+)?)\s*mg\/dL/i);
    if (ldlMatch && !seenKeys.has('cholesterol')) {
      seenKeys.add('cholesterol');
      const val = parseFloat(ldlMatch[1]);
      items.push(
        evaluateSingleParameter('cholesterol', val, {
          displayValue: `${val} mg/dL`,
          sourceLabel: rec.title,
          recordedAt: rec.date,
          override: customRanges?.cholesterol,
        })
      );
    }

    const hbMatch = text.match(/(?:Hemoglobin|Haemoglobin|Hb)\s*[:=]?\s*(\d+(?:\.\d+)?)\s*g\/dL/i);
    if (hbMatch && !seenKeys.has('hemoglobin')) {
      seenKeys.add('hemoglobin');
      const val = parseFloat(hbMatch[1]);
      items.push(
        evaluateSingleParameter('hemoglobin', val, {
          displayValue: `${val} g/dL`,
          sourceLabel: rec.title,
          recordedAt: rec.date,
          override: customRanges?.hemoglobin,
        })
      );
    }

    const crMatch = text.match(/Creatinine\s*[:=]?\s*(\d+(?:\.\d+)?)\s*mg\/dL/i);
    if (crMatch && !seenKeys.has('creatinine')) {
      seenKeys.add('creatinine');
      const val = parseFloat(crMatch[1]);
      items.push(
        evaluateSingleParameter('creatinine', val, {
          displayValue: `${val} mg/dL`,
          sourceLabel: rec.title,
          recordedAt: rec.date,
          override: customRanges?.creatinine,
        })
      );
    }

    const bmiMatch = text.match(/BMI\s*[:=]?\s*(\d+(?:\.\d+)?)/i);
    if (bmiMatch && !seenKeys.has('bmi')) {
      seenKeys.add('bmi');
      const val = parseFloat(bmiMatch[1]);
      items.push(
        evaluateSingleParameter('bmi', val, {
          displayValue: `${val} kg/m²`,
          sourceLabel: rec.title,
          recordedAt: rec.date,
          override: customRanges?.bmi,
        })
      );
    }
  }

  return items;
}

const PARAM_SIMPLE_NAMES: Record<HealthParamKey, Record<Language, string>> = {
  systolicBP: {
    en: 'blood pressure',
    hi: 'रक्तचाप (BP)',
    kn: 'ರಕ್ತದೊತ್ತಡ (BP)',
    ta: 'இரத்த அழுத்தம் (BP)',
    te: 'రక్తపోటు (BP)',
  },
  diastolicBP: {
    en: 'lower blood pressure',
    hi: 'निचला रक्तचाप',
    kn: 'ಕೆಳಗಿನ ರಕ್ತದೊತ್ತಡ',
    ta: 'கீழ் இரத்த அழுத்தம்',
    te: 'క్రింది రక్తపోటు',
  },
  fastingSugar: {
    en: 'blood sugar',
    hi: 'ब्लड शुगर',
    kn: 'ರಕ್ತದ ಸಕ್ಕರೆ',
    ta: 'இரத்த சர்க்கரை',
    te: 'రక్తంలో చక్కెర',
  },
  postMealSugar: {
    en: 'after-meal blood sugar',
    hi: 'खाने के बाद का शुगर',
    kn: 'ಊಟದ ನಂತರದ ಸಕ್ಕರೆ',
    ta: 'சாப்பிட்ட பின் சர்க்கரை',
    te: 'భోజనం తర్వాత చక్కెర',
  },
  hba1c: {
    en: '3-month sugar average (HbA1c)',
    hi: '3 महीने का औसत शुगर (HbA1c)',
    kn: '3 ತಿಂಗಳ ಸಕ್ಕರೆ ಸರಾಸರಿ (HbA1c)',
    ta: '3 மாத சர்க்கரை சராசரி (HbA1c)',
    te: '3 నెలల చక్కెర సగటు (HbA1c)',
  },
  heartRate: {
    en: 'heart beat rate',
    hi: 'दिल की धड़कन',
    kn: 'ಹೃದಯ ಬಡಿತ',
    ta: 'இதயத் துடிப்பு',
    te: 'గుండె స్పందన రేటు',
  },
  temperatureF: {
    en: 'body temperature',
    hi: 'शरीर का तापमान',
    kn: 'ದೇಹದ ಉಷ್ಣತೆ',
    ta: 'உடல் வெப்பநிலை',
    te: 'శరీర ఉష్ణోగ్రత',
  },
  spo2: {
    en: 'blood oxygen level (SpO2)',
    hi: 'रक्त में ऑक्सीजन (SpO2)',
    kn: 'ರಕ್ತದ ಆಮ್ಲಜನಕ (SpO2)',
    ta: 'இரத்த ஆக்சிஜன் அளவு (SpO2)',
    te: 'రక్త ఆక్సిజన్ స్థాయి (SpO2)',
  },
  bmi: {
    en: 'body weight score (BMI)',
    hi: 'वज़न और BMI',
    kn: 'ದೇಹದ ತೂಕ (BMI)',
    ta: 'உடல் எடை அளவு (BMI)',
    te: 'శరీర బరువు (BMI)',
  },
  cholesterol: {
    en: 'cholesterol (blood fat)',
    hi: 'कोलेस्ट्रॉल',
    kn: 'ಕೊಲೆಸ್ಟರಾಲ್',
    ta: 'கொழுப்பு அளவு (கொலஸ்ட்ரால்)',
    te: 'కొలెస్ట్రాల్',
  },
  hemoglobin: {
    en: 'blood strength (Haemoglobin)',
    hi: 'खून की मात्रा (हीमोग्लोबिन)',
    kn: 'ರಕ್ತದ ಶಕ್ತಿ (ಹಿಮೋಗ್ಲೋಬಿನ್)',
    ta: 'இரத்த அளவு (ஹீமோகுளோபின்)',
    te: 'రక్త బలం (హిమోగ్లోబిన్)',
  },
  creatinine: {
    en: 'kidney filter test (Creatinine)',
    hi: 'किडनी जांच (क्रिएटिनिन)',
    kn: 'ಕಿಡ್ನಿ ಪರೀಕ್ಷೆ (ಕ್ರಿಯೇಟಿನಿನ್)',
    ta: 'சிறுநீரக பரிசோதனை (கிரியேட்டினின்)',
    te: 'కిడ్నీ పరీక్ష (క్రియాటినిన్)',
  },
};

export function getOfflineFallbackExplanation(
  param: EvaluatedHealthParam,
  language: Language
): SimpleExplanationContent {
  const name = PARAM_SIMPLE_NAMES[param.key]?.[language] ?? PARAM_SIMPLE_NAMES[param.key].en;
  const val = param.displayValue;
  const isLow = param.numericValue < param.effectiveNormalMin;

  if (language === 'hi') {
    if (param.status === 'green') {
      return {
        oneLiner: `आपका ${name} (${val}) सामान्य है और ठीक दिख रहा है।`,
        whatItMeans: `यह नंबर बताता है कि शरीर में ${name} सही सीमा (${param.range.plainNormalRange}) के अंदर है। आपकी दवा और दिनचर्या अच्छा काम कर रही है।`,
        whatToDo: ['अपनी दवाइयाँ समय पर लेते रहें।', 'रोज़ थोड़ा टहलें और सादा घर का खाना खाएँ।'],
        fromAi: false,
      };
    }
    if (param.status === 'amber') {
      return {
        oneLiner: `आपका ${name} (${val}) थोड़ा ${isLow ? 'कम' : 'ज़्यादा'} है, इस पर ध्यान रखें।`,
        whatItMeans: `यह रीडिंग सामान्य सीमा से थोड़ा बाहर है। अभी घबराने की बात नहीं है, पर इसे कम या सही रखने के लिए रोज़ जांच ज़रूरी है।`,
        whatToDo: ['आज कोई भी दवा की खुराक न छोड़ें।', 'नमक और मीठा कम रखें और कल फिर रीडिंग जाँचें।'],
        fromAi: false,
      };
    }
    return {
      oneLiner: `आपका ${name} (${val}) सामान्य से काफी ${isLow ? 'कम' : 'अधिक'} है — कृपया जल्द डॉक्टर से बात करें।`,
      whatItMeans: `यह मान सुरक्षित सीमा से बाहर है और शरीर पर दबाव डाल सकता है। डॉक्टर की सलाह से दवा या देखभाल में तुरंत मदद मिल सकती है।`,
      whatToDo: ['आज ही अपने डॉक्टर या आशा कार्यकर्ता को यह रीडिंग दिखाएँ।', 'चक्कर, सीने में दर्द या सांस फूलने पर तुरंत 108 पर कॉल करें।'],
      fromAi: false,
    };
  }

  if (language === 'kn') {
    if (param.status === 'green') {
      return {
        oneLiner: `ನಿಮ್ಮ ${name} (${val}) ಸಾಮಾನ್ಯವಾಗಿದೆ ಮತ್ತು ಉತ್ತಮವಾಗಿದೆ.`,
        whatItMeans: `ಈ ಸಂಖ್ಯೆಯು ನಿಮ್ಮ ${name} ಸುರಕ್ಷಿತ ಮಿತಿಯ (${param.range.plainNormalRange}) ಒಳಗಿದೆ ಎಂದು ತೋರಿಸುತ್ತದೆ. ನಿಮ್ಮ ಔಷಧ ಮತ್ತು ಆಹಾರ ಪದ್ಧತಿ ಚೆನ್ನಾಗಿ ಕೆಲಸ ಮಾಡುತ್ತಿದೆ.`,
        whatToDo: ['ನಿಮ್ಮ ಮಾತ್ರೆಗಳನ್ನು ಪ್ರತಿದಿನ ಸಮಯಕ್ಕೆ ಸರಿಯಾಗಿ ತೆಗೆದುಕೊಳ್ಳಿ.', 'ಪ್ರತಿದಿನ ಸ್ವಲ್ಪ ನಡೆಯಿರಿ ಮತ್ತು ಸರಳ ಮನೆ ಆಹಾರ ಸೇವಿಸಿ.'],
        fromAi: false,
      };
    }
    if (param.status === 'amber') {
      return {
        oneLiner: `ನಿಮ್ಮ ${name} (${val}) ಸ್ವಲ್ಪ ${isLow ? 'ಕಡಿಮೆ' : 'ಹೆಚ್ಚಾಗಿದೆ'}, ಇದರ ಮೇಲೆ ಗಮನ ಇರಲಿ.`,
        whatItMeans: `ಈ ರೀಡಿಂಗ್ ಸಾಮಾನ್ಯ ಮಿತಿಗಿಂತ ಸ್ವಲ್ಪ ಹೊರಗಿದೆ. ಇದನ್ನು ನಿಯಂತ್ರಣದಲ್ಲಿಡಲು ಆಹಾರ ಮತ್ತು ಔಷಧ ಸಮಯಪಾಲನೆ ಸಹಾಯ ಮಾಡುತ್ತದೆ.`,
        whatToDo: ['ಇಂದು ಯಾವುದೇ ಮಾತ್ರೆ ಡೋಸ್ ತಪ್ಪಿಸಬೇಡಿ.', 'ಉಪ್ಪು ಮತ್ತು ಸಿಹಿ ಕಡಿಮೆ ಮಾಡಿ, ನಾಳೆ ಮತ್ತೆ ಪರೀಕ್ಷಿಸಿ.'],
        fromAi: false,
      };
    }
    return {
      oneLiner: `ನಿಮ್ಮ ${name} (${val}) ಮಿತಿಗಿಂತ ತುಂಬಾ ${isLow ? 'ಕಡಿಮೆ' : 'ಹೆಚ್ಚಾಗಿದೆ'} — ದಯವಿಟ್ಟು ಬೇಗ ವೈದ್ಯರೊಂದಿಗೆ ಮಾತನಾಡಿ.`,
      whatItMeans: `ಈ ಮೌಲ್ಯವು ಸುರಕ್ಷಿತ ಮಿತಿಗಿಂತ ಹೊರಗಿದ್ದು ವೈದ್ಯರ ಸಲಹೆ ಅಗತ್ಯವಿದೆ. ತಕ್ಷಣ ಪರೀಕ್ಷಿಸುವುದರಿಂದ ತೊಂದರೆಯನ್ನು ತಪ್ಪಿಸಬಹುದು.`,
      whatToDo: ['ಇಂದೇ ನಿಮ್ಮ ವೈದ್ಯರಿಗೆ ಅಥವಾ ಆಶಾ ಕಾರ್ಯಕರ್ತರಿಗೆ ಕರೆ ಮಾಡಿ.', 'ಅಸ್ವಸ್ಥತೆ, ತಲೆಸುತ್ತು ಅಥವಾ ಉಸಿರಾಟದ ತೊಂದರೆಯಾದರೆ 108 ಕ್ಕೆ ಕರೆ ಮಾಡಿ.'],
      fromAi: false,
    };
  }

  if (language === 'ta') {
    if (param.status === 'green') {
      return {
        oneLiner: `உங்கள் ${name} (${val}) சாதாரணமாகவும் நன்றாகவும் உள்ளது.`,
        whatItMeans: `இந்த அளவு பாதுகாப்பான வரம்பிற்குள் (${param.range.plainNormalRange}) உள்ளது. உங்கள் மருந்து மற்றும் அன்றாட பழக்கம் நன்றாக உதவுகிறது.`,
        whatToDo: ['மருந்துகளை தினமும் சரியான நேரத்தில் எடுத்துக் கொள்ளுங்கள்.', 'தினமும் சிறிது நேரம் நடந்து எளிய உணவை உண்ணுங்கள்.'],
        fromAi: false,
      };
    }
    if (param.status === 'amber') {
      return {
        oneLiner: `உங்கள் ${name} (${val}) சற்று ${isLow ? 'குறைவாக' : 'அதிகமாக'} உள்ளது; கவனமாக இருங்கள்.`,
        whatItMeans: `இந்த அளவு வழக்கமான வரம்பை விட சற்று மாறியுள்ளது. சரியான நேரத்தில் மருந்து மற்றும் உணவு எடுப்பதன் மூலம் இதைச் சீராக்கலாம்.`,
        whatToDo: ['இன்று எந்த மருந்தையும் தவறவிடாதீர்கள்.', 'உப்பு, இனிப்பைக் குறைத்து நாளை மீண்டும் அளவைப் பாருங்கள்.'],
        fromAi: false,
      };
    }
    return {
      oneLiner: `உங்கள் ${name} (${val}) பாதுகாப்பான அளவை விட ${isLow ? 'மிகக் குறைவாக' : 'மிக அதிகமாக'} உள்ளது — விரைவில் மருத்துவரிடம் பேசுங்கள்.`,
      whatItMeans: `இந்த அளவு உடலுக்கு அழுத்தம் கொடுக்கலாம் என்பதால் மருத்துவரின் ஆலோசனை உடனே தேவைப்படுகிறது.`,
      whatToDo: ['இன்றே உங்கள் மருத்துவர் அல்லது சுகாதாரப் பணியாளரைத் தொடர்பு கொள்ளுங்கள்.', 'உடல்நலக்குறைவு அல்லது மயக்கம் இருந்தால் 108 அழைக்கவும்.'],
      fromAi: false,
    };
  }

  if (language === 'te') {
    if (param.status === 'green') {
      return {
        oneLiner: `మీ ${name} (${val}) సాధారణంగా మరియు బాగుంది.`,
        whatItMeans: `ఈ విలువ సురక్షితమైన సాధారణ స్థాయి (${param.range.plainNormalRange}) లోపల ఉంది. మీ మందులు మరియు ఆహారపు అలవాట్లు బాగా పనిచేస్తున్నాయి.`,
        whatToDo: ['మీ మందులను రోజూ సమయానికి వేసుకోండి.', 'రోజూ కొద్దిసేపు నడవండి మరియు సాధారణ ఇంటి భోజనం తీసుకోండి.'],
        fromAi: false,
      };
    }
    if (param.status === 'amber') {
      return {
        oneLiner: `మీ ${name} (${val}) కొద్దిగా ${isLow ? 'తక్కువగా' : 'ఎక్కువగా'} ఉంది, దీనిపై శ్రద్ధ పెట్టండి.`,
        whatItMeans: `ఈ రీడింగ్ సాధారణ పరిధి కంటే కొంచెం బయట ఉంది. సమయానికి మందులు వేసుకోవడం మరియు ఆహార జాగ్రత్తలు దీన్ని సరిచేస్తాయి.`,
        whatToDo: ['ఈ రోజు ఏ మందునూ మర్చిపోకండి.', 'ఉప్పు, తీపి తగ్గించి రేపు మళ్లీ పరీక్షించండి.'],
        fromAi: false,
      };
    }
    return {
      oneLiner: `మీ ${name} (${val}) సాధారణం కంటే చాలా ${isLow ? 'తక్కువగా' : 'ఎక్కువగా'} ఉంది — త్వరగా డాక్టర్‌తో మాట్లాడండి.`,
      whatItMeans: `ఈ విలువ సురక్షిత స్థాయి దాటింది కాబట్టి డాక్టర్ సలహా తీసుకోవడం చాలా అవసరం.`,
      whatToDo: ['ఈ రోజే మీ డాక్టర్ లేదా ఆరోగ్య కార్యకర్తకు తెలియజేయండి.', 'నలతగా లేదా తలతిరుగుడుగా అనిపిస్తే వెంటనే 108కు కాల్ చేయండి.'],
      fromAi: false,
    };
  }

  // English (Class 6 plain language)
  if (param.status === 'green') {
    return {
      oneLiner: `Your ${name} is ${val}, which looks good and normal.`,
      whatItMeans: `This number is inside the healthy range (${param.range.plainNormalRange}). Your medicines and daily habits are keeping this steady.`,
      whatToDo: ['Keep taking your medicines on time every day.', 'Drink enough water and continue light daily walking.'],
      fromAi: false,
    };
  }
  if (param.status === 'amber') {
    return {
      oneLiner: `Your ${name} (${val}) is a little ${isLow ? 'low' : 'high'}. Keep an eye on this today.`,
      whatItMeans: `This reading is slightly outside the normal range (${param.range.plainNormalRange}). It is a warning sign to stay careful with food and medicines so it does not worsen.`,
      whatToDo: ['Take your scheduled medicines on time without skipping.', 'Avoid extra salt, sweets, or heavy fried food today, and re-check tomorrow.'],
      fromAi: false,
    };
  }
  return {
    oneLiner: `Your ${name} (${val}) is much ${isLow ? 'lower' : 'higher'} than safe levels. Talk to your doctor soon.`,
    whatItMeans: `This reading is outside the safe zone (${param.range.plainNormalRange}) and puts stress on your body. Your doctor may need to adjust your medicine or check you quickly.`,
    whatToDo: ['Contact your doctor or village health worker today to share this reading.', 'Rest quietly and call your doctor or 108 immediately if you feel dizzy, breathless, or unwell.'],
    fromAi: false,
  };
}
