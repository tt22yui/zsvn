import { create } from 'zustand';
import { asAppError, ipc } from './lib/ipc';
import { baseName } from './lib/format';
import type {
  DiffResult,
  LogPage,
  ModalName,
  RevisionDetail,
  StatusSnapshot,
  SvnProbe,
  Theme,
  UpdatePreview,
  WcInfo,
} from './lib/types';

const LAST_WC = 'zsvn.lastWc';
const THEME_KEY = 'zsvn.theme';

type View = 'changes' | 'history';
type ToastKind = 'ok' | 'warn' | 'error';

interface Toast {
  id: number;
  kind: ToastKind;
  text: string;
  detail?: string;
}

interface State {
  probe: SvnProbe | null;
  wc: WcInfo | null;
  status: StatusSnapshot | null;
  stage: string[];
  log: LogPage['revisions'];
  logHasMore: boolean;
  logLoading: boolean;
  view: View;
  selectedRev: number | null;
  detail: RevisionDetail | null;
  selectedFile: string | null;
  diff: DiffResult | null;
  diffLoading: boolean;
  modalDiff: DiffResult | null;
  modalDiffTitle: string;
  modalDiffLoading: boolean;
  modal: ModalName;
  commitMsg: string;
  theme: Theme;
  filter: string;
  logQuery: string;
  busy: string | null;
  toast: Toast | null;
  updatePreview: UpdatePreview | null;
  serverRevision: number | null;
  lastUpdatedAt: string | null;
}

interface Actions {
  setTheme: (theme: Theme) => void;
  bootstrap: () => Promise<void>;
  openWc: (path: string, silent?: boolean) => Promise<void>;
  closeWc: () => void;
  checkout: (url: string, dir: string, depth?: string) => Promise<void>;
  refresh: (silent?: boolean) => Promise<void>;
  loadMoreLog: () => Promise<void>;
  setView: (view: View) => void;
  selectRev: (rev: number) => Promise<void>;
  selectFile: (path: string) => Promise<void>;
  setFilter: (filter: string) => void;
  setLogQuery: (query: string) => void;
  toggleStage: (path: string) => void;
  stageAll: () => void;
  unstageAll: () => void;
  setMessage: (message: string) => void;
  commit: () => Promise<void>;
  checkUpdate: () => Promise<void>;
  runUpdate: () => Promise<void>;
  openModal: (name: ModalName) => void;
  closeModal: () => void;
  openDiff: (path: string, rev?: number, title?: string) => Promise<void>;
  resolveConflict: (path: string) => Promise<void>;
  pushToast: (toast: Omit<Toast, 'id'>) => void;
  clearToast: () => void;
}

function readTheme(): Theme {
  const saved = localStorage.getItem(THEME_KEY);
  return saved === 'light' || saved === 'warm' || saved === 'dark' ? saved : 'dark';
}

export const useApp = create<State & Actions>((set, get) => {
  const fail = (err: unknown): void => {
    const parsed = asAppError(err);
    console.error(parsed.code, parsed.detail ?? parsed.message);
    set({
      toast: {
        id: Date.now(),
        kind: 'error',
        text: parsed.message,
        detail: parsed.detail,
      },
    });
  };

  const ok = (text: string): void => {
    set({ toast: { id: Date.now(), kind: 'ok', text } });
  };

  return {
    probe: null,
    wc: null,
    status: null,
    stage: [],
    log: [],
    logHasMore: false,
    logLoading: false,
    view: 'changes',
    selectedRev: null,
    detail: null,
    selectedFile: null,
    diff: null,
    diffLoading: false,
    modalDiff: null,
    modalDiffTitle: '',
    modalDiffLoading: false,
    modal: null,
    commitMsg: '',
    theme: 'dark',
    filter: '',
    logQuery: '',
    busy: null,
    toast: null,
    updatePreview: null,
    serverRevision: null,
    lastUpdatedAt: null,

    setTheme: (theme) => {
      document.documentElement.dataset.theme = theme;
      localStorage.setItem(THEME_KEY, theme);
      set({ theme });
    },

    bootstrap: async () => {
      get().setTheme(readTheme());
      try {
        const probe = await ipc.probeSvn();
        set({ probe });
      } catch {
        set({ probe: { found: false, version: '' } });
      }
      // 启动参数优先于上次打开的工作副本：`zsvn <path>` / 文件管理器“打开方式”
      // 期望的是打开传入的这个目录，而不是上次那个。
      try {
        const initial = await ipc.initialWc();
        if (initial) {
          await get().openWc(initial, true);
          return;
        }
      } catch {
        /* 没有启动参数时继续走 lastWc */
      }
      const last = localStorage.getItem(LAST_WC);
      if (last) {
        await get().openWc(last, true);
      }
    },

    openWc: async (path, silent = false) => {
      set({ busy: '正在打开工作副本' });
      try {
        const wc = await ipc.openWc(path);
        localStorage.setItem(LAST_WC, wc.wcRoot);
        set({
          wc,
          status: null,
          stage: [],
          log: [],
          logHasMore: false,
          selectedRev: null,
          detail: null,
          selectedFile: null,
          diff: null,
          commitMsg: '',
          view: 'changes',
          filter: '',
          logQuery: '',
          serverRevision: null,
          updatePreview: null,
          lastUpdatedAt: null,
        });
        await get().refresh(true);
      } catch (err) {
        if (silent) {
          localStorage.removeItem(LAST_WC);
          get().closeWc();
        } else {
          fail(err);
        }
      } finally {
        set({ busy: null });
      }
    },

    closeWc: () => {
      localStorage.removeItem(LAST_WC);
      set({
        wc: null,
        status: null,
        stage: [],
        log: [],
        logHasMore: false,
        selectedRev: null,
        detail: null,
        selectedFile: null,
        diff: null,
        modal: null,
        modalDiff: null,
        serverRevision: null,
        updatePreview: null,
      });
    },

    checkout: async (url, dir, depth = 'infinity') => {
      if (!url.trim() || !dir.trim()) {
        set({ toast: { id: Date.now(), kind: 'warn', text: '仓库 URL 与检出目录都不能为空' } });
        return;
      }
      set({ busy: '正在检出工作副本' });
      try {
        const wc = await ipc.checkout(url.trim(), dir.trim(), depth);
        localStorage.setItem(LAST_WC, wc.wcRoot);
        set({
          wc,
          modal: null,
          status: null,
          stage: [],
          log: [],
          logHasMore: false,
          selectedRev: null,
          detail: null,
          selectedFile: null,
          diff: null,
          commitMsg: '',
          view: 'changes',
          serverRevision: null,
          updatePreview: null,
          lastUpdatedAt: null,
        });
        await get().refresh(true);
        ok(`已检出 ${baseName(wc.wcRoot)}`);
      } catch (err) {
        fail(err);
      } finally {
        set({ busy: null });
      }
    },

    refresh: async (silent = false) => {
      const wc = get().wc;
      if (!wc) return;
      if (!silent) set({ busy: '正在刷新' });
      try {
        const [statusResult, logResult] = await Promise.allSettled([
          ipc.status(wc.path, false),
          ipc.log(wc.path, 0, 200),
        ]);

        let nextStatus = get().status;
        if (statusResult.status === 'fulfilled') {
          nextStatus = statusResult.value;
          set({ status: nextStatus });
        } else {
          fail(statusResult.reason);
        }

        if (logResult.status === 'fulfilled') {
          set({ log: logResult.value.revisions, logHasMore: logResult.value.hasMore });
        } else {
          fail(logResult.reason);
        }

        const changes = nextStatus?.changes ?? [];
        const present = new Set(changes.map((change) => change.path));
        const stageable = new Set(
          changes
            .filter((change) => change.status !== 'C' && change.status !== '!' && !change.treeConflicted)
            .map((change) => change.path),
        );
        const selected = get().selectedFile;
        set((state) => ({
          stage: state.stage.filter((path) => stageable.has(path)),
          selectedFile: selected && present.has(selected) ? selected : null,
          diff: selected && present.has(selected) ? state.diff : null,
        }));
      } finally {
        if (!silent) set({ busy: null });
      }
    },

    loadMoreLog: async () => {
      const { wc, log, logLoading } = get();
      if (!wc || logLoading) return;
      set({ logLoading: true });
      try {
        const page = await ipc.log(wc.path, log.length, 200);
        set((state) => {
          const seen = new Set(state.log.map((revision) => revision.revision));
          const additions = page.revisions.filter((revision) => !seen.has(revision.revision));
          return { log: [...state.log, ...additions], logHasMore: page.hasMore };
        });
      } catch (err) {
        fail(err);
      } finally {
        set({ logLoading: false });
      }
    },

    setView: (view) => {
      set({ view });
      if (view === 'history' && get().selectedRev === null && get().log[0]) {
        void get().selectRev(get().log[0]!.revision);
      }
    },

    selectRev: async (rev) => {
      const wc = get().wc;
      if (!wc) return;
      set({ selectedRev: rev, detail: null });
      try {
        const detail = await ipc.revision(wc.path, rev);
        set({ detail });
      } catch (err) {
        fail(err);
      }
    },

    selectFile: async (path) => {
      const wc = get().wc;
      if (!wc) return;
      set({ selectedFile: path, diff: null, diffLoading: true });
      try {
        const diff = await ipc.diff(wc.path, path);
        set({ diff });
      } catch (err) {
        fail(err);
      } finally {
        set({ diffLoading: false });
      }
    },

    setFilter: (filter) => set({ filter }),
    setLogQuery: (logQuery) => set({ logQuery }),

    toggleStage: (path) => {
      const change = get().status?.changes.find((item) => item.path === path);
      if (!change || change.treeConflicted || change.status === 'C' || change.status === '!') {
        return;
      }
      set((state) => ({
        stage: state.stage.includes(path)
          ? state.stage.filter((item) => item !== path)
          : [...state.stage, path],
      }));
    },

    stageAll: () => {
      const changes = get().status?.changes ?? [];
      const next = changes
        .filter(
          (change) =>
            change.status !== 'C' && change.status !== '!' && !change.treeConflicted,
        )
        .map((change) => change.path);
      set({ stage: next });
    },

    unstageAll: () => set({ stage: [] }),

    setMessage: (commitMsg) => set({ commitMsg }),

    commit: async () => {
      const { wc, stage, commitMsg } = get();
      if (!wc) return;
      if (stage.length === 0) {
        set({ toast: { id: Date.now(), kind: 'warn', text: '没有待提交的文件' } });
        return;
      }
      if (!commitMsg.trim()) {
        set({ toast: { id: Date.now(), kind: 'warn', text: '提交信息不能为空' } });
        return;
      }

      set({ busy: '正在提交' });
      try {
        const result = await ipc.commit(wc.path, stage, commitMsg);
        set({ stage: [], commitMsg: '', modal: null });
        ok(`已提交 ${result.filesCommitted} 个文件 · r${result.revision}`);
        await get().refresh(true);
      } catch (err) {
        fail(err);
      } finally {
        set({ busy: null });
      }
    },

    checkUpdate: async () => {
      const wc = get().wc;
      if (!wc) return;
      set({
        modal: 'update',
        updatePreview: { loading: true, serverRevision: null, revisions: [], error: null },
      });
      try {
        const [statusResult, logResult] = await Promise.all([
          ipc.status(wc.path, true),
          ipc.log(wc.path, 0, 100),
        ]);
        const serverRevision = statusResult.serverRevision ?? wc.revision;
        const revisions = logResult.revisions
          .filter((revision) => revision.revision > wc.revision)
          .sort((a, b) => b.revision - a.revision)
          .slice(0, 20);
        set({
          serverRevision,
          updatePreview: { loading: false, serverRevision, revisions, error: null },
        });
      } catch (err) {
        const parsed = asAppError(err);
        set({
          updatePreview: {
            loading: false,
            serverRevision: null,
            revisions: [],
            error: parsed.message,
          },
        });
      }
    },

    runUpdate: async () => {
      const wc = get().wc;
      if (!wc) return;
      set({ busy: '正在更新工作副本' });
      try {
        const report = await ipc.update(wc.path);
        const touched = new Set(report.touched);
        set((state) => ({
          stage: state.stage.filter((path) => !touched.has(path)),
          modal: null,
          lastUpdatedAt: new Date().toISOString(),
          serverRevision: report.toRevision > 0 ? report.toRevision : state.serverRevision,
        }));
        await get().refresh(true);

        if (report.upToDate) {
          ok(`已是最新 · r${report.toRevision}`);
        } else {
          const files = report.updated + report.added + report.deleted;
          const text =
            report.conflicted > 0
              ? `已更新到 r${report.toRevision} · ${files} 个文件 · ${report.conflicted} 个冲突`
              : `已更新到 r${report.toRevision} · ${files} 个文件`;
          set({ toast: { id: Date.now(), kind: report.conflicted > 0 ? 'warn' : 'ok', text } });
          if (report.conflicted > 0) set({ modal: 'conflict' });
        }
      } catch (err) {
        fail(err);
      } finally {
        set({ busy: null });
      }
    },

    openModal: (name) => {
      if (name === 'update') {
        void get().checkUpdate();
        return;
      }
      set({ modal: name });
    },

    closeModal: () => set({ modal: null, modalDiff: null }),

    openDiff: async (path, rev, title) => {
      const wc = get().wc;
      if (!wc) return;
      set({
        modal: 'diff',
        modalDiff: null,
        modalDiffTitle: title ?? path,
        modalDiffLoading: true,
      });
      try {
        const diff = await ipc.diff(wc.path, path, rev);
        set({ modalDiff: diff });
      } catch (err) {
        fail(err);
      } finally {
        set({ modalDiffLoading: false });
      }
    },

    resolveConflict: async (path) => {
      const wc = get().wc;
      if (!wc) return;
      set({ busy: '正在标记冲突已解决' });
      try {
        await ipc.resolve(wc.path, path);
        await get().refresh(true);
        ok('已标记为已解决（保留当前文件内容）');
        const remaining = get().status?.changes.some((change) => change.status === 'C');
        if (!remaining) set({ modal: null });
      } catch (err) {
        fail(err);
      } finally {
        set({ busy: null });
      }
    },

    pushToast: (toast) => set({ toast: { ...toast, id: Date.now() } }),
    clearToast: () => set({ toast: null }),
  };
});
