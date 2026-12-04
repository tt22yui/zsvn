import type { WcInfo } from './types';

export function baseName(path: string): string {
  const normalized = path.replace(/\\/g, '/').replace(/\/+$/, '');
  const parts = normalized.split('/').filter(Boolean);
  return parts.length > 0 ? (parts[parts.length - 1] as string) : normalized;
}

export function branchLabel(wc: WcInfo | null): string {
  if (!wc) return '';
  if (wc.branchDir) {
    return wc.branchDir.replace(/^(branches|tags)\//, '');
  }
  return baseName(wc.wcRoot);
}

/** 仓库绝对路径 → 工作副本相对路径（历史详情 / diff 用）。 */
export function toWcPath(repoPath: string, branchDir: string | null): string {
  const full = repoPath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!branchDir) return full;
  const dir = branchDir.replace(/^\/+|\/+$/g, '');
  if (full === dir) return '';
  if (full.startsWith(`${dir}/`)) {
    return full.slice(dir.length + 1);
  }
  return full;
}

export function statusTone(status: string): string {
  switch (status) {
    case 'M':
      return 'st-m';
    case 'A':
      return 'st-a';
    case 'D':
    case '!':
      return 'st-d';
    case 'C':
      return 'st-c';
    case 'L':
      return 'st-l';
    case '?':
      return 'st-q';
    default:
      return 'st-q';
  }
}

export function fileKind(path: string): string {
  const name = baseName(path).toLowerCase();
  if (name.endsWith('.ts') || name.endsWith('.tsx') || name.endsWith('.js') || name.endsWith('.jsx')) {
    return 'ts';
  }
  if (name.endsWith('.css') || name.endsWith('.scss') || name.endsWith('.less')) return 'css';
  if (name.endsWith('.md') || name.endsWith('.txt')) return 'md';
  if (name.endsWith('.svg') || name.endsWith('.png') || name.endsWith('.jpg') || name.endsWith('.jpeg')) {
    return 'img';
  }
  return 'file';
}

export function statusLabel(status: string): string {
  switch (status) {
    case '?':
      return '新文件';
    case 'C':
      return '冲突';
    case '!':
      return '缺失';
    case 'D':
      return '已删除';
    case 'A':
      return '已登记';
    default:
      return '';
  }
}

function parseDate(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const normalized = iso.replace(/(\.\d{3})\d+/, '$1');
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function relTime(iso: string | null | undefined): string {
  const date = parseDate(iso);
  if (!date) return '';
  const diff = Date.now() - date.getTime();
  if (diff < 0) return '刚刚';
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return '刚刚';
  if (minutes < 60) return `${minutes} 分钟前`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} 小时前`;
  if (hours < 48) return '昨天';
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  if (date.getFullYear() === new Date().getFullYear()) {
    return `${month}-${day}`;
  }
  return `${date.getFullYear()}-${month}-${day}`;
}

export function fullTime(iso: string | null | undefined): string {
  const date = parseDate(iso);
  if (!date) return '';
  return date.toLocaleString('zh-CN', { hour12: false });
}

export function shortName(path: string): string {
  return baseName(path);
}
