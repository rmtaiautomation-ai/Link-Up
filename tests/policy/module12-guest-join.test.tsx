// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const state = vi.hoisted(() => ({
  params: new URLSearchParams(),
  push: vi.fn(),
  replace: vi.fn(),
  lookup: vi.fn(),
}));
const router = { push: state.push, replace: state.replace };
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  useSearchParams: () => state.params,
}));
vi.mock("@/app/guest/actions", () => ({ lookupMeetingByEmail: state.lookup }));
import JoinMeetingPage from "@/app/guest/join/page";

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  state.params = new URLSearchParams();
  state.lookup.mockResolvedValue({ ok: true, bookingUid: "selected-booking" });
});
afterEach(cleanup);

test("a remembered guest email cannot look up or redirect into a meeting on page load", async () => {
  localStorage.setItem("rh_guest_email", "previous-client@example.com");
  render(<JoinMeetingPage />);
  await waitFor(() => expect(screen.getByRole("button", { name: "Join Meeting" })).toBeDefined());
  expect(state.lookup).not.toHaveBeenCalled();
  expect(state.replace).not.toHaveBeenCalled();
  expect(state.push).not.toHaveBeenCalled();
});

test("an email URL parameter prefills but does not submit or redirect", () => {
  state.params.set("email", "invited@example.com");
  render(<JoinMeetingPage />);
  expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("invited@example.com");
  expect(state.lookup).not.toHaveBeenCalled();
  expect(state.replace).not.toHaveBeenCalled();
});

test("a fresh browser requires an email and explicit submission", () => {
  render(<JoinMeetingPage />);
  expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("");
  expect((screen.getByRole("button", { name: "Join Meeting" }) as HTMLButtonElement).disabled).toBe(true);
  expect(state.lookup).not.toHaveBeenCalled();
});

test("explicit submission uses the edited email instead of a remembered or URL email", async () => {
  localStorage.setItem("rh_guest_email", "previous-client@example.com");
  state.params.set("email", "invited@example.com");
  render(<JoinMeetingPage />);
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "New.Client@Example.com" } });
  fireEvent.click(screen.getByRole("button", { name: "Join Meeting" }));
  await waitFor(() => expect(state.push).toHaveBeenCalledWith("/guest/meeting/selected-booking"));
  expect(state.lookup).toHaveBeenCalledExactlyOnceWith("new.client@example.com");
});

test.each(["uid", "bookingUid", "booking_uid"])("a booking-specific %s URL selects exactly that booking without email lookup", (key) => {
  localStorage.setItem("rh_guest_email", "previous-client@example.com");
  state.params.set(key, "exact-booking");
  render(<JoinMeetingPage />);
  expect(state.replace).toHaveBeenCalledWith("/guest/meeting/exact-booking");
  expect(state.lookup).not.toHaveBeenCalled();
});

test("a failed email lookup stays on the form and displays its error", async () => {
  state.lookup.mockResolvedValue({ ok: false, error: "No eligible booking found." });
  render(<JoinMeetingPage />);
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "client@example.com" } });
  fireEvent.click(screen.getByRole("button", { name: "Join Meeting" }));
  await screen.findByText("No eligible booking found.");
  expect(state.push).not.toHaveBeenCalled();
  expect(state.replace).not.toHaveBeenCalled();
});

test("a lookup exception leaves the form usable and does not navigate", async () => {
  state.lookup.mockRejectedValue(new Error("network unavailable"));
  render(<JoinMeetingPage />);
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "client@example.com" } });
  fireEvent.click(screen.getByRole("button", { name: "Join Meeting" }));
  await screen.findByText("An unexpected error occurred. Please try again.");
  expect((screen.getByRole("button", { name: "Join Meeting" }) as HTMLButtonElement).disabled).toBe(false);
  expect(state.push).not.toHaveBeenCalled();
});

test("pasting a direct guest link preserves that booking without an email lookup", () => {
  render(<JoinMeetingPage />);
  fireEvent.click(screen.getByRole("button", { name: "Have a booking code or direct link? Enter it here" }));
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "https://qa.example/guest/meeting/exact-booking?source=email" } });
  fireEvent.click(screen.getByRole("button", { name: "Go to Meeting" }));
  expect(state.push).toHaveBeenCalledWith("/guest/meeting/exact-booking");
  expect(state.lookup).not.toHaveBeenCalled();
});

test("multiple bookings are offered for explicit selection and cleared if the email changes", async () => {
  state.lookup.mockResolvedValue({ ok: true, choices: [
    { bookingUid: "appointment-one", title: "First appointment", startsAt: "2026-10-19T06:00:00Z", timezone: "UTC" },
    { bookingUid: "appointment-two", title: "Second appointment", startsAt: "2026-10-20T06:00:00Z", timezone: "UTC" },
  ] });
  render(<JoinMeetingPage />);
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "client@example.com" } });
  fireEvent.click(screen.getByRole("button", { name: "Join Meeting" }));
  const second = await screen.findByRole("button", { name: /Second appointment/ });
  expect(state.push).not.toHaveBeenCalled();
  fireEvent.click(second);
  expect(state.push).toHaveBeenCalledWith("/guest/meeting/appointment-two");
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "other@example.com" } });
  expect(screen.queryByText("Choose your appointment:")).toBeNull();
});
