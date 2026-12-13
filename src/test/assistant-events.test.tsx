import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, cleanup } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { ask } = vi.hoisted(() => ({ ask: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: () => ask }));
vi.mock("@/lib/assistant.functions", () => ({ askAssistant: vi.fn() }));
import { AssistantDialog } from "@/components/outlay/assistant-dialog";

const track = vi.fn();
beforeEach(() => {
  ask.mockReset(); track.mockReset();
  ask.mockResolvedValue({ answer: "Food is your largest category.", error: null });
  window.__lovableEvents = { track };
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => { cleanup(); delete window.__lovableEvents; });
function mount() {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}><AssistantDialog open onOpenChange={() => {}} /></QueryClientProvider>);
}

describe("assistant event privacy and behavior", () => {
  it("counts a typed question without collecting its content", async () => {
    mount();
    fireEvent.change(screen.getByRole("textbox", { name: "Your question" }), { target: { value: "My private expense question" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(ask).toHaveBeenCalledTimes(1));
    expect(track.mock.calls).toEqual([["project.spending_question_asked", { source: "typed" }]]);
  });
  it("counts a suggested prompt and its question once each", async () => {
    mount();
    fireEvent.click(screen.getByRole("button", { name: "Where did most of my money go this month?" }));
    await waitFor(() => expect(ask).toHaveBeenCalledTimes(1));
    expect(track.mock.calls).toEqual([
      ["project.spending_question_asked", { source: "suggestion" }],
      ["project.spending_suggestion_used", { suggestion: "top_spending" }],
    ]);
  });
  it("does not count an empty question", () => {
    mount();
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(track).not.toHaveBeenCalled();
    expect(ask).not.toHaveBeenCalled();
  });
});