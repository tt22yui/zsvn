export type Theme = 'dark' | 'light' | 'warm';

export interface SvnProbe {
  found: boolean;
  version: string;
}

export interface LockInfo {
  owner: string;
  comment: string;
  created: string;
}

export interface SvnChange {
  path: string;
  status: string;
  item: string;
  props: string;
  revision: number;
  isDir: boolean;
  treeConflicted: boolean;
  outOfDate: boolean;
  lock: LockInfo | null;
  conflictCopies: string[];
}

export interface WcInfo {
  path: string;
  wcRoot: string;
  url: string;
  branchDir: string | null;
  relativeUrl: string;
  repoRoot: string;
  revision: number;
  lastChangedRev: number;
  lastChangedAuthor: string;
  lastChangedAt: string;
  mixed: boolean;
  hasLocalMods: boolean;
  versionRaw: string;
  svnVersion: string;
  externals: string[];
}

export interface StatusSnapshot {
  changes: SvnChange[];
  serverRevision: number | null;
  wcVersion: string;
  unversionedCount: number;
}

export interface Revision {
  revision: number;
  author: string;
  ts: string;
  msg: string;
  files: SvnChange[];
}

export interface LogPage {
  revisions: Revision[];
  totalLoaded: number;
  hasMore: boolean;
  oldestLoaded: number;
}

export interface RevisionDetail {
  revision: Revision;
  body: string;
}

export interface UpdateReport {
  fromRevision: string;
  toRevision: number;
  upToDate: boolean;
  updated: number;
  added: number;
  deleted: number;
  conflicted: number;
  conflicts: string[];
  touched: string[];
}

export interface CommitResult {
  revision: number;
  filesCommitted: number;
}

export interface DiffResult {
  path: string;
  unified: string;
  binary: boolean;
  truncated: boolean;
}

export interface AppErrorShape {
  code: string;
  message: string;
  detail?: string;
}

export type ModalName = 'checkout' | 'update' | 'commit' | 'settings' | 'diff' | 'conflict' | null;

export interface UpdatePreview {
  loading: boolean;
  serverRevision: number | null;
  revisions: Revision[];
  error: string | null;
}
