/**
 * Customer matching logic for QuickBooks invoice creation.
 *
 * Matching priority:
 * 1. Exact name match (case-insensitive)
 * 2. Email domain match (e.g., parsed email @brushcreekranch.com matches QB customer with same domain)
 * 3. Scored fuzzy name match (best overlap wins, with a minimum threshold)
 * 4. No match — new customer will be created in QB
 */

export interface QBCustomer {
  Id: string;
  DisplayName: string;
  PrimaryEmailAddr?: { Address: string };
}

export type MatchConfidence = "exact" | "domain" | "fuzzy" | "none";

export interface MatchResult {
  match: QBCustomer | null;
  confidence: MatchConfidence;
}

/**
 * Generic email domains shared by millions of people.
 * Matching on these is meaningless — "gmail.com" doesn't identify a company.
 */
const GENERIC_DOMAINS = new Set([
  "gmail.com",
  "yahoo.com",
  "yahoo.co.uk",
  "hotmail.com",
  "outlook.com",
  "live.com",
  "aol.com",
  "icloud.com",
  "me.com",
  "mac.com",
  "msn.com",
  "protonmail.com",
  "proton.me",
  "mail.com",
  "zoho.com",
  "ymail.com",
  "comcast.net",
  "att.net",
  "verizon.net",
  "sbcglobal.net",
  "cox.net",
  "charter.net",
]);

/**
 * Check if a domain is a generic/shared email provider.
 */
export function isGenericDomain(domain: string): boolean {
  return GENERIC_DOMAINS.has(domain.toLowerCase());
}

/**
 * Extract the domain part from an email address.
 * Returns null if the email is invalid or missing.
 */
export function extractDomain(email: string | null | undefined): string | null {
  if (!email) return null;
  const atIndex = email.lastIndexOf("@");
  if (atIndex < 1) return null;
  const domain = email.slice(atIndex + 1).toLowerCase().trim();
  return domain || null;
}

/**
 * Score how well two names match, from 0 (no overlap) to 1 (identical).
 *
 * Uses word overlap: counts how many words from the parsed name appear
 * in the QB name and vice versa. This avoids the substring trap where
 * "Creek" matches "Creek Side Inn" when you wanted "Brush Creek Ranch."
 */
export function scoreName(parsedName: string, qbName: string): number {
  const parsedWords = parsedName.toLowerCase().split(/\s+/).filter(Boolean);
  const qbWords = qbName.toLowerCase().split(/\s+/).filter(Boolean);

  if (parsedWords.length === 0 || qbWords.length === 0) return 0;

  // Count words from parsed name that appear in QB name
  const parsedInQb = parsedWords.filter((w) => qbWords.includes(w)).length;
  // Count words from QB name that appear in parsed name
  const qbInParsed = qbWords.filter((w) => parsedWords.includes(w)).length;

  // Average of both directions — rewards mutual overlap
  const parsedRatio = parsedInQb / parsedWords.length;
  const qbRatio = qbInParsed / qbWords.length;

  return (parsedRatio + qbRatio) / 2;
}

// Minimum score to count as a fuzzy match.
// 0.5 means at least half the words must overlap in both directions.
// This prevents false positives like "Creek" matching "Creek Side Inn."
const FUZZY_THRESHOLD = 0.5;

/**
 * Match a parsed customer name + email against a list of QB customers.
 *
 * Returns the best match and its confidence level, or { match: null, confidence: "none" }
 * if nothing matches well enough. It's better to create a new customer than to
 * match the wrong one.
 */
export function matchCustomer(
  parsedName: string,
  parsedEmail: string | null,
  qbCustomers: QBCustomer[]
): MatchResult {
  const nameLower = parsedName.toLowerCase().trim();

  // 1. Exact name match (case-insensitive)
  const exact = qbCustomers.find((c) => c.DisplayName.toLowerCase().trim() === nameLower);
  if (exact) return { match: exact, confidence: "exact" };

  // 2. Email domain match — reliable for company domains (skip generic providers like gmail.com)
  const parsedDomain = extractDomain(parsedEmail);
  if (parsedDomain && !isGenericDomain(parsedDomain)) {
    const domainMatch = qbCustomers.find((c) => {
      const qbDomain = extractDomain(c.PrimaryEmailAddr?.Address);
      return qbDomain === parsedDomain;
    });
    if (domainMatch) return { match: domainMatch, confidence: "domain" };
  }

  // 3. Scored fuzzy name match — pick the BEST match, not the first
  let bestScore = 0;
  let bestCustomer: QBCustomer | null = null;

  for (const c of qbCustomers) {
    const score = scoreName(parsedName, c.DisplayName);
    if (score > bestScore) {
      bestScore = score;
      bestCustomer = c;
    }
  }

  if (bestCustomer && bestScore >= FUZZY_THRESHOLD) {
    return { match: bestCustomer, confidence: "fuzzy" };
  }

  // 4. No match — caller will create a new QB customer
  return { match: null, confidence: "none" };
}
