import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { request } from "node:https";
import type { IncomingHttpHeaders } from "node:http";
import { AppError } from "../../utils/appError";

export interface PostLinkPreview {
  url: string;
  title: string;
  description: string | null;
  siteName: string;
}

const MAX_BYTES = 512 * 1024;
const TIMEOUT_MS = 4500;
const REDIRECTS = new Set([301, 302, 303, 307, 308]);

function publicIpv4(address: string): boolean {
  const parts = address.split(".").map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  const [a, b, c] = parts;
  return !(a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) || (a === 192 && (b === 0 || b === 168)) ||
    (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
    (a === 203 && b === 0 && c === 113));
}

function safeUrl(value: string): URL {
  let url: URL;
  try { url = new URL(value); } catch { throw new AppError(400, "INVALID_LINK_PREVIEW_URL", "Enter a valid web link."); }
  if (url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443")) {
    throw new AppError(400, "LINK_PREVIEW_URL_NOT_ALLOWED", "Only public HTTPS links can be previewed.");
  }
  return url;
}

async function publicAddress(hostname: string): Promise<string> {
  if (isIP(hostname)) {
    if (isIP(hostname) !== 4 || !publicIpv4(hostname)) throw new AppError(400, "LINK_PREVIEW_URL_NOT_ALLOWED", "This address cannot be previewed.");
    return hostname;
  }
  if (hostname === "localhost" || hostname.endsWith(".localhost") || hostname.endsWith(".local")) {
    throw new AppError(400, "LINK_PREVIEW_URL_NOT_ALLOWED", "This address cannot be previewed.");
  }
  try {
    const addresses = await lookup(hostname, { all: true, family: 4, verbatim: true });
    if (!addresses.length || addresses.some(({ address }) => !publicIpv4(address))) throw new Error("Non-public address");
    return addresses[0].address;
  } catch {
    throw new AppError(422, "LINK_PREVIEW_UNAVAILABLE", "A preview is not available for this link.");
  }
}

function requestPage(url: URL, address: string): Promise<{ status: number; headers: IncomingHttpHeaders; body: string }> {
  return new Promise((resolve, reject) => {
    const req = request(url, {
      method: "GET",
      headers: { "User-Agent": "SkillBridgeLinkPreview/1.0", Accept: "text/html,application/xhtml+xml" },
      lookup: (_hostname, _options, callback) => callback(null, address, 4),
      servername: url.hostname,
    }, (response) => {
      const status = response.statusCode ?? 0;
      if (REDIRECTS.has(status)) {
        response.resume();
        resolve({ status, headers: response.headers, body: "" });
        return;
      }
      if (status < 200 || status >= 300 || !/^(text\/html|application\/xhtml\+xml)(?:\s*;|$)/i.test(response.headers["content-type"] ?? "")) {
        response.resume();
        reject(new AppError(422, "LINK_PREVIEW_UNAVAILABLE", "A preview is not available for this link."));
        return;
      }
      let body = "";
      let bytes = 0;
      response.on("data", (chunk: Buffer) => {
        bytes += chunk.length;
        if (bytes > MAX_BYTES) { response.destroy(new Error("Response too large")); return; }
        body += chunk.toString("utf8");
      });
      response.on("end", () => resolve({ status, headers: response.headers, body }));
      response.on("error", reject);
    });
    req.setTimeout(TIMEOUT_MS, () => req.destroy(new Error("Request timed out")));
    req.on("error", reject);
    req.end();
  });
}

function decode(value: string): string {
  const named: Record<string, string> = { "&amp;": "&", "&quot;": "\"", "&apos;": "'", "&#39;": "'", "&lt;": "<", "&gt;": ">" };
  return value.replace(/&(?:amp|quot|apos|lt|gt|#39|#x([0-9a-f]{1,6})|#([0-9]{1,7}));/gi, (entity, hex: string | undefined, decimal: string | undefined) => {
    if (named[entity.toLowerCase()]) return named[entity.toLowerCase()];
    const code = hex ? Number.parseInt(hex, 16) : Number.parseInt(decimal ?? "0", 10);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
  }).replace(/\s+/g, " ").trim();
}

function metadata(html: string, wanted: string): string | null {
  for (const match of html.matchAll(/<meta\b[^>]*>/gi)) {
    const attrs = new Map<string, string>();
    for (const attr of match[0].matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) {
      attrs.set(attr[1].toLowerCase(), attr[2] ?? attr[3] ?? attr[4] ?? "");
    }
    if ((attrs.get("property") ?? attrs.get("name"))?.toLowerCase() === wanted) {
      const content = attrs.get("content");
      if (content) return decode(content).slice(0, 300);
    }
  }
  return null;
}

export async function getPostLinkPreview(rawUrl: string): Promise<PostLinkPreview> {
  let url = safeUrl(rawUrl);
  for (let redirects = 0; redirects <= 3; redirects += 1) {
    const address = await publicAddress(url.hostname);
    let result: Awaited<ReturnType<typeof requestPage>>;
    try { result = await requestPage(url, address); }
    catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError(422, "LINK_PREVIEW_UNAVAILABLE", "A preview is not available for this link.");
    }
    if (REDIRECTS.has(result.status)) {
      if (!result.headers.location || redirects === 3) throw new AppError(422, "LINK_PREVIEW_UNAVAILABLE", "A preview is not available for this link.");
      url = safeUrl(new URL(result.headers.location, url).toString());
      continue;
    }
    const titleTag = result.body.match(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i)?.[1];
    const title = metadata(result.body, "og:title") ?? (titleTag ? decode(titleTag) : null) ?? url.hostname;
    return {
      url: url.toString(),
      title: title.slice(0, 160),
      description: metadata(result.body, "og:description") ?? metadata(result.body, "description"),
      siteName: metadata(result.body, "og:site_name") ?? url.hostname,
    };
  }
  throw new AppError(422, "LINK_PREVIEW_UNAVAILABLE", "A preview is not available for this link.");
}
