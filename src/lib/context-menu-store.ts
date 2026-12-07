/**
 * 右键菜单的独立 store。
 *
 * 不塞进 `store.ts`：菜单坐标每动一次就 set，混进应用 store 会让整棵树跟着 re-render。
 * 也不用 Context：菜单是全局单例，Provider 只会白白多一层嵌套。
 */
import { create } from 'zustand';
import type { MenuContext } from './context-menu';

interface ContextMenuState {
  open: boolean;
  /** 已 clamp 到视口内 */
  x: number;
  y: number;
  ctx: MenuContext | null;
  openAt(x: number, y: number, ctx: MenuContext): void;
  close(): void;
}

export const useContextMenuStore = create<ContextMenuState>((set) => ({
  open: false,
  x: 0,
  y: 0,
  ctx: null,
  openAt: (x, y, ctx) => set({ open: true, x, y, ctx }),
  close: () => set({ open: false, ctx: null }),
}));
