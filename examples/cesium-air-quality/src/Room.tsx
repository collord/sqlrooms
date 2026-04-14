/**
 * Top-level Room component.
 *
 * Mounts the room shell, the layout composer (which renders the sidebar
 * panels + main view from the store config), and the SQL editor modal
 * for power users. Calls `room.initialize()` on mount so every slice's
 * initializer runs (data seeding, view creation, mosaic connector setup).
 */

import {useEffect} from 'react';
import {RoomShell} from '@sqlrooms/room-shell';
import {SqlEditorModal} from '@sqlrooms/sql-editor';
import {ThemeSwitch, useDisclosure} from '@sqlrooms/ui';
import {TerminalIcon} from 'lucide-react';
import {roomStore} from './store';

export const Room = () => {
  const sqlEditorDisclosure = useDisclosure();

  useEffect(() => {
    roomStore.getState().initialize?.();
  }, []);

  return (
    <RoomShell className="h-screen" roomStore={roomStore}>
      <RoomShell.Sidebar>
        <RoomShell.SidebarButton
          title="SQL Editor"
          onClick={sqlEditorDisclosure.onToggle}
          isSelected={false}
          icon={TerminalIcon}
        />
        <ThemeSwitch />
      </RoomShell.Sidebar>
      <RoomShell.LayoutComposer />
      <RoomShell.LoadingProgress />
      <SqlEditorModal
        isOpen={sqlEditorDisclosure.isOpen}
        onClose={sqlEditorDisclosure.onClose}
      />
    </RoomShell>
  );
};
