import { ElevenLabsClient } from '@elevenlabs/elevenlabs-js';
import { Readable } from 'node:stream';

// Ensure .env is loaded into process.env even if started without --env-file
if (!process.env.ELEVENLABS_API_KEY && typeof process.loadEnvFile === 'function') {
  try {
    process.loadEnvFile('.env');
  } catch {
    // .env may not exist yet
  }
}

const FALLBACK_PREMADE_VOICE = 'JBFqnCBsd6RMkjVDRZzb'; // George (pre-made voice supported on all plans)

export function createElevenLabsClient(overrideApiKey = '') {
  if (overrideApiKey) {
    return new ElevenLabsClient({ apiKey: overrideApiKey });
  }
  return new ElevenLabsClient();
}

export async function synthesizeSpeechStream({ text, voiceId = 'NoLUBf40dkvyOmP4uxfh', overrideApiKey = '' }) {
  const client = createElevenLabsClient(overrideApiKey);
  const cleanText = String(text || '').trim().slice(0, 1500);

  try {
    const webStream = await client.textToSpeech.convert(voiceId, {
      text: cleanText,
      modelId: 'eleven_flash_v2_5',
      outputFormat: 'mp3_44100_128'
    });
    return { stream: Readable.fromWeb(webStream), voiceUsed: voiceId };
  } catch (err) {
    // Free plans cannot use Voice Library voices (HTTP 402); use ElevenLabs pre-made George consistently
    const status = err?.statusCode || err?.status;
    if ((status === 402 || status === 404) && voiceId !== FALLBACK_PREMADE_VOICE) {
      const webStream = await client.textToSpeech.convert(FALLBACK_PREMADE_VOICE, {
        text: cleanText,
        modelId: 'eleven_flash_v2_5',
        outputFormat: 'mp3_44100_128'
      });
      return { stream: Readable.fromWeb(webStream), voiceUsed: FALLBACK_PREMADE_VOICE, fellBack: true };
    }
    throw err;
  }
}
