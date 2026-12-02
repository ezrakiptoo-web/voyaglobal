export interface SafeJsonResult<T = Record<string, unknown>> {
  ok: boolean;
  status: number;
  data: T | null;
  error: string | null;
  isJsonParseError?: boolean;
}

/**
 * Safely fetches JSON from an API route by reading the raw text body first
 * and explicitly catching SyntaxError from truncated or HTML responses.
 */
export async function safeParseResponseJson<T = Record<string, unknown>>(
  response: Response
): Promise<SafeJsonResult<T>> {
  let rawText = '';
  try {
    rawText = await response.text();
  } catch (err) {
    return {
      ok: false,
      status: response.status,
      data: null,
      error:
        err instanceof Error
          ? `Network stream interrupted while reading response: ${err.message}`
          : 'Network stream interrupted while reading server response.',
    };
  }

  const trimmed = rawText.trim();
  if (!trimmed) {
    return {
      ok: false,
      status: response.status,
      data: null,
      error: response.ok
        ? 'The AI service returned an empty response body.'
        : `Server returned HTTP ${response.status} with an empty response.`,
      isJsonParseError: response.ok,
    };
  }

  try {
    const parsed = JSON.parse(trimmed) as T & { error?: string };
    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        data: parsed,
        error:
          typeof parsed?.error === 'string' && parsed.error
            ? parsed.error
            : `Request failed with HTTP ${response.status}.`,
      };
    }
    if (typeof parsed?.error === 'string' && parsed.error) {
      return {
        ok: false,
        status: response.status,
        data: parsed,
        error: parsed.error,
      };
    }
    return {
      ok: true,
      status: response.status,
      data: parsed,
      error: null,
    };
  } catch (parseErr) {
    const looksHtml = /^<!doctype html|^<html/i.test(trimmed);
    const reason = looksHtml
      ? `Received an HTML gateway page instead of JSON (HTTP ${response.status}). Check dev/API server availability.`
      : `Invalid JSON response from server: ${
          parseErr instanceof Error ? parseErr.message : 'Unexpected syntax'
        }`;
    return {
      ok: false,
      status: response.status,
      data: null,
      error: reason,
      isJsonParseError: true,
    };
  }
}

export interface ParsedSseEvent<T = Record<string, unknown>> {
  doneMarker: boolean;
  payload: T | null;
  parseError: string | null;
}

/**
 * Parses one Server-Sent Events (SSE) data line safely, explicitly surfacing
 * JSON parsing failures instead of silently swallowing corrupt payloads.
 */
export function parseSseDataPayload<T = Record<string, unknown>>(
  rawData: string
): ParsedSseEvent<T> {
  const clean = rawData.trim();
  if (!clean) {
    return { doneMarker: false, payload: null, parseError: null };
  }
  if (clean === '[DONE]') {
    return { doneMarker: true, payload: null, parseError: null };
  }
  try {
    const parsed = JSON.parse(clean) as T;
    return { doneMarker: false, payload: parsed, parseError: null };
  } catch (err) {
    return {
      doneMarker: false,
      payload: null,
      parseError:
        err instanceof Error
          ? `Malformed AI stream packet: ${err.message}`
          : 'Malformed JSON packet in AI stream.',
    };
  }
}
