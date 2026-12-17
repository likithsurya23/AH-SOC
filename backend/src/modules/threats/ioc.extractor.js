const net = require("net");

const URL_REGEX = /https?:\/\/[^\s'"<>]+/gi;
const IPV4_REGEX = /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g;
const DOMAIN_REGEX = /\b(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,24}\b/g;
const HASH_REGEX = /\b(?:[a-fA-F0-9]{64}|[a-fA-F0-9]{40}|[a-fA-F0-9]{32})\b/g;

const IGNORED_FILE_TLDS = new Set([
  "txt",
  "log",
  "sh",
  "py",
  "js",
  "ts",
  "json",
  "conf",
  "cfg",
  "yaml",
  "yml",
  "xml",
  "sql",
  "tar",
  "gz",
  "zip",
  "db",
  "pid",
  "key",
  "pub",
  "md",
  "exe",
  "bin",
  "so",
  "tmp",
]);

const stripTrailingPunctuation = (val) => val.replace(/[.,;)\]]+$/, "");

const isValidCandidateIp = (raw) => {
  if (!raw || typeof raw !== "string") return false;
  const trimmed = raw.trim();
  const family = net.isIP(trimmed);
  if (family === 0) return false;
  if (trimmed === "0.0.0.0" || trimmed === "::") return false;
  return true;
};

const isValidCandidateDomain = (raw) => {
  if (!raw || typeof raw !== "string") return false;
  const lower = raw.toLowerCase().trim();
  if (lower.length > 253) return false;
  if (net.isIP(lower) !== 0) return false;
  const parts = lower.split(".");
  if (parts.length < 2) return false;
  const tld = parts[parts.length - 1];
  if (IGNORED_FILE_TLDS.has(tld)) return false;
  return true;
};

/**
 * Deterministically extract, validate, normalize, and deduplicate
 * candidate IOCs (ip, url, domain, hash) from an operational InteractionEvent.
 */
const extractCandidateIndicators = (event) => {
  const seen = new Map(); // key: `${type}:${value}` -> { type, value }

  const add = (type, value) => {
    if (!value) return;
    const key = `${type}:${value}`;
    if (!seen.has(key)) {
      seen.set(key, { type, value });
    }
  };

  if (isValidCandidateIp(event.sourceIp)) {
    add("ip", event.sourceIp.trim().toLowerCase());
  }

  const textChunks = [];
  if (event.ssh?.command) textChunks.push(event.ssh.command);
  if (event.http?.path) textChunks.push(event.http.path);
  if (event.http?.bodySnippet) textChunks.push(event.http.bodySnippet);
  if (event.database?.query) textChunks.push(event.database.query);

  const combinedText = textChunks.join(" \n ");
  if (!combinedText.trim()) {
    return Array.from(seen.values());
  }

  // 1. URLs (and hostnames inside URLs)
  const urlMatches = combinedText.match(URL_REGEX) || [];
  for (const rawUrl of urlMatches) {
    const cleaned = stripTrailingPunctuation(rawUrl);
    try {
      const parsed = new URL(cleaned);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        add("url", parsed.href);
        const hostname = parsed.hostname.toLowerCase();
        if (isValidCandidateIp(hostname)) {
          add("ip", hostname);
        } else if (isValidCandidateDomain(hostname)) {
          add("domain", hostname);
        }
      }
    } catch {
      // Ignore malformed URLs
    }
  }

  // 2. IPv4 addresses in command/request payloads
  const ipMatches = combinedText.match(IPV4_REGEX) || [];
  for (const ip of ipMatches) {
    if (isValidCandidateIp(ip)) {
      add("ip", ip.toLowerCase());
    }
  }

  // 3. Domains
  const domainMatches = combinedText.match(DOMAIN_REGEX) || [];
  for (const dom of domainMatches) {
    if (isValidCandidateDomain(dom)) {
      add("domain", dom.toLowerCase());
    }
  }

  // 4. File hashes (MD5, SHA1, SHA256)
  const hashMatches = combinedText.match(HASH_REGEX) || [];
  for (const h of hashMatches) {
    add("hash", h.toLowerCase());
  }

  return Array.from(seen.values());
};

module.exports = {
  extractCandidateIndicators,
  isValidCandidateIp,
  isValidCandidateDomain,
};
