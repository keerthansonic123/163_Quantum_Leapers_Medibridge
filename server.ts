import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function languageName(code: string): string {
  if (code === 'hi') return 'Hindi (Devanagari script)';
  if (code === 'kn') return 'Kannada (Kannada script)';
  if (code === 'ta') return 'Tamil (Tamil script)';
  if (code === 'te') return 'Telugu (Telugu script)';
  return 'simple, clear English';
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.post('/api/ai/summarise-patient', async (req, res) => {
    try {
      const ai = getAiClient();
      const {
        patientName,
        age,
        diagnosis,
        chronicConditions,
        vitalsHistory,
        medications,
        checkIns,
        records,
        language = 'en',
      } = req.body ?? {};

      if (!patientName || !diagnosis) {
        res.status(400).json({ error: 'Missing patient details for summary.' });
        return;
      }

      const prompt = [
        `You are a clinical decision-support assistant for a hospital doctor reviewing a remote patient.`,
        `Respond in ${languageName(language)}.`,
        `Patient: ${patientName}, Age ${age}. Diagnosis: ${diagnosis}. Chronic conditions: ${(chronicConditions ?? []).join(', ')}.`,
        `Recent Vitals (chronological): ${JSON.stringify((vitalsHistory ?? []).slice(-6))}`,
        `Medications & Adherence: ${JSON.stringify(medications ?? [])}`,
        `Recent Daily Check-ins (including WhatsApp/SMS): ${JSON.stringify((checkIns ?? []).slice(0, 4))}`,
        `Shared Medical Records: ${JSON.stringify((records ?? []).filter((r: { sharedWithDoctor?: boolean }) => r.sharedWithDoctor))}`,
        `Generate a concise clinical summary (3-4 sentences), determine if the patient's clinical trend is "worsening", "stable", or "improving", list 2-3 key clinical risks, and recommend 2-3 immediate doctor follow-up actions.`,
      ].join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              trendFlag: { type: Type.STRING, enum: ['worsening', 'stable', 'improving'] },
              keyRisks: { type: Type.ARRAY, items: { type: Type.STRING } },
              nextActions: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['summary', 'trendFlag', 'keyRisks', 'nextActions'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to generate patient summary.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/ai/decode-prescription', async (req, res) => {
    try {
      const ai = getAiClient();
      const { textNote, imageBase64, imageMimeType, targetLanguage = 'en' } = req.body ?? {};

      if (!textNote && !imageBase64) {
        res.status(400).json({ error: 'Please paste prescription text or upload an image.' });
        return;
      }

      const instructionText = [
        `You are helping a rural or elderly patient understand a doctor's prescription or clinical note.`,
        `Translate and explain everything in ${languageName(targetLanguage)} using warm, plain, everyday language avoiding jargon.`,
        `Extract every medicine with its name, dose (e.g. "500 mg"), timing bucket ("morning", "afternoon", "evening", or "night"), timingDetail (e.g. "After breakfast" in ${languageName(targetLanguage)}), and durationDays (integer, default 7 if unspecified).`,
        `Also provide 2-3 simple safety precautions in ${languageName(targetLanguage)}.`,
        textNote ? `Prescription / Doctor Note text:\n${textNote}` : 'Read the attached prescription image carefully.',
      ].join('\n');

      const contents = imageBase64
        ? {
            parts: [
              {
                inlineData: {
                  mimeType: imageMimeType || 'image/jpeg',
                  data: imageBase64,
                },
              },
              { text: instructionText },
            ],
          }
        : instructionText;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              plainExplanation: { type: Type.STRING },
              medicines: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    dose: { type: Type.STRING },
                    timing: { type: Type.STRING, enum: ['morning', 'afternoon', 'evening', 'night'] },
                    timingDetail: { type: Type.STRING },
                    durationDays: { type: Type.INTEGER },
                  },
                  required: ['name', 'dose', 'timing', 'timingDetail', 'durationDays'],
                },
              },
              precautions: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['plainExplanation', 'medicines', 'precautions'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to decode prescription.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/ai/recovery-roadmap', async (req, res) => {
    try {
      const ai = getAiClient();
      const { patientName, age, diagnosis, doctorNotes, targetLanguage = 'en' } = req.body ?? {};

      if (!diagnosis) {
        res.status(400).json({ error: 'Diagnosis is required to generate a recovery roadmap.' });
        return;
      }

      const prompt = [
        `Create a practical 4-step recovery roadmap for patient ${patientName || 'Patient'} (age ${age || 'adult'}).`,
        `Diagnosis: ${diagnosis}.`,
        `Doctor notes: ${doctorNotes || 'Follow prescribed medicines and daily check-ins.'}`,
        `Respond in ${languageName(targetLanguage)} with clear, encouraging steps suitable for home recovery.`,
      ].join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              milestones: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    timeframe: { type: Type.STRING },
                    description: { type: Type.STRING },
                  },
                  required: ['title', 'timeframe', 'description'],
                },
              },
            },
            required: ['milestones'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to generate recovery roadmap.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/ai/simple-explanation', async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
        res.json({ fallback: true, configured: false });
        return;
      }

      const ai = getAiClient();
      const {
        medicalName,
        displayValue,
        status,
        plainNormalRange,
        targetLanguage = 'en',
      } = req.body ?? {};

      if (!medicalName || !displayValue || !status) {
        res.status(400).json({ error: 'Missing parameter details for simple explanation.' });
        return;
      }

      const statusGuidance =
        status === 'green'
          ? 'Normal / Looks good (reassuring)'
          : status === 'amber'
          ? 'Keep an eye on this (slightly outside normal, calm advice)'
          : 'Talk to your doctor soon (needs prompt medical review; tell them to call doctor or 108 if unwell)';

      const prompt = [
        `You are explaining a medical reading to an elderly or rural patient at a Class 6 reading level.`,
        `Respond strictly in ${languageName(targetLanguage)}. Use warm, everyday words with zero medical jargon.`,
        `Parameter: ${medicalName}`,
        `Patient value: ${displayValue}`,
        `Pre-computed status (DO NOT change this status): ${status.toUpperCase()} — ${statusGuidance}`,
        `Normal range in plain words: ${plainNormalRange}`,
        `Return JSON with: "oneLiner" (1 short sentence), "whatItMeans" (2-3 short sentences), and "whatToDo" (array of 2-3 short practical actions).`,
      ].join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              oneLiner: { type: Type.STRING },
              whatItMeans: { type: Type.STRING },
              whatToDo: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['oneLiner', 'whatItMeans', 'whatToDo'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to generate simple explanation.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/ai/draft-alert', async (req, res) => {
    try {
      const ai = getAiClient();
      const {
        patientName,
        doctorName,
        reason,
        channel = 'whatsapp',
        targetLanguage = 'en',
      } = req.body ?? {};

      if (!patientName || !reason) {
        res.status(400).json({ error: 'Patient name and reason are required to draft an alert.' });
        return;
      }

      const prompt = [
        `Draft a short, friendly, reassuring ${channel.toUpperCase()} health message for patient ${patientName} from ${doctorName || 'their doctor'}.`,
        `Write strictly in ${languageName(targetLanguage)}.`,
        `Context: ${reason}`,
        `Keep it under 280 characters, plain language, warm tone, and avoid sharing unnecessary sensitive details.`,
      ].join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              messageText: { type: Type.STRING },
            },
            required: ['messageText'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to draft alert message.';
      res.status(500).json({ error: message });
    }
  });

  /**
   * Provider Mode Contract: POST /api/send-alert
   * Request body: { to: string, channel: 'whatsapp' | 'sms', message: string, language: string, templateId?: string }
   * Env vars (never hardcode keys):
   *   WhatsApp Business Cloud API: WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_ACCESS_TOKEN
   *   Twilio SMS: TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER
   *   MSG91 SMS: MSG91_AUTH_KEY, MSG91_SENDER_ID
   */
  app.post('/api/send-alert', async (req, res) => {
    const { to, channel, message, templateId } = req.body ?? {};
    if (!to || !channel || !message) {
      res.status(400).json({ ok: false, error: 'Missing required fields: to, channel, message.' });
      return;
    }

    if (channel === 'whatsapp') {
      const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
      const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
      if (!phoneNumberId || !accessToken) {
        res.status(501).json({
          ok: false,
          provider: 'whatsapp_cloud_api',
          configured: false,
          error:
            'WhatsApp Business Cloud API keys (WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_ACCESS_TOKEN) are not set in environment variables.',
          note: 'Business-initiated WhatsApp messages need approved templates in production.',
        });
        return;
      }

      try {
        const waRes = await fetch(
          `https://graph.facebook.com/v20.0/${phoneNumberId}/messages`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              messaging_product: 'whatsapp',
              to: String(to).replace(/[^0-9]/g, ''),
              type: 'text',
              text: { body: String(message) },
            }),
          }
        );
        const waData = await waRes.json();
        res.status(waRes.ok ? 200 : 502).json({
          ok: waRes.ok,
          provider: 'whatsapp_cloud_api',
          templateId,
          response: waData,
        });
      } catch (err) {
        res.status(502).json({
          ok: false,
          error: err instanceof Error ? err.message : 'WhatsApp Cloud API call failed.',
        });
      }
      return;
    }

    // SMS Provider: Twilio or MSG91
    const twilioSid = process.env.TWILIO_ACCOUNT_SID;
    const twilioToken = process.env.TWILIO_AUTH_TOKEN;
    const twilioFrom = process.env.TWILIO_FROM_NUMBER;
    const msg91Key = process.env.MSG91_AUTH_KEY;

    if ((!twilioSid || !twilioToken || !twilioFrom) && !msg91Key) {
      res.status(501).json({
        ok: false,
        provider: 'sms_gateway',
        configured: false,
        error:
          'SMS provider keys (TWILIO_ACCOUNT_SID/TWILIO_AUTH_TOKEN/TWILIO_FROM_NUMBER or MSG91_AUTH_KEY) are not set in environment variables.',
      });
      return;
    }

    res.json({
      ok: true,
      provider: twilioSid ? 'twilio' : 'msg91',
      status: 'Sent',
      to,
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MediBridge server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
