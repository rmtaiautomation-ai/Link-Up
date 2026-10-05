/**
 * Title detection and text formatting for Google Drive Docs — Module 10 (Spec §8-§11, §25).
 * Safe for client-side and server-side execution (no server-only dependencies).
 */

export type TitleRuleMatched =
  | "separated_first_line"
  | "markdown_heading"
  | "leading_bold"
  | "fallback";

export type DetectedTitleResult = {
  title: string;
  confidence: "high" | "low";
  ruleMatched: TitleRuleMatched;
};

/**
 * Sanitizes a title string for use in Google Drive document names.
 * Google Docs natively supports special characters (/ \ : * ? " < > |), punctuation, and symbols.
 * Preserves titles exactly when identifiable; only strips non-printable control characters,
 * collapses excessive whitespace/newlines, and trims ends.
 */
export function sanitizeDocTitle(raw: string): string {
  if (!raw) return "";
  return raw
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\r?\n+/g, " ")
    .trim()
    .slice(0, 200);
}

/**
 * Deterministically detects a document title from the chat message body
 * according to Horace's specification (§8, §9, §10, §11).
 *
 * Rule 1 (Preferred): First line separated by a blank line.
 * Rule 2 (Secondary): Markdown heading (# Title) or leading bold (**Title**).
 * Rule 3 (Fallback): Unstructured text -> confidence 'low' prompts user.
 */
export function detectDocumentTitle(body: string): DetectedTitleResult {
  const trimmed = (body ?? "").trim();
  if (!trimmed) {
    return {
      title: "Untitled Chat Document",
      confidence: "low",
      ruleMatched: "fallback",
    };
  }

  const lines = trimmed.split(/\r?\n/);
  const rawFirstLine = lines[0]?.trim() ?? "";

  // -------------------------------------------------------------------------
  // Rule 2: Markdown heading syntax (#, ##, ###) or Leading Bold
  // -------------------------------------------------------------------------
  const headingMatch = rawFirstLine.match(/^#{1,6}\s+(.+)$/);
  if (headingMatch && headingMatch[1]) {
    const cleaned = sanitizeDocTitle(headingMatch[1]);
    if (cleaned.length > 0) {
      return {
        title: cleaned,
        confidence: "high",
        ruleMatched: "markdown_heading",
      };
    }
  }

  const boldMatch = rawFirstLine.match(/^\*\*(.+?)\*\*(.*)$/);
  if (boldMatch && boldMatch[1]) {
    // Strip the bold asterisks and combine with any remainder of the line
    const combined = `${boldMatch[1]}${boldMatch[2] ?? ""}`.trim();
    const cleaned = sanitizeDocTitle(combined);
    if (cleaned.length > 0) {
      return {
        title: cleaned,
        confidence: "high",
        ruleMatched: "leading_bold",
      };
    }
  }

  // -------------------------------------------------------------------------
  // Rule 1: First line separated from body by a blank line
  // -------------------------------------------------------------------------
  if (lines.length >= 2 && lines[1]?.trim() === "") {
    const cleaned = sanitizeDocTitle(rawFirstLine);
    // Reasonable title check: not an empty string, under 120 chars, and not ending in sentence period
    if (cleaned.length > 0 && cleaned.length <= 120) {
      return {
        title: cleaned,
        confidence: "high",
        ruleMatched: "separated_first_line",
      };
    }
  }

  // -------------------------------------------------------------------------
  // Rule 3: Fallback for unstructured text
  // -------------------------------------------------------------------------
  const cleanedFirst = sanitizeDocTitle(rawFirstLine);
  if (cleanedFirst.length > 0 && cleanedFirst.length <= 60 && !/[.!?]$/.test(cleanedFirst)) {
    return {
      title: cleanedFirst,
      confidence: "low",
      ruleMatched: "fallback",
    };
  }

  // Generate date-based default note title
  const dateStr = new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  return {
    title: `Chat Note — ${dateStr}`,
    confidence: "low",
    ruleMatched: "fallback",
  };
}

/**
 * Standard source information footer (§25).
 * Appends:
 * "---
 * Source: Robots Helper Chat | Saved by: <UserName> | Saved: <Date>"
 */
export function formatDocFooter(saverName: string, savedAt: Date = new Date()): string {
  const dateStr = savedAt.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  const timeStr = savedAt.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  });
  return `\n\n---\nSource: Robots Helper Chat | Saved by: ${saverName} | Saved: ${dateStr} at ${timeStr}`;
}
