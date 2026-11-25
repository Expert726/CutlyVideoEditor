import { create } from 'zustand';
import { getSetting, setSetting } from '@core/engine/VideoEngine';

/**
 * Designer mode: shows template-making tools in the Editor (Make slot, Editable text, Save as
 * template). Revealed by tapping the Me title 7 times; saved in settings.json.
 */
interface DesignerState {
  enabled: boolean;
  revealed: boolean;
  setEnabled: (v: boolean) => void;
  reveal: () => void;
}

export const useDesigner = create<DesignerState>((set) => ({
  enabled: false,
  revealed: false,
  setEnabled: (enabled) => {
    set({ enabled, revealed: true });
    setSetting('designerMode', enabled ? '1' : '0');
  },
  reveal: () => set({ revealed: true }),
}));

getSetting('designerMode').then((v) => v === '1' && useDesigner.setState({ enabled: true, revealed: true }));
