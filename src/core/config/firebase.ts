/**
 * Firebase project used for the template catalog (public read-only data, no SDK).
 * Fill these in from Firebase console → Project settings. Empty = use the bundled
 * src/features/templates/data/templates.json only.
 */
export const FIREBASE = {
  projectId: 'cutlytest',
  storageBucket: 'cutlytest.firebasestorage.app',
};

export const firebaseConfigured = () => !!FIREBASE.projectId;
