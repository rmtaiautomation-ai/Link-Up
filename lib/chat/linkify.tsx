import React from "react";

/**
 * Parses message body text and converts valid web URLs (http://, https://, www.)
 * into secure, accessible clickable anchor links opening in a new tab.
 *
 * Trailing punctuation (periods, commas, parentheses) is preserved as plain text
 * unless matching parentheses belong to the URL (e.g. Wikipedia links).
 */
export function renderMessageBodyWithLinks(text: string): React.ReactNode {
  if (!text) return text;

  const regex = /(https?:\/\/[^\s<]+|www\.[^\s<]+)/gi;
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    let url = match[0];
    const matchIndex = match.index;

    // Push text preceding the URL
    if (matchIndex > lastIndex) {
      parts.push(text.slice(lastIndex, matchIndex));
    }

    // Trim trailing punctuation like . , : ; ! ? ) ] } " '
    let trailing = "";
    while (url.length > 0) {
      const lastChar = url[url.length - 1];
      if (lastChar && /[.,:;!?"')\]}]/.test(lastChar)) {
        // If it's a closing parenthesis, but the URL has an opening parenthesis, keep it
        if (
          lastChar === ")" &&
          (url.match(/\(/g) || []).length > (url.match(/\)/g) || []).length - 1
        ) {
          break;
        }
        trailing = lastChar + trailing;
        url = url.slice(0, -1);
      } else {
        break;
      }
    }

    if (url.length > 0) {
      const href = url.toLowerCase().startsWith("www.") ? `https://${url}` : url;
      parts.push(
        <a
          key={`link-${matchIndex}`}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="text-sky-300 hover:text-sky-200 underline underline-offset-4 decoration-2 break-all cursor-pointer font-bold transition-colors"
          title={href}
        >
          {url}
        </a>
      );
    }

    if (trailing.length > 0) {
      parts.push(trailing);
    }

    lastIndex = matchIndex + match[0].length;
  }

  // If no URLs were found, return original text directly
  if (parts.length === 0) {
    return text;
  }

  // Push remaining text after the last match
  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return parts;
}
