import type { PipelineStage, ClientOutcome } from "./types";

export function formatPipelineStage(stage: PipelineStage): string {
  switch (stage) {
    case "new_booking": return "New Booking";
    case "meeting_scheduled": return "Meeting Scheduled";
    case "meeting_completed": return "Meeting Completed";
    case "follow_up": return "Follow-Up";
    case "proposal": return "Proposal";
    case "won": return "Won";
    case "lost": return "Lost";
    default: return String(stage);
  }
}

export function formatClientOutcome(outcome: ClientOutcome | null | undefined): string {
  if (!outcome) return "None";
  switch (outcome) {
    case "interested": return "Interested";
    case "proposal_needed": return "Proposal / Quote Needed";
    case "proposal_sent": return "Proposal Sent";
    case "follow_up_needed": return "Follow-Up Needed";
    case "another_meeting": return "Another Meeting";
    case "won": return "Won";
    case "lost": return "Lost";
    case "not_a_fit": return "Not a Fit";
    default: return String(outcome);
  }
}
