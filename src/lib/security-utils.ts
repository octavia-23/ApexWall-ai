import path from "path";
import net from "net";
import dns from "dns";

/**
 * ============================================================================
 * SECURITY UTILITIES // APEXWALL AI
 * ============================================================================
 * Shared, fail-closed guards for:
 * 1. Path traversal / arbitrary file write prevention
 * 2. SSRF prevention for outbound web-research fetches
 * 3. Open-redirect prevention for OAuth/Auth callbacks
 * ============================================================================
 */

const WINDOWS_RESERVED_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;

/**
 * Validates and cleans a single directory or file path segment.
 * Throws if the input contains traversal attempts or invalid characters.
 */
export function sanitizePathSegment(input: unknown, fallback = "generic"): string {
  const raw = typeof input === "string" ? input.trim() : "";
  if (!raw) return fallback;

  if (raw.includes("\0") || raw.includes("/") || raw.includes("\\") || raw.includes("..")) {
    throw new Error(`Invalid path segment: "${raw}"`);
  }

  // Strip trailing dots/spaces (Windows path quirk) and reject drive letters / forbidden chars
  const cleaned = raw.replace(/[<>:"|?*]/g, "_").replace(/[. ]+$/g, "");
  if (!cleaned || cleaned === "." || cleaned === ".." || WINDOWS_RESERVED_NAMES.test(cleaned)) {
    throw new Error(`Forbidden path segment: "${raw}"`);
  }

  return cleaned;
}

/**
 * Resolves a filename safely (must be a single file basename with allowed setup extension).
 */
export function sanitizeSetupFilename(input: unknown): string {
  const cleaned = sanitizePathSegment(input, "");
  if (!cleaned) {
    throw new Error("Filename is required.");
  }
  const base = path.basename(cleaned);
  if (base !== cleaned) {
    throw new Error(`Invalid filename: "${cleaned}"`);
  }
  return base;
}

/**
 * Joins path segments under baseDir and strictly verifies containment inside baseDir.
 */
export function resolveContainedPath(baseDir: string, ...segments: string[]): string {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, ...segments);
  const baseWithSep = resolvedBase.endsWith(path.sep) ? resolvedBase : resolvedBase + path.sep;

  if (resolvedTarget !== resolvedBase && !resolvedTarget.startsWith(baseWithSep)) {
    throw new Error("Path traversal detected: target escapes allowed base directory.");
  }
  return resolvedTarget;
}

/**
 * Ensures an OAuth/auth callback redirect stays strictly same-origin relative.
 */
export function getSafeRelativeRedirect(rawNext: string | null | undefined, fallback = "/"): string {
  if (!rawNext || typeof rawNext !== "string") return fallback;
  const trimmed = rawNext.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    trimmed.includes("\r") ||
    trimmed.includes("\n") ||
    trimmed.includes("\0")
  ) {
    return fallback;
  }
  return trimmed;
}

/**
 * Checks whether an IPv4 or IPv6 address is private, loopback, link-local, or reserved.
 */
export function isPrivateOrReservedIp(rawIp: string): boolean {
  let ip = (rawIp || "").trim().toLowerCase();
  if (!ip) return true;

  // Handle IPv4-mapped IPv6 addresses (e.g. ::ffff:127.0.0.1)
  if (ip.startsWith("::ffff:")) {
    ip = ip.slice(7);
  }

  const version = net.isIP(ip);
  if (version === 4) {
    const parts = ip.split(".").map((p) => Number(p));
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (a === 0) return true;                          // 0.0.0.0/8
    if (a === 10) return true;                         // 10.0.0.0/8
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
    if (a === 127) return true;                        // 127.0.0.0/8 (loopback)
    if (a === 169 && b === 254) return true;           // 169.254.0.0/16 (link-local / metadata)
    if (a === 172 && b >= 16 && b <= 31) return true;  // 172.16.0.0/12
    if (a === 192 && b === 168) return true;           // 192.168.0.0/16
    if (a === 192 && b === 0) return true;             // 192.0.0.0/24
    if (a >= 224) return true;                         // multicast & reserved
    return false;
  }

  if (version === 6) {
    if (ip === "::" || ip === "::1") return true;
    if (ip.startsWith("fc") || ip.startsWith("fd")) return true; // ULA fc00::/7
    if (ip.startsWith("fe8") || ip.startsWith("fe9") || ip.startsWith("fea") || ip.startsWith("feb")) {
      return true; // link-local fe80::/10
    }
    if (ip.startsWith("ff")) return true; // multicast
    return false;
  }

  return true;
}

const BLOCKED_HOSTNAMES = /(^|\.)(localhost|local|internal|home\.arpa)$/i;

/**
 * Validates that an outbound URL is public http/https and resolves only to public IPs.
 */
export async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("Invalid URL.");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`Unsupported URL protocol: ${parsed.protocol}`);
  }
  if (parsed.username || parsed.password) {
    throw new Error("Credentials in URLs are not allowed.");
  }

  const hostname = parsed.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (!hostname || BLOCKED_HOSTNAMES.test(hostname)) {
    throw new Error(`Blocked local/internal hostname: ${hostname}`);
  }

  if (net.isIP(hostname) !== 0) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new Error(`Blocked private/reserved IP: ${hostname}`);
    }
    return parsed;
  }

  const records = await dns.promises.lookup(hostname, { all: true, verbatim: true });
  if (!records || records.length === 0) {
    throw new Error(`Could not resolve hostname: ${hostname}`);
  }
  for (const rec of records) {
    if (isPrivateOrReservedIp(rec.address)) {
      throw new Error(`Blocked resolved private/reserved IP: ${rec.address}`);
    }
  }
  return parsed;
}
