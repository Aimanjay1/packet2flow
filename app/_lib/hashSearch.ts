import type { FileResult } from "./useAnalysis";
 
// Where the Python backend runs (the same setting useAnalysis.ts uses).
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
 
// A hash is only hex digits: 32 for MD5, 40 for SHA-1, 64 for SHA-256.
const HASH_PATTERN = /^([0-9a-f]{32}|[0-9a-f]{40}|[0-9a-f]{64})$/;
 
// What GET /hashes/{hash} sends back. It has the same flag and counts as one
// scanned file (FileResult), plus a few details about the file VirusTotal knows.
export type HashResult = Pick<
  FileResult,
  "flag" | "malicious" | "suspicious" | "ids_alerts" | "engines" | "threat_label" | "permalink"
> & {
  hash: string;
  sha256: string;
  name: string | null; // e.g. "capture.pcap", or null if VirusTotal has no name
  type: string | null; // e.g. "PCAP"
  size: number | null; // in bytes
};
 
// "  ABC123...  " -> "abc123...". Hashes are the same in upper or lower case.
export function cleanHash(text: string) {
  return text.trim().toLowerCase();
}
 
export function isHash(text: string) {
  return HASH_PATTERN.test(cleanHash(text));
}
 
// Ask the backend about one hash. Throws an Error with a sentence for the screen.
export async function searchHash(text: string, signal?: AbortSignal): Promise<HashResult> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}/hashes/${cleanHash(text)}`, { signal });
  } catch (err) {
    if (signal?.aborted) throw err; // cancelled on purpose, let the caller ignore it
    throw new Error(`Can't reach the backend at ${API_URL}. Is uvicorn running?`);
  }
  if (!res.ok) {
    // FastAPI puts its error text in a "detail" field.
    const body = await res.json().catch(() => null);
    throw new Error(typeof body?.detail === "string" ? body.detail : `Search failed (${res.status})`);
  }
  return (await res.json()) as HashResult;
}