import { Language } from '../types';

export const SPEECH_LOCALES: Record<Language, string> = {
  en: 'en-IN',
  hi: 'hi-IN',
  kn: 'kn-IN',
  ta: 'ta-IN',
  te: 'te-IN',
};

export interface VoiceActionResult {
  ok: boolean;
  locale: string;
  friendlyMessage?: string;
}

export function getVoiceLocale(language: Language): string {
  return SPEECH_LOCALES[language] || 'en-IN';
}

export function speakText(text: string, language: Language): VoiceActionResult {
  const locale = getVoiceLocale(language);

  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return {
      ok: false,
      locale,
      friendlyMessage: `Read-aloud voice (${locale}) is not supported on this browser. You can still read the text on screen.`,
    };
  }

  try {
    const synth = window.speechSynthesis;
    const voices = synth.getVoices ? synth.getVoices() : [];
    const baseLang = locale.split('-')[0].toLowerCase();

    const exactVoice = voices.find((v) => v.lang.toLowerCase() === locale.toLowerCase());
    const langVoice = voices.find((v) => v.lang.toLowerCase().startsWith(baseLang));
    const chosenVoice = exactVoice || langVoice;

    if (voices.length > 0 && !chosenVoice && language !== 'en') {
      return {
        ok: false,
        locale,
        friendlyMessage: `Voice pack for ${locale} is not installed on this device. Please install the language voice in device settings or read the plain text above.`,
      };
    }

    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = locale;
    if (chosenVoice) {
      utterance.voice = chosenVoice;
    }
    utterance.rate = 0.92;
    synth.speak(utterance);

    return { ok: true, locale };
  } catch {
    return {
      ok: false,
      locale,
      friendlyMessage: `Unable to start read-aloud (${locale}) right now on this device.`,
    };
  }
}

export function stopSpeaking(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore
    }
  }
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function startVoiceInput(
  language: Language,
  onTranscript: (text: string) => void,
  onFriendlyError: (message: string) => void,
  onEnd?: () => void
): () => void {
  const locale = getVoiceLocale(language);

  if (typeof window === 'undefined') {
    onFriendlyError(`Voice typing (${locale}) is only available in a browser.`);
    return () => {};
  }

  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  };
  const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

  if (!SpeechRec) {
    onFriendlyError(
      `Voice typing (${locale}) is not available on this device/browser. Please type your note instead.`
    );
    return () => {};
  }

  try {
    const recognition = new SpeechRec();
    recognition.lang = locale;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      const spoken = event.results?.[0]?.[0]?.transcript;
      if (spoken) onTranscript(spoken);
    };
    recognition.onerror = () => {
      onFriendlyError(
        `Voice input for ${locale} could not be started on this device. Please type your message.`
      );
    };
    recognition.onend = () => {
      if (onEnd) onEnd();
    };
    recognition.start();
    return () => {
      try {
        recognition.stop();
      } catch {
        // Ignore
      }
    };
  } catch {
    onFriendlyError(`Voice input (${locale}) is unavailable on this device.`);
    return () => {};
  }
}
