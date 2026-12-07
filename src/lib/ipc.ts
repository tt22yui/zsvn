import { invoke } from '@tauri-apps/api/core';
import type {
  AppErrorShape,
  CommitResult,
  DiffResult,
  LogPage,
  RevisionDetail,
  StatusSnapshot,
  SvnProbe,
  UpdateReport,
  WcInfo,
} from './types';

export const ipc = {
  probeSvn: () => invoke<SvnProbe>('probe_svn'),
  openWc: (path: string) => invoke<WcInfo>('open_wc', { path }),
  checkout: (url: string, dir: string, depth = 'infinity') =>
    invoke<WcInfo>('checkout', { url, dir, depth }),
  initialWc: () => invoke<string | null>('initial_wc'),
  status: (path: string, withServer = false) =>
    invoke<StatusSnapshot>('get_status', { path, with_server: withServer }),
  log: (path: string, skip = 0, limit = 200, query?: string) =>
    invoke<LogPage>('get_log', { path, skip, limit, query: query ?? null }),
  revision: (path: string, rev: number) =>
    invoke<RevisionDetail>('get_revision', { path, rev }),
  update: (path: string) => invoke<UpdateReport>('update', { path }),
  commit: (path: string, files: string[], message: string) =>
    invoke<CommitResult>('commit', { path, files, message }),
  diff: (path: string, file: string, rev?: number) =>
    invoke<DiffResult>('diff', { path, file, rev: rev ?? null }),
  resolve: (path: string, file: string) => invoke<void>('resolve', { path, file }),
  openFolder: (path: string) => invoke<void>('open_folder', { path }),
  /** 打开/关闭诊断日志，返回生效后的状态。 */
  setDiagnostics: (enabled: boolean) => invoke<boolean>('set_diagnostics', { enabled }),
  /** 读运行期的真实开关状态（环境变量 / 命令行也可能把它打开）。 */
  diagnosticsEnabled: () => invoke<boolean>('get_diagnostics'),
};

export function asAppError(err: unknown): AppErrorShape {
  if (typeof err === 'object' && err !== null) {
    const maybe = err as Partial<AppErrorShape>;
    if (typeof maybe.message === 'string') {
      return {
        code: typeof maybe.code === 'string' ? maybe.code : 'UNKNOWN',
        message: maybe.message,
        detail: typeof maybe.detail === 'string' ? maybe.detail : undefined,
      };
    }
  }
  if (err instanceof Error) {
    return { code: 'UNKNOWN', message: err.message };
  }
  return { code: 'UNKNOWN', message: String(err) };
}

export function errorText(err: unknown): string {
  const parsed = asAppError(err);
  return parsed.message || parsed.code;
}
