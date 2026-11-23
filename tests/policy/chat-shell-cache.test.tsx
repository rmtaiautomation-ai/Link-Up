// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const mocks = vi.hoisted(() => ({
  openDirectConversation: vi.fn(),
  openTeamConversation: vi.fn(),
  fetchConversation: vi.fn(),
  getBusyUsers: vi.fn(),
}));

vi.mock("@/lib/chat/actions", () => ({
  openDirectConversation: mocks.openDirectConversation,
  openTeamConversation: mocks.openTeamConversation,
  fetchConversation: mocks.fetchConversation,
}));

vi.mock("@/lib/meetings/actions", () => ({
  getBusyUsers: mocks.getBusyUsers,
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    channel: () => ({
      on: function () {
        return this;
      },
      subscribe: function () {
        return this;
      },
    }),
    removeChannel: vi.fn(),
  }),
}));

vi.mock("@/app/(app)/chats/ConversationView", () => ({
  ConversationView: ({ title, isActive }: { title: string; isActive?: boolean }) => (
    <div data-testid={`conv-view-${title}`} data-active={String(Boolean(isActive))}>
      Conversation with {title}
    </div>
  ),
}));

import { ChatShell } from "@/app/(app)/chats/ChatShell";

beforeEach(() => {
  vi.stubGlobal("React", React);
  mocks.openDirectConversation.mockReset();
  mocks.openTeamConversation.mockReset();
  mocks.fetchConversation.mockReset();
  mocks.getBusyUsers.mockReset().mockResolvedValue({ ok: true, data: [] });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("ChatShell session caching and instant switching", () => {
  const people = [
    {
      userId: "user-erniella",
      name: "Erniella Manalansan",
      email: "erniella@example.com",
      avatarUrl: null,
      lastMessagePreview: "Hello!",
      lastMessageAt: "2026-11-23T10:00:00Z",
      conversationId: "conv-erniella",
    },
    {
      userId: "user-horace",
      name: "Horace White",
      email: "horace@example.com",
      avatarUrl: null,
      lastMessagePreview: "📞 Call ended · 3m 49s",
      lastMessageAt: "2026-11-23T09:00:00Z",
      conversationId: "conv-horace",
    },
  ];

  test("switches to preloaded top conversation in 0ms without server round-trips or spinner, and switching back never reloads", async () => {
    mocks.fetchConversation.mockImplementation(async (convId: string) => {
      if (convId === "conv-horace") {
        return {
          ok: true,
          info: { id: "conv-horace", title: "Horace White", kind: "direct", targetId: "user-horace" },
          messages: [],
        };
      }
      return { ok: false, error: "Unexpected call" };
    });

    render(
      <ChatShell
        people={people}
        teams={[]}
        viewerId="viewer-1"
        viewerName="Rommel"
        canDeleteAny={false}
        canReadAloud={false}
        initialConversation={null}
        initialPreloadedConversations={[
          {
            id: "conv-erniella",
            title: "Erniella Manalansan",
            kind: "direct",
            targetId: "user-erniella",
            messages: [],
          },
        ]}
      />,
    );

    // Unvisited preloaded conversation does not mount a hidden ConversationView before being clicked
    expect(screen.queryByTestId("conv-view-Erniella Manalansan")).toBeNull();

    // 1. Click Erniella (top person, preloaded from server) -> renders synchronously in 0ms
    fireEvent.click(screen.getByRole("button", { name: /Erniella Manalansan/i }));
    expect(screen.getByTestId("conv-view-Erniella Manalansan")).toBeTruthy();
    expect(screen.queryByText(/Opening conversation/i)).toBeNull();
    expect(mocks.openDirectConversation).not.toHaveBeenCalled();

    // 2. Click Horace White -> skips openDirectConversation because conversationId is known from sidebar
    fireEvent.click(screen.getByRole("button", { name: /Horace White/i }));
    await waitFor(() => expect(screen.getByTestId("conv-view-Horace White")).toBeTruthy());
    expect(mocks.openDirectConversation).not.toHaveBeenCalled();

    const fetchCountAfterHorace = mocks.fetchConversation.mock.calls.length;

    // 3. Click back to Erniella -> switches in 0ms with zero additional fetchConversation or openDirectConversation calls
    fireEvent.click(screen.getByRole("button", { name: /Erniella Manalansan/i }));
    expect(screen.getByTestId("conv-view-Erniella Manalansan").getAttribute("data-active")).toBe("true");
    expect(screen.getByTestId("conv-view-Horace White").getAttribute("data-active")).toBe("false");
    expect(mocks.fetchConversation).toHaveBeenCalledTimes(fetchCountAfterHorace);
    expect(mocks.openDirectConversation).not.toHaveBeenCalled();
  });
});
