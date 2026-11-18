import type { OrgRole } from "@/lib/auth/roles";

export type MotivationalQuote = {
  id: string;
  orgId: string;
  authorId: string;
  authorName: string;
  authorEmail: string;
  authorAvatarUrl: string | null;
  authorRole: OrgRole | null;
  content: string;
  attribution: string | null;
  isPinned: boolean;
  likesCount: number;
  likedByViewer: boolean;
  createdAt: string;
};

export type DashboardQuotePreview = {
  id: string;
  content: string;
  attribution: string | null;
  authorName: string;
  createdAt: string;
};
