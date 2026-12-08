export type AppStatus = 'saved' | 'applied' | 'interview' | 'offer' | 'rejected';

/**
 * Health of a saved job posting's URL, as of the last link check.
 * - `active`  — the posting still loads and shows no expiry wording.
 * - `expired` — the page is up but says the role is closed/filled/expired.
 * - `removed` — the page is gone (404/410 or a soft "job not found" page).
 * - `unknown` — never checked, or the check was inconclusive (blocked, timeout).
 */
export type PostingStatus = 'active' | 'expired' | 'removed' | 'unknown';

export interface Application {
  id: string;
  ownerId?: string;
  createdAt?: string;
  company: string;
  role: string;
  status: AppStatus;
  match: number;
  deadline: string | null;
  url: string;
  notes: string;
  description?: string;
  capturedAt?: string | null;
  appliedAt?: string | null;
  nextAction?: string;
  nextActionDue?: string | null;
  nextActionDone?: boolean;
  selectedResumeId?: string | null;
  /** Result of the last posting-link check. */
  postingStatus: PostingStatus;
  /** ISO timestamp of the last check, or null if never checked. */
  postingCheckedAt: string | null;
  /** Human-readable reason for `postingStatus`, shown in the UI. */
  postingNote: string;
}

/** One posting-check outcome, as returned by `POST /api/posting-status`. */
export interface PostingCheckResult {
  id: string;
  status: PostingStatus;
  note: string;
  checkedAt: string;
}

/** Cost metadata attached to an analysis response by the server (not the model). */
export interface AnalysisCost {
  model: string;
  costUsd: number;
  monthSpendUsd: number | null;
  softLimitAlert: boolean;
}

export interface AIResult {
  /** Posting text captured by the server, or the user's pasted fallback. */
  jobPostingText?: string;
  matchScore: number;
  role: string;
  company: string;
  matchedKeywords: string[];
  missingKeywords: string[];
  aiSuggestion: string;
  coverLetter: string;
  interviewQuestions: Array<{ q: string; hint: string }>;
  salaryRange: string;
  industry: string;
  seniority: string;
  culture: string[];
  /** Populated server-side by the cost tracker; absent before the migration is run. */
  cost?: AnalysisCost;
}

export interface Resume {
  id: string;
  name: string;
  updatedAt: string;
  jobsMatched: number;
  atsScore: number;
  isDefault: boolean;
  text: string;
  filePath: string | null;
}

export type SubStatus =
  | 'trialing' | 'active' | 'past_due' | 'canceled'
  | 'incomplete' | 'incomplete_expired' | 'unpaid' | 'paused';

export interface Subscription {
  status: SubStatus | null;
  trialEndsAt: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  priceId: string | null;
}

export type ActiveView = 'today' | 'dashboard' | 'applications' | 'ai' | 'resume' | 'stats' | 'profile';
export type ActiveTab = 'keywords' | 'cover' | 'interview' | 'insights';
export type BillingCycle = 'monthly' | 'annual';

export interface NewJobForm {
  company: string;
  role: string;
  url: string;
  status: AppStatus;
  deadline: string;
  notes: string;
  description: string;
}

export interface AnalysisInput {
  jobUrl: string;
  jobDescription: string;
  resumeText: string;
  resumeName: string;
  sourceResumeId: string | null;
  filePath: string | null;
}

interface MaterialBase { id: string; applicationId: string; title: string; createdAt: string }
export type JobMaterial = MaterialBase & (
  | { kind: 'resume'; body: { name: string; text: string; filePath: string | null; sourceResumeId: string | null } }
  | { kind: 'analysis'; body: { result: AIResult; resumeVersionId: string | null; jobDescription: string; jobUrl: string } }
  | { kind: 'cover_letter'; body: { text: string; analysisVersionId: string | null } }
);
export interface JobSubmission {
  id: string;
  applicationId: string;
  resumeVersionId: string;
  coverLetterVersionId: string | null;
  submittedOn: string;
  createdAt: string;
}
export interface JobStatusEvent { id: string; status: AppStatus; createdAt: string }
export interface JobWorkspaceData { materials: JobMaterial[]; submissions: JobSubmission[]; events: JobStatusEvent[] }

export interface JobContact {
  id: string;
  applicationId: string;
  ownerId: string;
  name: string;
  role: string;
  email: string;
  phone: string;
  profileUrl: string;
  notes: string;
  archived: boolean;
  revision: number;
  createdAt: string;
  updatedAt: string;
}
export type InterviewStatus = 'scheduled' | 'completed' | 'cancelled';
export interface JobInterview {
  localStart: string;
  localEnd: string;
  utcOffsetSeconds: number;
  id: string;
  applicationId: string;
  ownerId: string;
  title: string;
  startsAt: string;
  endsAt: string;
  timeZone: string;
  status: InterviewStatus;
  revision: number;
  createdAt: string;
  updatedAt: string;
  contactId?: string | null;
  location?: string;
  meetingUrl?: string;
  notes?: string;
}
