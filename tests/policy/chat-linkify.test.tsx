// @vitest-environment jsdom
import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { renderMessageBodyWithLinks } from "@/lib/chat/linkify";

describe("renderMessageBodyWithLinks", () => {
  test("returns plain text unchanged when no URLs are present", () => {
    const text = "Hello team, let's meet at 2pm.";
    const result = renderMessageBodyWithLinks(text);
    expect(result).toBe(text);
  });

  test("converts a Google Docs link into an accessible clickable link with target=_blank", () => {
    const docUrl =
      "https://docs.google.com/document/d/1SekeDQXMMqICLhCHzuZ2EOZOM2Xb8yBzMI8mxgrqnj0/edit?usp=sharing";
    const text = `Please review this document: ${docUrl}`;

    render(<div>{renderMessageBodyWithLinks(text)}</div>);

    const link = screen.getByRole("link", { name: docUrl });
    expect(link).toBeDefined();
    expect(link.getAttribute("href")).toBe(docUrl);
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect(link.className).toContain("break-all");
    expect(link.className).toContain("underline");
  });

  test("handles trailing punctuation cleanly without corrupting the URL", () => {
    const url = "https://example.com";
    const text = `Check out ${url}. It's awesome!`;

    render(<div>{renderMessageBodyWithLinks(text)}</div>);

    const link = screen.getByRole("link", { name: url });
    expect(link.getAttribute("href")).toBe(url);

    // Verify the period is outside the anchor tag
    const container = link.parentElement!;
    expect(container.textContent).toBe("Check out https://example.com. It's awesome!");
  });

  test("handles parentheses enclosing a URL", () => {
    const url = "https://example.com/spec";
    const text = `See the specification here (${url}).`;

    render(<div>{renderMessageBodyWithLinks(text)}</div>);

    const link = screen.getByRole("link", { name: url });
    expect(link.getAttribute("href")).toBe(url);
    expect(link.parentElement!.textContent).toBe("See the specification here (https://example.com/spec).");
  });

  test("preserves balanced parentheses in URLs", () => {
    const url = "https://en.wikipedia.org/wiki/Robots_(film)";
    const text = `Read about it at ${url}`;

    render(<div>{renderMessageBodyWithLinks(text)}</div>);

    const link = screen.getByRole("link", { name: url });
    expect(link.getAttribute("href")).toBe(url);
  });

  test("converts www links by prepending https://", () => {
    const text = "Visit www.google.com for more info.";

    render(<div>{renderMessageBodyWithLinks(text)}</div>);

    const link = screen.getByRole("link", { name: "www.google.com" });
    expect(link.getAttribute("href")).toBe("https://www.google.com");
    expect(link.getAttribute("target")).toBe("_blank");
  });

  test("converts multiple URLs within the same message", () => {
    const text = "Here are two links: https://alpha.com and https://beta.org/test?q=1";

    render(<div>{renderMessageBodyWithLinks(text)}</div>);

    const link1 = screen.getByRole("link", { name: "https://alpha.com" });
    const link2 = screen.getByRole("link", { name: "https://beta.org/test?q=1" });

    expect(link1.getAttribute("href")).toBe("https://alpha.com");
    expect(link2.getAttribute("href")).toBe("https://beta.org/test?q=1");
  });
});
