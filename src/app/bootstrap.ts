import { setAlwaysOfflineTemplates } from '@core/templates/installed';
import { BUILT_IN_TEMPLATES } from '@features/templates';

/**
 * Wires features into core at startup (dependency inversion): core defines the hook, the app
 * plugs a feature in. Keeps core and features free of imports on each other.
 */
export function bootstrap() {
  setAlwaysOfflineTemplates(() => BUILT_IN_TEMPLATES.map((t) => t.id));
}
