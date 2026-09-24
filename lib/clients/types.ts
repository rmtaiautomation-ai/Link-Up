/**
 * Clients — Module 8.
 *
 * Types for the Client Records system.
 */

export type PipelineStage = 
  | "new_booking"
  | "meeting_scheduled"
  | "meeting_completed"
  | "follow_up"
  | "proposal"
  | "won"
  | "lost";

export type ClientOutcome =
  | "interested"
  | "proposal_needed"
  | "proposal_sent"
  | "follow_up_needed"
  | "another_meeting"
  | "won"
  | "lost"
  | "not_a_fit";

export type Client = {
  id: string;
  orgId: string;
  name: string;
  email: string;
  companyName: string | null;
  phone: string | null;
  pipelineStage: PipelineStage;
  outcome: ClientOutcome | null;
  responsibleTeamId: string | null;
  lastActivityAt: string;
  isArchived: boolean;
  createdAt: string;
  
  // Joined fields
  responsibleTeamName?: string | null;
};

export type FollowUpStatus = "not_started" | "in_progress" | "completed" | "cancelled";

export type ClientFollowUp = {
  id: string;
  clientId: string;
  title: string;
  assignedToId: string;
  dueDate: string;
  status: FollowUpStatus;
  notes: string | null;
  createdAt: string;
  completedAt: string | null;
  
  // Joined
  assignedToName?: string | null;
};

export type ClientNote = {
  id: string;
  clientId: string;
  authorId: string;
  text: string;
  createdAt: string;
  
  // Joined
  authorName?: string | null;
};

export type ClientActivity = {
  id: string;
  clientId: string;
  authorId: string | null;
  type: string;
  details: any | null;
  createdAt: string;
  
  // Joined
  authorName?: string | null;
};
