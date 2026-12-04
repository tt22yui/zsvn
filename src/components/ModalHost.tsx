import { useApp } from '@/store';
import { CheckoutModal } from './CheckoutModal';
import { CommitModal } from './CommitModal';
import { ConflictModal } from './ConflictModal';
import { DiffModal } from './DiffModal';
import { SettingsModal } from './SettingsModal';
import { UpdateModal } from './UpdateModal';

export function ModalHost() {
  const modal = useApp((state) => state.modal);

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
