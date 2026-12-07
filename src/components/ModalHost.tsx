import { useApp } from '@/store';
import type { ModalName } from '@/lib/types';
import { CheckoutModal } from './CheckoutModal';
import { CommitModal } from './CommitModal';
import { ConflictModal } from './ConflictModal';
import { DiffModal } from './DiffModal';
import { SettingsModal } from './SettingsModal';
import { UpdateModal } from './UpdateModal';

/** 弹窗层（G 区）。外面这层 div 不参与布局：`.backdrop` 仍是绝对定位到 `.app`。 */
export function ModalHost() {
  const modal = useApp((state) => state.modal);
  if (!modal) return null;

  return <div data-region="G">{renderModal(modal)}</div>;
}

function renderModal(modal: Exclude<ModalName, null>) {
  switch (modal) {
    case 'checkout':
      return <CheckoutModal />;
    case 'update':
      return <UpdateModal />;
    case 'commit':
      return <CommitModal />;
    case 'settings':
      return <SettingsModal />;
    case 'diff':
      return <DiffModal />;
    case 'conflict':
      return <ConflictModal />;
    default:
      return null;
  }
}
