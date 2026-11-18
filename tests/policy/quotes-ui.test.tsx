// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { MotivationalQuote } from "@/lib/quotes/types";

const mockActions = vi.hoisted(() => ({
  create: vi.fn(),
  delete: vi.fn(),
  togglePin: vi.fn(),
  toggleLike: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));

vi.mock("@/lib/quotes/actions", () => ({
  createQuoteAction: mockActions.create,
  deleteQuoteAction: mockActions.delete,
  togglePinQuoteAction: mockActions.togglePin,
  toggleLikeQuoteAction: mockActions.toggleLike,
}));

vi.mock("@/components/accessibility/ReadAloud", () => ({
  ReadAloudButton: ({ textToRead }: { textToRead: string }) => (
    <button type="button" aria-label="Read Aloud" data-text={textToRead} />
  ),
}));

import { QuoteComposer } from "@/components/quotes/QuoteComposer";
import { QuotesFeed } from "@/components/quotes/QuotesFeed";

const sampleQuote: MotivationalQuote = {
  id: "00000000-0000-4000-8000-000000000001",
  orgId: "org-1",
  authorId: "user-author",
  authorName: "Alice Admin",
  authorEmail: "alice@example.com",
  authorAvatarUrl: null,
  authorRole: "primary_admin",
  content: "Success is not final, failure is not fatal: it is the courage to continue that counts.",
  attribution: "Winston Churchill",
  isPinned: true,
  likesCount: 5,
  likedByViewer: false,
  createdAt: new Date().toISOString(),
};

beforeEach(() => {
  vi.clearAllMocks();
  mockActions.create.mockResolvedValue({ ok: true });
  mockActions.delete.mockResolvedValue({ ok: true });
  mockActions.togglePin.mockResolvedValue({ ok: true });
  mockActions.toggleLike.mockResolvedValue({ ok: true, liked: true });
});

afterEach(cleanup);

describe("QuoteComposer Component", () => {
  test("renders fields, labels, character counters, and submit button", () => {
    render(<QuoteComposer />);

    expect(screen.getByRole("heading", { name: "Post Motivation" })).toBeDefined();
    expect(screen.getByLabelText(/Motivational Quote or Message/i)).toBeDefined();
    expect(screen.getByLabelText(/Author \/ Source/i)).toBeDefined();
    expect(screen.getByRole("button", { name: "Post Motivation" })).toBeDefined();
  });

  test("disables submit button when content is empty", () => {
    render(<QuoteComposer />);

    const submitBtn = screen.getByRole("button", { name: "Post Motivation" }) as HTMLButtonElement;
    expect(submitBtn.disabled).toBe(true);

    fireEvent.change(screen.getByLabelText(/Motivational Quote or Message/i), {
      target: { value: "   " },
    });
    expect(submitBtn.disabled).toBe(true);
  });

  test("submits valid quote and clears inputs on success", async () => {
    render(<QuoteComposer />);

    fireEvent.change(screen.getByLabelText(/Motivational Quote or Message/i), {
      target: { value: "Dream big and dare to fail." },
    });
    fireEvent.change(screen.getByLabelText(/Author \/ Source/i), {
      target: { value: "Norman Vaughan" },
    });

    const submitBtn = screen.getByRole("button", { name: "Post Motivation" });
    expect((submitBtn as HTMLButtonElement).disabled).toBe(false);

    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(mockActions.create).toHaveBeenCalledWith({
        content: "Dream big and dare to fail.",
        attribution: "Norman Vaughan",
      });
    });

    expect(await screen.findByRole("status")).toBeDefined();
    expect((screen.getByLabelText(/Motivational Quote or Message/i) as HTMLTextAreaElement).value).toBe("");
    expect((screen.getByLabelText(/Author \/ Source/i) as HTMLInputElement).value).toBe("");
  });

  test("displays error alert if creation fails", async () => {
    mockActions.create.mockResolvedValue({
      ok: false,
      error: "You do not have permission to post.",
    });

    render(<QuoteComposer />);

    fireEvent.change(screen.getByLabelText(/Motivational Quote or Message/i), {
      target: { value: "Valid content" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Post Motivation" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("You do not have permission to post.");
  });
});

describe("QuotesFeed Component", () => {
  test("renders empty state when there are no quotes", () => {
    render(
      <QuotesFeed initialQuotes={[]} viewerId="viewer-1" viewerRole="team_member" />,
    );

    expect(screen.getByText("No motivational quotes yet")).toBeDefined();
    expect(
      screen.getByText("Be the first to share an inspiring quote or encouraging message with the team!"),
    ).toBeDefined();
  });

  test("renders quote card with content, attribution, author, role badge, and pinned badge", () => {
    render(
      <QuotesFeed
        initialQuotes={[sampleQuote]}
        viewerId="user-other"
        viewerRole="team_member"
      />,
    );

    expect(screen.getByText(`“${sampleQuote.content}”`)).toBeDefined();
    expect(screen.getByText(`— ${sampleQuote.attribution}`)).toBeDefined();
    expect(screen.getByText("Alice Admin")).toBeDefined();
    expect(screen.getByText("Primary Admin")).toBeDefined();
    expect(screen.getByText("Pinned Inspiration")).toBeDefined();

    const readAloud = screen.getByLabelText("Read Aloud");
    expect(readAloud.getAttribute("data-text")).toContain(sampleQuote.content);
    expect(readAloud.getAttribute("data-text")).toContain("Winston Churchill");
  });

  test("allows user to toggle Inspire / Like reaction", async () => {
    render(
      <QuotesFeed
        initialQuotes={[sampleQuote]}
        viewerId="user-other"
        viewerRole="team_member"
      />,
    );

    const likeButton = screen.getByTitle("Inspire");
    expect(likeButton.textContent).toContain("5");

    fireEvent.click(likeButton);

    await waitFor(() => {
      expect(mockActions.toggleLike).toHaveBeenCalledWith(sampleQuote.id);
      expect(likeButton.textContent).toContain("6");
    });
  });

  test("hides pin control from non-admin and shows for administrators", () => {
    const { unmount } = render(
      <QuotesFeed
        initialQuotes={[sampleQuote]}
        viewerId="user-member"
        viewerRole="team_member"
      />,
    );

    expect(screen.queryByTitle("Unpin")).toBeNull();
    expect(screen.queryByTitle("Pin to top")).toBeNull();

    unmount();

    render(
      <QuotesFeed
        initialQuotes={[sampleQuote]}
        viewerId="user-admin"
        viewerRole="administrator"
      />,
    );

    expect(screen.getByTitle("Unpin")).toBeDefined();
  });

  test("allows author or admin to delete quote with confirmation", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);

    render(
      <QuotesFeed
        initialQuotes={[sampleQuote]}
        viewerId="user-author"
        viewerRole="team_member"
      />,
    );

    const deleteBtn = screen.getByTitle("Delete quote");
    fireEvent.click(deleteBtn);

    await waitFor(() => {
      expect(mockActions.delete).toHaveBeenCalledWith(sampleQuote.id);
    });
  });
});
