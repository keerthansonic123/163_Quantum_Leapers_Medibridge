import { Language } from '../types';
import { AlertTemplateId } from '../types/addons';

export type TemplateVariables = Record<string, string>;

const TEMPLATES: Record<AlertTemplateId, Record<Language, string>> = {
  // Doctor Alerts (patient name, what happened, value/time, severity, short app link)
  doc_critical_moved: {
    en: '[CRITICAL] {patient_name} moved to Critical Care ({value}) at {time}. Open patient file: {link}',
    hi: '[गंभीर] {patient_name} को गंभीर देखभाल सूची में जोड़ा गया ({value}, {time})। फ़ाइल खोलें: {link}',
    kn: '[ಗಂಭೀರ] {patient_name} ಅವರನ್ನು ಗಂಭೀರ ಆರೈಕೆ ಪಟ್ಟಿಗೆ ಸೇರಿಸಲಾಗಿದೆ ({value}, {time}). ಫೈಲ್ ತೆರೆಯಿರಿ: {link}',
    ta: '[அவசரம்] {patient_name} அவசர சிகிச்சை பட்டியலில் சேர்க்கப்பட்டார் ({value}, {time}). பார்க்க: {link}',
    te: '[తీవ్రం] {patient_name} క్రిటికల్ కేర్ జాబితాలోకి మార్చబడ్డారు ({value}, {time}). చూడండి: {link}',
  },
  doc_threshold_crossed: {
    en: '[ALERT · {severity}] {patient_name} crossed threshold: {value} at {time}. Review: {link}',
    hi: '[अलर्ट · {severity}] {patient_name} की रीडिंग सीमा से अधिक है: {value} ({time})। देखें: {link}',
    kn: '[ಎಚ್ಚರಿಕೆ · {severity}] {patient_name} ರೀಡಿಂಗ್ ಮಿತಿ ಮೀರಿದೆ: {value} ({time}). ನೋಡಿ: {link}',
    ta: '[எச்சரிக்கை · {severity}] {patient_name} அளவு வரம்பை தாண்டியது: {value} ({time}). பார்க்க: {link}',
    te: '[హెచ్చరిక · {severity}] {patient_name} రీడింగ్ పరిమితి దాటింది: {value} ({time}). చూడండి: {link}',
  },
  doc_sos_pressed: {
    en: '[SOS URGENT] {patient_name} pressed Emergency SOS at {time}. Details: {value}. Open now: {link}',
    hi: '[SOS आपातकाल] {patient_name} ने {time} पर SOS बटन दबाया: {value}। तुरंत खोलें: {link}',
    kn: '[SOS ತುರ್ತು] {patient_name} ಅವರು {time} ಕ್ಕೆ SOS ಒತ್ತಿದ್ದಾರೆ: {value}. ತಕ್ಷಣ ತೆರೆಯಿರಿ: {link}',
    ta: '[SOS அவசரம்] {patient_name} {time} மணிக்கு SOS அழுத்தினார்: {value}. உடனே திறக்க: {link}',
    te: '[SOS అత్యవసరం] {patient_name} {time} వద్ద SOS నొక్కారు: {value}. వెంటనే తెరవండి: {link}',
  },
  doc_missed_doses: {
    en: '[HIGH] {patient_name} missed 2+ consecutive doses of {medicine} as of {time}. Open file: {link}',
    hi: '[उच्च] {patient_name} ने {time} तक लगातार 2+ बार {medicine} की खुराक छोड़ी है। फ़ाइल देखें: {link}',
    kn: '[ಹೆಚ್ಚು] {patient_name} ಅವರು {time} ವರೆಗೆ ಸತತ 2+ ಬಾರಿ {medicine} ಡೋಸ್ ತಪ್ಪಿಸಿದ್ದಾರೆ. ತೆರೆಯಿರಿ: {link}',
    ta: '[அதிகம்] {patient_name} {time} வரை தொடர்ந்து 2+ முறை {medicine} மருந்தை தவறவிட்டார். பார்க்க: {link}',
    te: '[ఎక్కువ] {patient_name} {time} వరకు వరుసగా 2+ సార్లు {medicine} మోతాదు తప్పారు. చూడండి: {link}',
  },
  doc_missed_appointment: {
    en: '[INFO] {patient_name} missed scheduled visit at {time}. Follow up or reschedule: {link}',
    hi: '[सूचना] {patient_name} ने {time} का अपॉइंटमेंट मिस किया। फ़ॉलो-अप करें: {link}',
    kn: '[ಮಾಹಿತಿ] {patient_name} ಅವರು {time} ರ ಭೇಟಿಯನ್ನು ತಪ್ಪಿಸಿದ್ದಾರೆ. ಮರು-ನಿಗದಿಪಡಿಸಿ: {link}',
    ta: '[தகவல்] {patient_name} {time} சந்திப்பை தவறவிட்டார். பின்தொடர: {link}',
    te: '[సమాచారం] {patient_name} {time} అపాయింట్‌మెంట్ మిస్ అయ్యారు. చూడండి: {link}',
  },

  // Patient Alerts (short, friendly, recipient language, minimal sensitive details)
  pat_missed_dose: {
    en: 'Hi {patient_name}, friendly reminder: you have not marked your {time} {medicine} tablet as taken yet.',
    hi: 'नमस्ते {patient_name}, याद दिलाना चाहते हैं: आपने अभी तक {time} की {medicine} दवा नहीं ली है।',
    kn: 'ನಮಸ್ಕಾರ {patient_name}, ನೆನಪಿಸುವಿಕೆ: ನೀವು ಇನ್ನೂ {time} ರ {medicine} ಮಾತ್ರೆಯನ್ನು ತೆಗೆದುಕೊಂಡಿಲ್ಲ.',
    ta: 'வணக்கம் {patient_name}, நினைவூட்டல்: நீங்கள் இன்னும் {time} {medicine} மாத்திரையை எடுத்துக்கொள்ளவில்லை.',
    te: 'నమస్కారం {patient_name}, గుర్తుచేస్తున్నాము: మీరు ఇంకా {time} {medicine} మాత్ర వేసుకోలేదు.',
  },
  pat_missed_checkin: {
    en: 'Hi {patient_name}, we missed your daily health check-in today. Please take 30 seconds to share how you feel.',
    hi: 'नमस्ते {patient_name}, आज आपकी दैनिक स्वास्थ्य जांच अभी बाकी है। कृपया 30 सेकंड निकालकर अपडेट भेजें।',
    kn: 'ನಮಸ್ಕಾರ {patient_name}, ಇಂದಿನ ನಿಮ್ಮ ದೈನಂದಿನ ಆರೋಗ್ಯ ತಪಾಸಣೆ ಬಾಕಿ ಇದೆ. ದಯವಿಟ್ಟು 30 ಸೆಕೆಂಡ್‌ನಲ್ಲಿ ಮಾಹಿತಿ ನೀಡಿ.',
    ta: 'வணக்கம் {patient_name}, இன்றைய தினசரி நல விவரம் இன்னும் வரவில்லை. 30 வினாடிகளில் உங்கள் நிலையைப் பகிரவும்.',
    te: 'నమస్కారం {patient_name}, ఈ రోజు మీ రోజువారీ ఆరోగ్య తనిఖీ ఇంకా కాలేదు. దయచేసి 30 సెకన్లలో వివరాలు పంపండి.',
  },
  pat_appt_reminder: {
    en: 'Hi {patient_name}, reminder for your visit with {doctor_name} at {time}. Please keep your latest readings ready.',
    hi: 'नमस्ते {patient_name}, {doctor_name} के साथ {time} पर आपकी विज़िट है। कृपया अपनी ताज़ा रीडिंग साथ रखें।',
    kn: 'ನಮಸ್ಕಾರ {patient_name}, {doctor_name} ಅವರೊಂದಿಗೆ {time} ಕ್ಕೆ ನಿಮ್ಮ ಭೇಟಿ ಇದೆ. ದಯವಿಟ್ಟು ಇತ್ತೀಚಿನ ರೀಡಿಂಗ್ ಸಿದ್ಧವಾಗಿಡಿ.',
    ta: 'வணக்கம் {patient_name}, {doctor_name} உடனான உங்கள் சந்திப்பு {time} மணிக்கு உள்ளது. சமீபத்திய அளவுகளை தயாராக வைக்கவும்.',
    te: 'నమస్కారం {patient_name}, {doctor_name} గారితో మీ అపాయింట్‌మెంట్ {time} గంటలకు ఉంది. తాజా రీడింగ్‌లు సిద్ధంగా ఉంచండి.',
  },
  pat_missed_appt: {
    en: 'Hi {patient_name}, you missed your {time} visit with {doctor_name}. Tap here to rebook a new slot easily: {link}',
    hi: 'नमस्ते {patient_name}, {doctor_name} के साथ {time} की विज़िट छूट गई। नया समय चुनने के लिए यहाँ दबाएँ: {link}',
    kn: 'ನಮಸ್ಕಾರ {patient_name}, {doctor_name} ಅವರೊಂದಿಗಿನ {time} ರ ಭೇಟಿ ತಪ್ಪಿದೆ. ಹೊಸ ಸಮಯ ಬುಕ್ ಮಾಡಲು ಇಲ್ಲಿ ಒತ್ತಿ: {link}',
    ta: 'வணக்கம் {patient_name}, {doctor_name} உடனான {time} சந்திப்பு தவறியது. புதிய நேரம் முன்பதிவு செய்ய: {link}',
    te: 'నమస్కారం {patient_name}, {doctor_name} గారితో {time} అపాయింట్‌మెంట్ మిస్ అయింది. కొత్త సమయం బుక్ చేయడానికి: {link}',
  },
  pat_doctor_update: {
    en: 'Hi {patient_name}, {doctor_name} has shared an update ({value}). Open MediBridge to view details: {link}',
    hi: 'नमस्ते {patient_name}, {doctor_name} ने एक नया अपडेट भेजा है ({value})। देखने के लिए MediBridge खोलें: {link}',
    kn: 'ನಮಸ್ಕಾರ {patient_name}, {doctor_name} ಹೊಸ ಮಾಹಿತಿಯನ್ನು ಕಳುಹಿಸಿದ್ದಾರೆ ({value}). ವಿವರ ನೋಡಲು ತೆರೆಯಿರಿ: {link}',
    ta: 'வணக்கம் {patient_name}, {doctor_name} புதிய தகவலைப் பகிர்ந்துள்ளார் ({value}). பார்க்க: {link}',
    te: 'నమస్కారం {patient_name}, {doctor_name} కొత్త అప్‌డేట్ పంపారు ({value}). చూడండి: {link}',
  },
  pat_reading_attention: {
    en: 'Hi {patient_name}, your latest health reading ({value}) needs attention. Take your medicines on time and rest well. Contact {doctor_name} if unwell.',
    hi: 'नमस्ते {patient_name}, आपकी ताज़ा रीडिंग ({value}) पर ध्यान देने की ज़रूरत है। दवा समय पर लें और आराम करें। तबीयत ठीक न लगे तो {doctor_name} से बात करें।',
    kn: 'ನಮಸ್ಕಾರ {patient_name}, ನಿಮ್ಮ ಇತ್ತೀಚಿನ ರೀಡಿಂಗ್ ({value}) ಕಡೆ ಗಮನ ಹರಿಸಬೇಕು. ಔಷಧ ಸಮಯಕ್ಕೆ ತೆಗೆದುಕೊಂಡು ವಿಶ್ರಾಂತಿ ಪಡೆಯಿರಿ. ಅಸ್ವಸ್ಥತೆಯಿದ್ದರೆ {doctor_name} ಅವರನ್ನು ಸಂಪರ್ಕಿಸಿ.',
    ta: 'வணக்கம் {patient_name}, உங்கள் சமீபத்திய அளவு ({value}) கவனிக்கப்பட வேண்டும். மருந்தை நேரத்திற்கு எடுத்து ஓய்வெடுக்கவும். சோர்வாக இருந்தால் {doctor_name}-ஐ தொடர்பு கொள்ளவும்.',
    te: 'నమస్కారం {patient_name}, మీ తాజా రీడింగ్ ({value})పై శ్రద్ధ అవసరం. మందులు సమయానికి వేసుకొని విశ్రాంతి తీసుకోండి. నలతగా ఉంటే {doctor_name}ను సంప్రదించండి.',
  },
  manual_doctor_note: {
    en: 'Hi {patient_name}, message from {doctor_name}: {value}',
    hi: 'नमस्ते {patient_name}, {doctor_name} का संदेश: {value}',
    kn: 'ನಮಸ್ಕಾರ {patient_name}, {doctor_name} ಅವರಿಂದ ಸಂದೇಶ: {value}',
    ta: 'வணக்கம் {patient_name}, {doctor_name} அனுப்பிய செய்தி: {value}',
    te: 'నమస్కారం {patient_name}, {doctor_name} గారి సందేశం: {value}',
  },
  manual_patient_note: {
    en: 'Message from {patient_name} to {doctor_name}: {value}',
    hi: '{patient_name} की ओर से {doctor_name} को संदेश: {value}',
    kn: '{patient_name} ಅವರಿಂದ {doctor_name} ಅವರಿಗೆ ಸಂದೇಶ: {value}',
    ta: '{patient_name} இடமிருந்து {doctor_name}-க்கு செய்தி: {value}',
    te: '{patient_name} నుండి {doctor_name} గారికి సందేశం: {value}',
  },
};

export function renderAlertTemplate(
  templateId: AlertTemplateId,
  language: Language,
  variables: TemplateVariables
): string {
  const dict = TEMPLATES[templateId] ?? TEMPLATES.manual_doctor_note;
  let text = dict[language] || dict.en;
  for (const [key, val] of Object.entries(variables)) {
    text = text.replaceAll(`{${key}}`, val);
  }
  return text;
}
