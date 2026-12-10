export interface DevPanelConfig {
  userName: string;
  paths: { projects: string; extra: string; daily: string; scripts: string; ignoreDirs: string[] };
  remoteBackup: { script: string; types: string[] };
  workday: { entry: string; exit: string; punchUrl: string };
  redmine: { enabled: boolean; apiKey: string; apiKeySet?: boolean; clearApiKey?: boolean; configFile: string; baseUrl: string; doneStatuses: string[] };
  claudeEnv: { gitlabDaily: boolean };
  gitlab: { enabled: boolean; token: string; tokenSet?: boolean; clearToken?: boolean; baseUrl: string; sshAuto: boolean; sshHost: string; group: string };
  compose: { main: string; minio: string };
  mongo: { container: string };
  startup: {
    stage1: string[];
    stage2: string[];
    rabbitReady: { container: string; logMatch: string; timeoutSec: number };
    mandatory: string[];
    optional: string[];
    groups: Record<string, { withStage2: string[] }>;
    presets: Array<{ name: string; services: string[] }>;
  };
  home: { due: boolean; mrs: boolean; reviews: boolean; sprint: boolean; holidays: boolean; routines: boolean; dueDays: number; dueStatuses: string[]; mrStaleDays: number; refreshMinutes: number };
  weekly: { template: string };
  changes: { critical: { enabled: boolean; fanOutThreshold: number; disabledRules: string[]; customRules: CriticalRuleConfig[] } };
  discord?: { webhookVar: string; tags: Record<string, string>; otherTag: string; userId: string };
  repos: string[];
}

export type ConfigResponse = { configured: true; config: DevPanelConfig } | { configured: false; reason: string };

export interface ToolStatus {
  ok: boolean;
  version: string;
  error: string | null;
}

export interface SetupDetect {
  docker: ToolStatus;
  compose: ToolStatus;
  paths: Record<string, { value: string; exists: boolean }>;
  repos: Array<{ name: string; exists: boolean }>;
  containers: string[];
  missingServices: string[];
  suggested: DevPanelConfig;
}

export interface ContainerInfo {
  name: string;
  service: string | null;
  image: string;
  state: string;
  status: string;
  ports: string;
  startedAt: string | null;
  rank: number;
}

export type TscState = 'ok' | 'errors' | 'stuck' | 'unknown';
export interface BuildStatus {
  service: string;
  stale: boolean;
  files: string[];
  imageCreatedAt: string | null;
}

export interface TscStatus {
  state: TscState;
  errors: number | null;
}

export type StageId = 'stage1' | 'stage2' | 'wait' | 'stage3';
export type StepStatus = 'pending' | 'running' | 'done' | 'error' | 'skipped';
export type RunStatus = 'idle' | 'running' | 'done' | 'error' | 'cancelled';

export interface StepState {
  id: StageId;
  label: string;
  services: string[];
  status: StepStatus;
  message: string | null;
}

export interface RunState {
  id: string;
  status: RunStatus;
  startedAt: number | null;
  finishedAt: number | null;
  selected: string[];
  steps: StepState[];
  log: Array<{ at: number; level: 'info' | 'warn' | 'error' | 'ok'; text: string }>;
}

export interface Preset {
  name: string;
  services: string[];
}

export interface TicketMr {
  repo?: string;
  iid?: number;
  url?: string;
  autor?: string;
  estado?: string;
}
export interface TicketMeta {
  ticket?: string;
  titulo?: string;
  url?: string;
  estado?: string;
  responsable?: string;
  rama?: string;
  repos?: string[];
  mrs?: TicketMr[];
  ordenMerge?: string[];
  datosPrueba?: { descripcion?: string; siembra?: string; limpieza?: string; avisos?: string[] };
  codeReview?: Array<{ fecha?: string; veredicto?: string; resumen?: string; hallazgos?: number }>;
  tipo?: 'desarrollo' | 'revision';
  pruebasManuales?: Array<string | { caso: string; esperado?: string; grupo?: string; ruta?: string; url?: string }>;
  pruebas?: Array<{ conclusion?: string; fecha?: string; resumen?: string; resultado?: string; archivo?: string; capturas?: string[] }>;
  plan?: { resumen?: string; diagrama?: string; referenciaVisual?: string };
}
export interface TicketSummary {
  dir: string;
  ticket: string | null;
  title: string;
  estado: string | null;
  rama: string | null;
  repos: string[];
  mrs: number;
  lastUpdated: number;
  docs: number;
  images: number;
  hasMeta: boolean;
  /** Problemas de `ticket.json`: campos descartados o archivo ilegible. */
  metaIssues?: string[];
  lastTest: { fecha: string | null; resultado: string | null } | null;
  review: string | null;
  testStatus?: TestStatus;
  /** "revision" = solo se revisa el desarrollo de otra persona: va solo a Pruebas. */
  kind?: 'desarrollo' | 'revision';
  readyForTests?: boolean;
  services?: { optional: string[]; always: string[]; skipped: string[]; source: 'ticket.json' | 'repos' | 'repos + ticket.json' | 'ninguno' };
}
export interface TicketDetail extends TicketSummary {
  meta: TicketMeta | null;
  files: { docs: string[]; diagrams: string[]; images: string[] };
}

export interface ManagedLine {
  line: number;
  key: string;
  active: boolean;
  text: string;
  group: 'minio' | 'remote';
}
export interface EnvRepo {
  repo: string;
  file: string;
  container: string | null;
  exists: boolean;
  state: 'local' | 'remote' | 'mixed' | 'unknown';
  managed: ManagedLine[];
  missing: string[];
  conflicts: string[];
}
export interface EnvChange {
  line: number;
  from: string;
  to: string;
}
export interface SnapshotItem {
  db: string;
  collection: string;
  count: number;
  file: string;
  size: number;
}
export interface Snapshot {
  id: string;
  label: string;
  createdAt: string;
  items: SnapshotItem[];
}
export interface DailyList {
  dir: string;
  today: string;
  dates: string[];
  maxFiles: number;
}

export interface RepoStatus {
  repo: string;
  exists: boolean;
  branch: string | null;
  base: { name: string; ahead: number; behind: number } | null;
  dirty: Array<{ status: string; path: string }>;
  last: { hash: string; subject: string; when: string; author: string } | null;
  upstream: { name: string; ahead: number; behind: number } | null;
  commits: Array<{ hash: string; subject: string; when: string; author: string }>;
  stashes: number;
  ticket: string | null;
}
export interface Check {
  id: string;
  title: string;
  status: 'ok' | 'warn' | 'error';
  detail: string;
  hint?: string;
}
export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: string | null;
}
export interface MintedSession {
  user: SessionUser;
  accessToken: string;
  refreshToken: string;
  frontUrl: string;
  expiresAt: string;
}
export interface ActiveSession {
  id: string;
  userId: string;
  email: string;
  createdAt: string;
  expiresAt: string;
}
export interface TestDataRow {
  db: string;
  collection: string;
  field: string;
  count: number;
}

export interface ManualCase {
  id: string;
  caso: string;
  esperado: string | null;
  grupo: string | null;
  source: 'ticket' | 'panel';
  done: boolean;
  enlace: string | null;
}
export interface ManualTests {
  items: ManualCase[];
  done: number;
  total: number;
}

export interface ClaudeSkill {
  id: string;
  name: string;
  description: string;
  version: string | null;
  modifiedAt: string;
  modifiedFile: string;
  files: number;
  path: string;
  source: 'user' | 'plugin';
  plugin: string | null;
  enabled: boolean;
}
export interface ClaudeSkillsResponse {
  account: { id: string; label: string };
  dir: string;
  skills: ClaudeSkill[];
}

export interface RedmineIssue {
  id: number;
  url: string;
  subject: string;
  title: string;
  storyPoints: number | null;
  module: string | null;
  status: string;
  statusClosed: boolean | null;
  tracker: string;
  priority: string;
  project: string;
  author: string | null;
  assignedTo: string | null;
  startDate: string | null;
  dueDate: string | null;
  doneRatio: number;
  estimatedHours: number | null;
  spentHours: number | null;
  createdOn: string;
  updatedOn: string;
  closedOn: string | null;
  relations: number;
  qaTickets: Array<{ id: number; title: string }>;
  description: string;
  lastNotes: Array<{ user: string; date: string; notes: string }>;
}

export interface ClaudeUsageWindow {
  usedPercentage: number;
  resetsAt: number;
}
export interface ClaudeUsage {
  source: 'statusline' | 'cache' | 'live';
  capturedAt: string;
  ageSeconds: number;
  model: string | null;
  costUsd: number | null;
  contextUsedPercentage: number | null;
  fiveHour: ClaudeUsageWindow | null;
  sevenDay: ClaudeUsageWindow | null;
}
export interface ClaudeAccount {
  id: string;
  label: string;
  color: string;
  configDir: string;
  status: { loggedIn: boolean; email: string | null; orgName: string | null; plan: string | null; method: string | null };
  usage: ClaudeUsage | null;
  usageProblem?: string | null;
  snippets: { terminal: string; alias: string | null; vscodeCode: string; vscodeSetting: string | null };
}
export interface ClaudeLogin {
  accountId: string | null;
  status: 'idle' | 'starting' | 'waiting-code' | 'done' | 'error';
  url: string | null;
  message: string | null;
}

export type Conclusion = 'aprobado' | 'requiere-cambios' | 'sin-conclusion';
export interface TestStatus {
  runs: number;
  conclusion: Conclusion;
  checklistDone: number;
  checklistTotal: number;
}
export interface TestRunState {
  items: Record<string, boolean>;
  conclusion: Conclusion | null;
  updatedAt: string | null;
}
export interface ActivityEvent {
  id: string;
  type: 'commit' | 'push' | 'mr' | 'review' | 'analysis' | 'estimation' | 'test';
  at: string;
  title: string;
  repo?: string;
  ticket?: string;
  detail?: string;
}
export interface DailyChecklist {
  workday?: { entry: string; exit: string; punchUrl: string };
  date: string;
  items: Array<{ id: string; label: string; done: boolean }>;
}
export interface BoardStatus {
  id: number;
  name: string;
  closed: boolean;
}
export interface Board {
  scope: 'me';
  days: number;
  statuses: BoardStatus[];
  issues: RedmineIssue[];
  truncated: boolean;
  fetchedAt: string;
}

export interface SpWeek {
  weekStart: string;
  sp: number;
  tickets: Array<{ id: number; title: string; sp: number | null; at: string }>;
  withoutSp: number;
}
export interface SpHistory {
  weeks: SpWeek[];
  average: number;
  averageClosed: number | null;
  doneStatuses: string[];
  source: 'redmine' | 'saved';
  generatedAt: string;
}

/** Los SP de mis tickets del sprint actual, separados (ver `GET /api/redmine/sprint-points`). */
export interface SprintPointsTicket {
  id: number;
  title: string;
  status: string;
  sp: number | null;
  state: 'approved' | 'review' | 'other';
}
export interface SprintPointsReport {
  sprint: { id: number; subject: string; start: string; end: string; url: string } | null;
  points: { planned: number; approved: number; review: number; other: number; withoutSp: number; tickets: SprintPointsTicket[] } | null;
  approvedStatuses: string[];
  reviewStatuses: string[];
}

/** Tickets en Revisión del sprint actual cuyo Control QA nadie tomó (ver `GET /api/review-queue`). */
export interface ReviewComment {
  user: string;
  at: string;
  notes: string;
}
export interface ReviewQueueItem {
  id: number;
  url: string;
  title: string;
  tracker: string;
  status: string;
  assignedTo: string | null;
  storyPoints: number | null;
  description: string;
  comments: ReviewComment[];
  qa: { id: number; url: string; status: string; assignedTo: string | null; author: string | null; description: string; comments: ReviewComment[]; reviewerComments: number } | null;
  mrs: Array<{ url: string; repo: string | null; iid: number }>;
  folder: string | null;
}
export interface ReviewQueue {
  sprint: { id: number; subject: string; url: string } | null;
  items: ReviewQueueItem[];
  skipped: Array<{ id: number; title: string; reason: 'mine' | 'qa-other' | 'taken'; detail: string }>;
  sprintTickets: number;
  inReview: number;
  reviewerRole: string;
  rolesKnown: boolean;
}
export interface StartedReview {
  dir: string;
  created: boolean;
  kind: string;
  prompt: string;
}

/** Hilo del ticket en el foro de MRs de Discord (ver `GET /api/tickets/:dir/discord`). */
export interface DiscordPreview {
  webhookReady: boolean;
  webhookVar: string;
  ticket: string | null;
  draft: { name: string; content: string; tags: string[]; missingTags: string[] } | null;
  record: { threadId: string; messageId: string; guildId: string | null; createdAt: string; updatedAt: string; link: string | null } | null;
  problems: string[];
  action: 'create' | 'update';
  hasMrs: boolean;
  forgotten: boolean;
  existing: { name: string; link: string; replies: number } | null;
}

/** Mensaje al hilo de Discord del ticket (ver `GET /api/tickets/:dir/discord/message`). */
export interface DiscordMessagePreview {
  ticket: string | null;
  threadId: string | null;
  link: string | null;
  content: string;
  mentioned: Array<{ name: string; id: string }>;
  /** Nombres que se pueden etiquetar (de `discord.people`). */
  people: string[];
  problems: string[];
}

/** Pedido para que Claude deje una nota por ticket con lo avanzado hoy (`POST /api/daily/notes`). */
export interface DailyNotesRequest {
  date: string;
  tickets: Array<{ ticket: string | null; title: string | null }>;
  data: string;
  prompt: string;
}

export interface WeeklyReport {
  range: { start: string; end: string; label: string };
  tickets: Array<{ ticket: string | null; title: string | null; redmineStatus: string | null }>;
  data: string;
  prompt: string;
}

// ---- estado vivo de un ticket (pestaña Estado)
export type Level = 'ok' | 'warn' | 'error' | 'idle';
export interface RunSegment { label: string | null; passed: number; total: number }
export interface LastRun { fecha: string | null; resultado: string | null; resumen: string | null; archivo: string | null; segments: RunSegment[]; passed: number; total: number; allPassed: boolean }
export interface ShipItem { id: string; label: string; level: Level; detail: string }
export interface ShipReport { items: ShipItem[]; summary: { ready: boolean; ok: number; warn: number; error: number }; lastRun: LastRun | null }
export interface ClosingReport { items: ShipItem[]; summary: { done: number; pending: number }; request: string }
export interface TicketRepoStatus {
  repo: string;
  exists: boolean;
  branch: string | null;
  base: { name: string; ahead: number; behind: number } | null;
  upstream: { name: string; ahead: number; behind: number } | null;
  dirty: Array<{ status: string; path: string }>;
  /** Archivos modificados que el Estado ignora a propósito (el .env que administra el panel). */
  ignored?: string[];
  last: { hash: string; subject: string; when: string } | null;
  warnings: Array<{ level: Level; text: string }>;
}
export interface TicketGitReport { baseBranch: string; ticketBranch: string | null; repos: TicketRepoStatus[]; changedSinceLastRun: string[] }
export interface ServiceHealth { service: string; container: string | null; state: string; level: Level; detail: string; ports: string }
export interface ServicesReport { services: ServiceHealth[]; skipped: string[]; missing: string[] }
export interface MrInfo {
  repo: string | null; iid: number; order: number; title: string | null; url: string | null; state: string | null;
  sourceBranch: string | null; targetBranch: string | null; notes: number; level: Level; summary: string;
  pipeline: { status: string; url: string | null } | null; error: string | null;
}
export interface MrReport { configured: boolean; baseUrl: string; tokenError: string | null; mrs: MrInfo[] }
export interface TicketDataReport {
  ticket: string | null;
  rows: Array<{ db: string; collection: string; field: string; count: number }>;
  total: number;
  error: string | null;
  queues: Array<{ name: string; ready: number; unacked: number }> | null;
  queuesError: string | null;
  notes: { descripcion?: string; siembra?: string; limpieza?: string; avisos?: string[] } | null;
}

export type ViewedState = 'yes' | 'changed' | 'no';
export type CriticalCategory = 'seguridad' | 'permisos' | 'compartido' | 'base-datos' | 'modelos' | 'liquidacion' | 'borrados' | 'inyeccion' | 'contratos' | 'dinero-fechas' | 'rendimiento' | 'infra' | 'sensibles' | 'guards' | 'revision';
export type CriticalSeverity = 'critica' | 'alta';
/** Un punto de un cambio que conviene mirar con más cuidado. `line: null` = todo el archivo. */
export interface CriticalPoint { repo: string; scope: 'committed' | 'working'; path: string; line: number | null; endLine?: number | null; ruleId: string; category: CriticalCategory; severity: CriticalSeverity; reason: string; source: 'regla' | 'revision' | 'compartido'; snippet?: string }
export interface CriticalReport { enabled: boolean; generatedAt: string; threshold: number; points: CriticalPoint[]; analyzed: number; skipped: number }
export interface CriticalRuleConfig { id: string; category: CriticalCategory; severity: CriticalSeverity; reason: string; paths?: string[]; lines?: string[]; unless?: string[]; removedLines?: string[]; repos?: string[] }

export interface ChangedFile { path: string; status: string; added: number | null; deleted: number | null; binary: boolean; untracked: boolean; signature: string; viewed: ViewedState }
export interface RepoChanges {
  repo: string; exists: boolean; branch: string | null; base: string | null;
  commits: Array<{ hash: string; subject: string; when: string; author: string }>;
  committed: ChangedFile[]; working: ChangedFile[]; ignored: string[];
}
export interface ViewedProgress { total: number; viewed: number; pending: Array<{ repo: string; count: number }> }
export interface TicketChangesReport { baseBranch: string; repos: RepoChanges[]; progress: ViewedProgress; /** Solo en los MRs de GitLab: por qué no se pudo leer algún MR. */ message?: string | null }
export interface FileDiff { diff: string; truncated: boolean; reason: string | null; /** Solo con «últimos cambios»: lo que cambió desde que se marcó como visto. */ since?: boolean; /** Aviso cuando se pidieron los últimos cambios pero se muestra el cambio completo. */ note?: string | null }

export interface AgentRun { id: string; sessionId: string; type: string; description: string; startedAt: string; endedAt: string | null; status: 'running' | 'done' | 'lost'; agentId: string | null; project: string | null; ticket: string | null; hasRequest: boolean; hasResponse: boolean; hasSteps?: boolean }
/** Un agente completo: lo que se le pidió y lo que contestó (con los secretos tapados). */
export interface AgentStep { tool: string; summary: string }
export interface AgentDetail extends AgentRun { request: string | null; response: string | null; steps?: AgentStep[] | null }

export type NoticeKind = 'due' | 'mr' | 'review' | 'sprint' | 'holiday' | 'routine' | 'reminder' | 'discord';
export interface HomeNotice { id: string; kind: NoticeKind; level: 'important' | 'info'; title: string; detail: string; link: string | null; reminderId?: string }
export interface ReminderItem { id: string; text: string; at: string | null; createdAt: string; done: boolean; doneAt: string | null }
export interface HomeNoticesReport { date: string; generatedAt: string; notices: HomeNotice[]; errors: Array<{ source: string; message: string }>; offDays?: string[]; routines: HomeNotice[]; reminders: HomeNotice[]; discord?: HomeNotice[]; fromCache: boolean }
export interface WeatherNow { temperature: number; apparent: number; code: number; isDay: boolean; label: string; time: string }

export interface EnvComparison { repo: string; comparable: boolean; source: 'example' | 'schema' | null; exampleFile: string | null; missing: string[]; extra: string[]; commented: string[]; usesDefault: string[] }

export interface ClaudeEnvResponse {
  file: string;
  vars: Array<{ name: string; setAt: string | null; managed: boolean }>;
  gitlabDaily: { enabled: boolean; mintedAt: string | null; error: string | null };
}
