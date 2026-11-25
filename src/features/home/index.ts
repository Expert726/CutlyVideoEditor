// Public API of the home feature. Home tab: start a project, recent drafts, all drafts.
// Only src/app imports this; other features never do (see docs/ARCHITECTURE.md).

export { default as HomeScreen } from './screens/HomeScreen';
export { default as DraftsScreen } from './screens/DraftsScreen';
