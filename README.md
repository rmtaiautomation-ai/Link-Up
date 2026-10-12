# Robots Helper

<div align="center">

![Next.js 16](https://img.shields.io/badge/Next.js-16.3.2-black?style=for-the-badge&logo=next.js)
![React 19](https://img.shields.io/badge/React-19.2.8-blue?style=for-the-badge&logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-6.0.3-3178C6?style=for-the-badge&logo=typescript)
![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL%20%7C%20RLS-3ECF8E?style=for-the-badge&logo=supabase)
![Tailwind CSS 4](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=for-the-badge&logo=tailwindcss)
![Vitest](https://img.shields.io/badge/Vitest-330%2B%20Tests-FCC72B?style=for-the-badge&logo=vitest)
![Playwright](https://img.shields.io/badge/Playwright-E2E%20Tested-45ba4b?style=for-the-badge&logo=playwright)
![WCAG](https://img.shields.io/badge/Accessibility-WCAG%202.1%20AA-success?style=for-the-badge)

<p align="center">
  <strong>An enterprise-grade, all-in-one workspace uniting realtime team collaboration, automated scheduling, secure video conferencing, and client CRM management into a single cohesive platform.</strong>
</p>

</div>

---

## Table of Contents

1. [Executive Summary (Non-Technical Overview)](#1-executive-summary-non-technical-overview)
   - [The Problem It Solves](#the-problem-it-solves)
   - [The Robots Helper Solution](#the-robots-helper-solution)
   - [The Complete Customer Journey](#the-complete-customer-journey)
   - [User Personas & Role Matrix](#user-personas--role-matrix)
2. [System Architecture & Engineering Design](#2-system-architecture--engineering-design)
   - [High-Level Architecture Diagram](#high-level-architecture-diagram)
   - [Modern Technology Stack](#modern-technology-stack)
   - [Database & Multi-Tenant Security Model](#database--multi-tenant-security-model)
   - [Defensive Programming & Zero-Trust Secret Hygiene](#defensive-programming--zero-trust-secret-hygiene)
3. [Deep-Dive Feature Modules (Modules 1–12)](#3-deep-dive-feature-modules-modules-112)
   - [Module 1: Foundation, Multi-Tenancy & Authentication](#module-1-foundation-multi-tenancy--authentication)
   - [Module 2: Unified Executive Dashboard & Smart Overview](#module-2-unified-executive-dashboard--smart-overview)
   - [Module 3: People & Teams Directory, RBAC & Lifecycle](#module-3-people--teams-directory-rbac--lifecycle)
   - [Module 4: Realtime Messaging, Voice Memos & Speech-to-Text](#module-4-realtime-messaging-voice-memos--speech-to-text)
   - [Module 5: Realtime Notifications Engine & 3-Pane UI Overhaul](#module-5-realtime-notifications-engine--3-pane-ui-overhaul)
   - [Module 6: Audio Calling & Jitsi / 8x8 JaaS Video Meetings](#module-6-audio-calling--jitsi--8x8-jaas-video-meetings)
   - [Module 7: Cal.com Integration & Frictionless Guest Workflow](#module-7-calcom-integration--frictionless-guest-workflow)
   - [Module 8: Client CRM, Kanban Pipeline & Follow-Ups](#module-8-client-crm-kanban-pipeline--follow-ups)
   - [Module 9: Account Settings, 2FA/TOTP Enrolment & Invitations](#module-9-account-settings-2fatotp-enrolment--invitations)
   - [Module 10: Chat-to-Google-Docs Automation Engine](#module-10-chat-to-google-docs-automation-engine)
   - [Module 11: Global Admin-Only Read Aloud (Accessibility)](#module-11-global-admin-only-read-aloud-accessibility)
   - [Module 12: Integrated QA, Defect Triage & Production Audit](#module-12-integrated-qa-defect-triage--production-audit)
4. [External APIs & Services Integration Matrix](#4-external-apis--services-integration-matrix)
5. [Accessibility & Inclusive Design (WCAG 2.1 AA)](#5-accessibility--inclusive-design-wcag-21-aa)
6. [Getting Started & Local Development](#6-getting-started--local-development)
   - [Prerequisites](#prerequisites)
   - [Installation & Setup](#installation--setup)
   - [Environment Variables Specification](#environment-variables-specification)
   - [Database Setup & Migrations](#database-setup--migrations)
   - [Available Scripts](#available-scripts)
7. [Testing Suite & Quality Verification](#7-testing-suite--quality-verification)
8. [Recruiter & Engineering Evaluator Fast Track](#8-recruiter--engineering-evaluator-fast-track)
9. [Project Directory Structure](#9-project-directory-structure)

---

## 1. Executive Summary (Non-Technical Overview)

### The Problem It Solves

Modern client-facing service organizations operate across a fractured patchwork of software tools:
- **Slack / Teams** for internal team communication
- **Calendly / Cal.com** for booking consultations
- **Zoom / Google Meet** for video calls
- **HubSpot / Salesforce** for tracking client pipelines and follow-up tasks
- **Google Drive** for organizing documents and meeting notes

This fragmentation leads to missed client appointments, context switching, duplicate data entry, unassigned follow-ups, and security risks when sensitive client details are manually copied across platforms.

### The Robots Helper Solution

**Robots Helper** eliminates SaaS fragmentation by bringing these disconnected operations into one unified, enterprise-grade workspace. When a client books a meeting, the entire lifecycle—from the first calendar event to client CRM records, team alerts, video meetings, action-item tracking, and Google Drive archiving—runs seamlessly within one application.

### The Complete Customer Journey

```mermaid
sequenceDiagram
    autonumber
    actor Client as External Client
    participant Cal as Cal.com Webhook
    participant App as Robots Helper Engine
    participant Team as Internal Team
    participant Jitsi as 8x8 JaaS / Jitsi
    participant Drive as Google Workspace

    Client->>Cal: Books a consultation slot
    Cal->>App: Sends signed booking webhook (HMAC SHA-256)
    App->>App: Creates/updates client record in CRM & schedules meeting
    App-->>Team: Dispatches realtime audio notification & in-app badge
    Client->>App: Opens meeting link (No login required)
    App->>App: Client enters waiting room
    Team->>App: Host admits client with 1-click
    App->>Jitsi: Generates cryptographic RS256 JWT
    Client->>Jitsi: Joins secure video call with team
    Team->>App: Updates CRM pipeline & assigns follow-up task
    Team->>Drive: Exports meeting notes as private native Google Doc
```

1. **Frictionless Booking:** A client selects an appointment slot via Cal.com.
2. **Automated Record Synchronization:** Robots Helper matches the client's email, creates or updates their CRM record, routes the booking to the designated team, and schedules the meeting.
3. **Instant Team Alerts:** Team members receive real-time audio and visual alerts across all their active devices.
4. **Zero-Friction Guest Experience:** The client joins using their booking link—no software installation, account creation, or login required.
5. **Secure Waiting Room:** The client enters a private waiting area until an authorized team member admits them.
6. **Encrypted Video Conference:** The meeting launches via Jitsi/8x8 JaaS with mute controls, screen sharing, meeting chat, and participant management.
7. **CRM Pipeline & Follow-Up:** Immediately following the call, team members log outcome notes, move the client through the Kanban pipeline, and assign responsible owners to follow-up tasks.
8. **Permanent Google Workspace Archival:** Crucial discussions and notes can be exported directly into an organized, private Google Doc with a single click.

---

### User Personas & Role Matrix

Robots Helper enforces strict Role-Based Access Control (RBAC) backed by database-level Row Level Security:

| Role | Target Persona | Core Capabilities |
|---|---|---|
| **Primary Admin** | Organization Founder / Executive Owner | Permanent, immutable super-administrator. Full system governance, organization settings, role assignments, audit log review, and automatic access to accessibility tools (Read Aloud). Protected by database-level anti-tamper triggers. |
| **Administrator** | Department Head / Operations Director | Manages users and teams, configures workflows, reviews CRM data, and inspects audit trails. Can be granted special capability permissions (such as `accessibility.read_aloud`). |
| **Team Leader** | Team Manager / Project Lead | Leads assigned teams, manages team-scoped communications, hosts client consultations, and coordinates team follow-up pipelines. Holds zero default administrative powers. |
| **Team Member** | Account Executive / Specialist | Participates in assigned team chats, receives personal notifications, attends meetings, creates client follow-up tasks, and manages active client pipelines. |
| **Client / Guest** | Prospective Client / External Customer | Completely friction-free guest. Accesses only their dedicated meeting waiting room and video call. Zero access to internal chats, CRM data, or internal directories. |

---

## 2. System Architecture & Engineering Design

Robots Helper is architected using Next.js 16 (App Router), React 19, TypeScript 6, and Supabase PostgreSQL.

### High-Level Architecture Diagram

```mermaid
flowchart TB
    subgraph ClientLayer ["Client Layer (Browser)"]
        UI["Next.js 16 UI (React 19 + Tailwind CSS 4)"]
        Speech["Web Speech API (STT Transcription & TTS Read Aloud)"]
        Audio["Web Audio API (Voice Memos & Notifications)"]
    end

    subgraph ServerLayer ["Next.js Server Layer"]
        RSC["React Server Components (Parallel Data Streaming)"]
        Actions["Server Actions (Zod Validation & RBAC Resolution)"]
        API["Route Handlers (/api/webhooks, /api/attachments)"]
        JWT["JaaS RS256 JWT Signer (Node crypto + Private Key)"]
    end

    subgraph DataLayer ["Database & Realtime (Supabase)"]
        PG[("PostgreSQL 15+")]
        RLS{"Row Level Security (100% Table Coverage)"}
        Triggers["Database Triggers & SECURITY DEFINER Functions"]
        RT["Supabase Realtime (WebSockets Engine)"]
    end

    subgraph Integrations ["External Cloud Services"]
        Cal["Cal.com (HMAC Webhooks)"]
        JaaS["8x8 JaaS / Jitsi Meet (WebRTC Video/Audio)"]
        GDrive["Google Drive API (Service Account & OAuth)"]
        GDocs["Google Docs API (Document Generation)"]
    end

    UI <-->|"WebSockets (Broadcast & Presence)"| RT
    UI -->|"Server Actions & Form Submissions"| Actions
    UI -->|"Streaming Page Requests"| RSC
    
    RSC -->|"Authenticated Client"| PG
    Actions -->|"Authenticated Session Client"| PG
    PG --- RLS
    PG --> Triggers
    Triggers -.->|"Postgres Changes"| RT

    API -->|"Admin Service Client"| PG
    Cal -->|"POST /api/webhooks/calcom"| API
    Actions -->|"Mint Video Token"| JWT
    JWT -->|"Authenticated Room URL"| JaaS
    Actions -->|"Stream Files & Save Docs"| GDrive
    GDrive --> GDocs
```

### Modern Technology Stack

| Layer | Technology | Version | Purpose & Rationale |
|---|---|---|---|
| **Framework** | **Next.js** | `16.3.2` | App Router, React Server Components (RSC) for parallel data loading, Server Actions for zero-boilerplate RPC mutations. |
| **UI Library** | **React** | `19.2.8` | Latest concurrent React features, `useActionState`, and smooth transitions. |
| **Language** | **TypeScript** | `6.0.3` | End-to-end type safety across client, server, and database queries. |
| **Styling** | **Tailwind CSS** | `4.3.3` | High-performance CSS engine with atomic classes and dynamic theme design tokens. |
| **Database** | **Supabase PostgreSQL** | `15+` | Relational storage, custom enums, partial unique indexes, and audit logging triggers. |
| **Security & Auth** | **Supabase SSR & Auth** | `0.12.5` | Secure email/password and Google OAuth sessions with database-level RLS policies. |
| **Realtime Engine** | **Supabase Realtime** | `2.112.4` | WebSocket messaging, typing presence, call signals, and live notifications. |
| **Video & Voice** | **8x8 JaaS / Jitsi** | `1.4.4` | Enterprise WebRTC audio and video conferencing with custom room tokens. |
| **Scheduling** | **Cal.com** | API / Webhooks | Automated booking ingestion with HMAC-SHA256 signature verification. |
| **Cloud Storage** | **Google Drive & Docs** | v3 API | Private file storage and automated plain-text-to-native Google Doc generation. |
| **Schema Validation** | **Zod** | `4.4.3` | Runtime input validation for server actions, webhook payloads, and environment variables. |
| **Testing** | **Vitest & Playwright** | `4.1` / `1.62` | 330+ policy attack tests attacking live database policies plus multi-device E2E browser tests. |

---

### Database & Multi-Tenant Security Model

Robots Helper enforces strict multi-tenant data isolation and defense-in-depth security:

```
┌─────────────────────────────────────────────────────────────┐
│                    Incoming Request                         │
└──────────────────────────────┬──────────────────────────────┘
                               │
               ┌───────────────▼──────────────┐
               │    Next.js Server Action     │
               │  (Zod Schema Input Validate) │
               └───────────────┬──────────────┘
                               │
               ┌───────────────▼──────────────┐
               │  PostgreSQL Connection Pool  │
               │    (Authenticated Session)   │
               └───────────────┬──────────────┘
                               │
               ┌───────────────▼──────────────┐
               │  Row Level Security (RLS)    │
               │  - is_org_member()           │
               │  - has_permission()          │
               │  - conversation_participant  │
               └───────────────┬──────────────┘
                               │
        ┌──────────────────────┴──────────────────────┐
        ▼                                             ▼
 [Allowed Data Access]                     [HTTP 401/403 Denied]
```

1. **100% RLS Coverage:** Every table (`organizations`, `teams`, `conversations`, `messages`, `clients`, `meetings`, `notifications`, `audit_logs`) has Row Level Security enabled.
2. **`SECURITY DEFINER` Hardening:** Sensitive procedures (e.g., `log_audit()`, `on_message_created_notify()`) run with elevated privileges only after verifying the caller’s organization membership. `EXECUTE` privileges are revoked from `anon` and `PUBLIC` to eliminate unauthenticated escalation vectors.
3. **Primary Admin Protection Trigger:** A dedicated PostgreSQL trigger and partial unique index (`org_members_one_primary_admin`) guarantee that the organization’s Primary Admin cannot be demoted, suspended, or deleted—even by another Administrator.
4. **Append-Only Audit Trails:** The `audit_logs` table records every role modification, permission toggle, invitation, and file save. Hard `DELETE` grants are revoked database-wide.

---

### Defensive Programming & Zero-Trust Secret Hygiene

- **Server-Only Isolation (`import "server-only"`):** Private credentials (`SUPABASE_SECRET_KEY`, `GOOGLE_DRIVE_PRIVATE_KEY`, `JAAS_PRIVATE_KEY`, `CALCOM_WEBHOOK_SECRET`) are explicitly isolated to the server runtime. If accidentally imported by a client component, the bundler throws a fatal build error.
- **Strict Environment Validation (`lib/env.ts`):** Environment variables are validated on application startup with custom assertions, ensuring the server halts immediately if any critical key is missing or malformed.
- **Attachment Streaming Proxy (`/api/attachments`):** External Google Drive URLs are never exposed to the client. All downloads are authenticated via server sessions and streamed through an authorized proxy.

---

## 3. Deep-Dive Feature Modules (Modules 1–12)

Robots Helper was developed across 12 distinct, fully tested engineering modules:

```
  [M1: Core Auth]  ───▶  [M2: Dashboard]  ───▶  [M3: People & Teams]
         │
         ▼
  [M4: Chat & Audio] ──▶  [M5: Notifications] ──▶ [M6: Video Meetings]
         │
         ▼
  [M7: Cal.com Guest] ──▶ [M8: CRM Pipeline] ──▶  [M9: Settings & 2FA]
         │
         ▼
  [M10: Google Docs] ──▶ [M11: Read Aloud] ──▶  [M12: QA & Production]
```

---

### Module 1: Foundation, Multi-Tenancy & Authentication
* **Enterprise Multi-Tenancy:** Complete tenant boundary isolation where all database queries enforce `org_id` segregation.
* **Authentication:** Cookie-backed email/password and Google OAuth sessions powered by `@supabase/ssr`; application access additionally requires an active organization membership.
* **Granular Permission Catalog:** 12 seed permissions (e.g., `teams.manage`, `members.manage`, `audit.view`, `accessibility.read_aloud`).
* **Zero Hard Deletes:** `DELETE` privileges revoked from `anon` and `authenticated` roles database-wide.
* **Verification:** 33 automated policy tests attacking the live Supabase API with real authenticated tokens.

### Module 2: Unified Executive Dashboard & Smart Overview
* **Parallel Server Component Streaming:** Loads upcoming meetings, priority notifications, active teams, follow-up items, and recent conversations concurrently via React Server Components.
* **Smart Status Overview Band:** Dynamically calculates workspace urgency, displaying a high-visibility *"Needs Attention"* badge when overdue tasks or unread alerts exist, and transitions to *"You're all caught up"* when clear.
* **Light & Dark Theme Engine:** Fully styled using bespoke CSS design tokens, offering seamless switching between Light, Dark, and System preferences.

### Module 3: People & Teams Directory, RBAC & Lifecycle
* **Hierarchical Role Model:** Primary Admin, Administrator, Team Leader, and Team Member roles.
* **Multi-Team Membership:** Team members can belong to multiple teams simultaneously through a many-to-many relationship (`team_members`).
* **Soft Lifecycle Management:** Suspend, restore, or archive team members and teams without destroying conversation history or CRM audit records.
* **Audit Trail Integration:** Administrative actions (role changes, permissions, suspensions) automatically write append-only audit entries.

### Module 4: Realtime Messaging, Voice Memos & Speech-to-Text
* **Dual Channel Types:** Supports direct 1-to-1 conversations and dedicated team-wide communication channels.
* **Realtime Messaging:** Powered by Supabase Realtime WebSocket channels with instant delivery and read/delivered tracking.
* **Interactive Elements:** Emoji reactions, inline message editing, and permission-gated permanent message deletion.
* **Voice Memos via Web Audio API:** In-browser audio recording producing lightweight playable audio messages.
* **Zero-Cost Speech-to-Text ($0 API Cost):** Browser-native `SpeechRecognition` creates instant text transcripts for voice recordings without paid external AI APIs.
* **Offline Resilience:** Detects network disconnections, queues outgoing messages locally, and flushes them automatically upon reconnection.

### Module 5: Realtime Notifications Engine & 3-Pane UI Overhaul
* **PostgreSQL Trigger Engine:** Notifications are generated automatically at the database layer via `on_message_created_notify`, bypassing client-side round trips.
* **Realtime Broadcasts & Audio Alerts:** Sub-second notification delivery accompanied by audio chimes.
* **Modern Messenger-Style 3-Pane Layout:** Overhauled navigation featuring a vertical `SideNav`, conversation list panel, and active messaging viewport.
* **Hybrid Storage Architecture:** Seamlessly stores attachments in Google Drive with automatic fallback to Supabase Storage.

### Module 6: Audio Calling & Jitsi / 8x8 JaaS Video Meetings
* **One-to-One & Team Video Conferencing:** Initiate ad-hoc direct calls, instant team meetings, or scheduled sessions.
* **Cryptographic RS256 JWT Generator (`lib/meetings/jaas-jwt.ts`):** Mints short-lived (2-hour), RSA-SHA256 signed JSON Web Tokens for 8x8 JaaS using server-held private keys.
* **Rich In-Meeting Controls:** Screen sharing, meeting chat, participant roster, hand-raising, and mute/unmute capabilities.
* **Call Signals State Machine:** Tracks calling, answered, rejected, missed, and completed call states in real time.

### Module 7: Cal.com Integration & Frictionless Guest Workflow
* **Automated Webhook Ingestion:** Ingests `BOOKING_CREATED`, `BOOKING_RESCHEDULED`, and `BOOKING_CANCELLED` events with HMAC-SHA256 signature verification.
* **Automatic Client Deduplication:** Matches incoming bookings against existing CRM records using normalized email addresses.
* **Frictionless Guest Experience:** External clients receive a direct booking link (`/guest/meeting/[bookingUid]`) to join meetings without creating an account or logging in.
* **Host Waiting Room & Admission Gate:** Guests wait in a virtual lobby until an authorized team member admits them.

### Module 8: Client CRM, Kanban Pipeline & Follow-Ups
* **Searchable Client Directory:** Centralized repository of all client profiles, contact information, booking history, and internal notes.
* **Interactive Kanban Pipeline:** Visual board with customizable stages (*New Booking*, *Consultation Scheduled*, *Follow-Up Needed*, *Proposal Sent*, *Won*, *Lost*).
* **Follow-Up Task Management:** Assign action items to specific team members with due dates, status updates, and automatic overdue notifications.
* **Activity History:** Chronological timeline tracking every meeting, note, and stage change for each client.

### Module 9: Account Settings, 2FA/TOTP Enrolment & Invitations
* **Two-Factor Authentication (2FA/TOTP):** In-app QR code generation and authenticator app verification.
* **User Preferences:** Individual preferences for sound notifications, theme choices, and meeting reminders.
* **Team Invitation Engine:** Admins can invite new team members with time-limited invitation links.
* **Security Audit Log Inspector:** Primary Admins and Administrators can inspect security events with filterable audit logs.

### Module 10: Chat-to-Google-Docs Automation Engine
* **One-Click Discussion Archiving:** Convert long chat discussions into private native Google Docs stored in Google Drive.
* **Smart Title Detection:** Heuristic analysis automatically infers document titles from message content and headings.
* **Structured Folder Routing:** Automatically routes documents to organized organization and team folders in Google Drive.
* **Duplicate-Save Protection:** Prevents duplicate document creation from the same chat thread.

### Module 11: Global Admin-Only Read Aloud (Accessibility)
* **Zero-Render Security:** The Read Aloud interface is completely absent from the DOM for unauthorized roles—preventing reverse-engineering or DOM tampering.
* **Role Enforcement:** Primary Admin has automatic access; Administrators require an explicit `accessibility.read_aloud` grant; Team Members and Guests are strictly denied.
* **Web Speech Synthesis Engine:** Browser-native Text-to-Speech across Dashboard, Chat, Meetings, CRM, and Notifications.
* **WCAG 2.1 AA Compliance:** Minimum 44×44px touch targets, full keyboard navigation (focus, Escape to stop), and high-contrast styling.

### Module 12: Integrated QA, Defect Triage & Production Audit
* **End-to-End System Audit:** Comprehensive verification across all 11 preceding modules.
* **Structured Defect Tracking:** Standardized defect tracking protocol (`M12-XXX`) covering severity, root-cause analysis, reproduction steps, and regression proof.
* **Meeting Lifecycle Reconciliation:** Resolves stale active meeting states, prevents duplicate room generation, and enforces proper cleanup.

---

## 4. External APIs & Services Integration Matrix

| Service | Integration Method | Purpose | Authentication & Security | Fallback / Failure Mode |
|---|---|---|---|---|
| **Supabase Database** | PostgreSQL Connection Pooler | Core relational database & business logic | Database password over TLS; 100% RLS enforcement | Connection pooling via Supabase infrastructure |
| **Supabase Auth** | `@supabase/ssr` Cookies | Email/password and Google sign-in with session cookies | Encrypted HTTP-only cookies; token refresh middleware | Redirect to `/login` with friendly error alerts |
| **Supabase Realtime** | WebSocket Subscriptions | Live chat messages, presence, notifications | Scoped Realtime channel tokens matching RLS | Automatic WebSocket reconnection with client queue |
| **8x8 JaaS / Jitsi** | `@jitsi/react-sdk` + WebRTC | Audio & video meetings, screen sharing | RS256 JWT minted on server with private RSA key (`jaas-jwt.ts`) | Self-hosted Jitsi domain fallback via `NEXT_PUBLIC_JITSI_DOMAIN` |
| **Cal.com** | Incoming Webhooks (`/api/webhooks/calcom`) | Ingesting client bookings, reschedules, cancellations | `x-cal-signature-256` HMAC-SHA256 signature verification | Webhook rejected with HTTP 401 if signature mismatch |
| **Google Drive API** | Google API Client (REST v3) | Storing private attachments and folder hierarchies | Service Account JWT or OAuth Refresh Token (`server-only`) | Graceful fallback to Supabase Storage adapter |
| **Google Docs API** | Google Drive / Docs REST API | Creating native Google Docs from chat text | Service Account JWT; documents created as private | Informative error toast with retry action |
| **Web Speech (TTS)** | Browser `window.speechSynthesis` | Accessible Read Aloud for authorized admins | Zero-render RBAC authorization gate | Hidden gracefully if browser unsupported |
| **Web Speech (STT)** | Browser `webkitSpeechRecognition` | Transcribing voice memos in chat | Client-side user microphone permissions | Audio memo remains playable even if transcription fails |

---

## 5. Accessibility & Inclusive Design (WCAG 2.1 AA)

Robots Helper is built with accessibility as a first-class architectural requirement:

- **Atkinson Hyperlegible Typography:** Utilizes the Atkinson Hyperlegible typeface, designed by the Braille Institute to maximize character distinction for low-vision readers.
- **Accessible Color Contrast:** Carefully tuned color tokens exceeding WCAG 2.1 AA contrast minimums (4.5:1 for normal text, 3:1 for large text) across both Light and Dark modes.
- **Strict Touch Targets:** Every interactive button, toggle, and icon maintains a minimum target size of **44 × 44 CSS pixels**.
- **Keyboard Navigation & Skip Links:** Full keyboard operability with prominent focus indicators and skip-to-content navigation links.
- **Non-Color Status Indicators:** System states (e.g., pipeline stages, online presence, meeting status) use text badges and distinct icons alongside color indicators.
- **Accessible Text-to-Speech:** Integrated Read Aloud capability with pause, stop, and keyboard shortcuts (`Escape` to silence).

---

## 6. Getting Started & Local Development

### Prerequisites

- **Node.js:** `v20.9.0` or higher
- **Package Manager:** `npm` (v10+)
- **Supabase Account:** A Supabase project with PostgreSQL 15+
- *(Optional)* Cal.com account, Google Cloud Service Account, and 8x8 JaaS developer keys for external integrations.

### Installation & Setup

1. **Clone the repository:**
   ```bash
   git clone https://github.com/robotshelper-hue/robots-helper.git
   cd robots-helper
   ```

2. **Install dependencies:**
   ```bash
   npm ci
   ```

3. **Configure environment variables:**
   - **Linux / macOS:**
     ```bash
     cp .env.example .env.local
     ```
   - **Windows (PowerShell):**
     ```powershell
     Copy-Item .env.example .env.local
     ```

4. **Start the local development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) in your browser.

---

### Environment Variables Specification

#### Core Application (Required)
| Variable | Environment | Description |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Public / Client | URL of your Supabase project instance |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public / Client | Supabase publishable anonymous API key |
| `NEXT_PUBLIC_SITE_URL` | Public / Client | Base application URL (e.g. `http://localhost:3000`) |
| `SUPABASE_SECRET_KEY` | **Server-Only** | Supabase service-role secret key (Bypasses RLS for admin tasks) |

#### Optional External Integrations
| Variable | Environment | Service | Description |
|---|---|---|---|
| `CALCOM_WEBHOOK_SECRET` | **Server-Only** | Cal.com | Secret string for HMAC-SHA256 webhook validation |
| `GOOGLE_DRIVE_CLIENT_EMAIL` | **Server-Only** | Google Drive | Service Account email address |
| `GOOGLE_DRIVE_PRIVATE_KEY` | **Server-Only** | Google Drive | Service Account RSA private key (with `\n` preserved) |
| `GOOGLE_DRIVE_FOLDER_ID` | **Server-Only** | Google Drive | Target Google Drive folder ID for uploads |
| `NEXT_PUBLIC_JAAS_APP_ID` | Public / Client | 8x8 JaaS | 8x8 JaaS Application Identifier |
| `JAAS_API_KEY_ID` | **Server-Only** | 8x8 JaaS | 8x8 JaaS API Key ID |
| `JAAS_PRIVATE_KEY` | **Server-Only** | 8x8 JaaS | RSA private key for minting JaaS JWTs |
| `NEXT_PUBLIC_JITSI_DOMAIN` | Public / Client | Jitsi | Custom Jitsi Meet server domain (default: `8x8.vc`) |

> [!CAUTION]
> Never commit `.env.local`, service-role keys, private keys, or webhook secrets to version control.

---

### Database Setup & Migrations

Database migrations are located in `supabase/migrations/` and track the full evolutionary history of the system.

1. **Rebuild the combined SQL migration file:**
   ```bash
   npm run build:sql
   ```
   This generates `supabase/RUN-IN-SQL-EDITOR.sql` from versioned migration files.

2. **Execute migrations:**
   Open your Supabase Project Dashboard -> **SQL Editor**, paste the contents of `supabase/RUN-IN-SQL-EDITOR.sql`, and execute.

3. **Verify database integrity:**
   Run `supabase/verify.sql` in the SQL editor to ensure all tables, functions, triggers, and RLS policies are applied correctly.

4. **Seed initial development accounts (Optional):**
   ```bash
   npm run seed:demo
   ```

---

### Available Scripts

| Command | Description |
|---|---|
| `npm run dev` | Starts the Next.js development server at `http://localhost:3000` |
| `npm run build` | Compiles the production build with typecheck and static page generation |
| `npm start` | Launches the compiled Next.js production server |
| `npm run typecheck` | Runs the TypeScript compiler (`tsc --noEmit`) to verify strict typing |
| `npm run lint` | Runs ESLint 9 across all project files |
| `npm test` | Runs the complete Vitest test suite |
| `npm run test:e2e` | Executes Playwright end-to-end browser tests across viewports |
| `npm run build:sql` | Concatenates all SQL migration files in chronological order |
| `npm run seed:demo` | Seeds demo accounts and test fixtures for local evaluation |

---

## 7. Testing Suite & Quality Verification

Robots Helper follows an uncompromising engineering lifecycle:
$$\text{Build} \longrightarrow \text{Test} \longrightarrow \text{Fix} \longrightarrow \text{Retest} \longrightarrow \text{Pass} \longrightarrow \text{Approve} \longrightarrow \text{Next Module}$$

### Test Suite Architecture
- **330+ Automated Tests** across 15 test files.
- **Policy & Security Tests (`tests/policy/`):** Vitest tests attacking the live database with real user tokens to prove that unauthorized operations are blocked at the PostgreSQL level.
- **End-to-End Browser Journeys (`tests/e2e/`):** Playwright automated browser tests evaluating authentication, realtime chat, CRM pipelines, and responsive viewports (**375px mobile**, **768px tablet**, and **1440px desktop**).
- **Zero Linter Warnings & Strict Typecheck:** Clean runs on both `npm run lint` and `npm run typecheck`.

```bash
# Run unit & policy tests
npm test

# Run Playwright cross-device tests
npm run test:e2e
```

---

## 8. Recruiter & Engineering Evaluator Fast Track

For engineering managers, tech leads, and technical recruiters evaluating the quality of this codebase, here is a curated list of highlight files demonstrating architecture and design choices:

1. **Cryptographic RS256 JWT Minting:**
   - [`lib/meetings/jaas-jwt.ts`](file:///c:/Users/romme/OneDrive/Documents/Desktop/PROJECTS/robots-helper/lib/meetings/jaas-jwt.ts) — Node.js `crypto` implementation generating signed JaaS video tokens with private key rotation.
2. **Defensive Webhook Ingestion & Idempotency:**
   - [`app/api/webhooks/calcom/route.ts`](file:///c:/Users/romme/OneDrive/Documents/Desktop/PROJECTS/robots-helper/app/api/webhooks/calcom/route.ts) — HMAC-SHA256 signature verification, idempotent meeting creation, and CRM client deduplication.
3. **Google Workspace Cloud Storage & Document Engine:**
   - [`lib/storage/drive.ts`](file:///c:/Users/romme/OneDrive/Documents/Desktop/PROJECTS/robots-helper/lib/storage/drive.ts) & [`lib/chat/drive-docs.ts`](file:///c:/Users/romme/OneDrive/Documents/Desktop/PROJECTS/robots-helper/lib/chat/drive-docs.ts) — Service Account JWT authentication, streaming file proxies, and Markdown-to-native Google Doc conversion.
4. **PostgreSQL Security & Anti-Tamper Triggers:**
   - [`supabase/migrations/20260825000300_primary_admin_protection.sql`](file:///c:/Users/romme/OneDrive/Documents/Desktop/PROJECTS/robots-helper/supabase/migrations/20260825000300_primary_admin_protection.sql) — Custom PostgreSQL trigger preventing unauthorized Primary Admin modifications.
   - [`supabase/migrations/20261007000100_module11_read_aloud_authorization.sql`](file:///c:/Users/romme/OneDrive/Documents/Desktop/PROJECTS/robots-helper/supabase/migrations/20261007000100_module11_read_aloud_authorization.sql) — `SECURITY DEFINER` RPC enforcing zero-render access rules.
5. **Zero-Render Accessible TTS Architecture:**
   - [`components/accessibility/ReadAloud.tsx`](file:///c:/Users/romme/OneDrive/Documents/Desktop/PROJECTS/robots-helper/components/accessibility/ReadAloud.tsx) — Web Speech API integration that conditionally renders controls only for authorized administrators.

---

## 9. Project Directory Structure

```text
robots-helper/
├── app/                              # Next.js App Router (RSC & Server Actions)
│   ├── (app)/                        # Authenticated application shell
│   │   ├── activity/                 # Audit trail & system activity views
│   │   ├── chats/                    # Realtime direct & team messaging
│   │   ├── meetings/                 # Internal meetings & calling interface
│   │   ├── members/                  # People & organization directory
│   │   ├── notifications/            # Notification center
│   │   ├── people/                   # Role & granular permissions management
│   │   ├── settings/                 # Account settings & 2FA enrolment
│   │   └── teams/                    # Team management & membership
│   ├── api/                          # Route Handlers
│   │   ├── attachments/              # Authenticated Drive file streaming proxy
│   │   └── webhooks/calcom/          # Cal.com HMAC-SHA256 webhook handler
│   ├── guest/                        # Frictionless external client meeting portal
│   │   └── meeting/[bookingUid]/     # Guest waiting room & Jitsi call room
│   ├── auth/                         # Supabase authentication callbacks & session exchange
│   ├── login/                        # Email/password and Google authentication screen
│   └── globals.css                   # Tailwind CSS 4 tokens & Atkinson font styles
├── components/                       # Shared and domain-specific React components
│   ├── accessibility/                # Accessible Read Aloud (TTS) components
│   ├── clients/                      # Client directory & Kanban pipeline board
│   ├── dashboard/                    # Executive dashboard cards & Smart Overview
│   ├── meetings/                     # Video calling overlays & meeting lists
│   ├── notifications/                # Notification dropdown & audio chimes
│   └── ui/                           # Atoms & design system components
├── lib/                              # Core business logic, queries & server actions
│   ├── auth/                         # Session verification & access control resolver
│   ├── chat/                         # Chat actions, Google Drive doc generators
│   ├── clients/                      # CRM queries, mutations, pipeline transitions
│   ├── meetings/                     # 8x8 JaaS RS256 JWT signer & meeting queries
│   ├── storage/                      # Google Drive adapter & Supabase fallback
│   └── supabase/                     # Supabase SSR clients (server, client, admin)
├── supabase/                         # Database migrations, triggers & seeds
│   ├── migrations/                   # 32 chronological PostgreSQL migrations
│   ├── seed/                         # Development seeds & teardown fixtures
│   ├── RUN-IN-SQL-EDITOR.sql         # Generated consolidated migration script
│   └── verify.sql                    # SQL verification suite for database policies
├── tests/                            # Automated quality assurance suite
│   ├── policy/                       # Vitest tests attacking live RLS policies
│   ├── e2e/                          # Playwright multi-viewport browser tests
│   └── design/                       # Contrast & WCAG verification tests
├── docs/                             # Historical module completion reports (M1–M11)
├── output/                           # Module 12 execution plans & defect logs
└── package.json                      # Dependencies, scripts & engine requirements
```

---

<div align="center">
  <sub>Engineered with precision for reliability, performance, and accessibility.</sub>
</div>
