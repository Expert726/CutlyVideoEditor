import { newProject, useProject } from '@core/project/projectStore';
jest.mock('@core/engine/VideoEngine', () => ({ getSetting: jest.fn().mockResolvedValue(null) }));
import {
  PROMO_OUTRO_DURATION_MS,
  PROMO_OUTRO_LANDSCAPE_URI,
  PROMO_OUTRO_PORTRAIT_URI,
} from '@core/project/promoOutro';

const sourceClip = {
  kind: 'video' as const,
  uri: 'file:///video.mp4',
  startMs: 0,
  endMs: 5000,
  sourceDurationMs: 5000,
};

beforeEach(() => useProject.getState().reset());

test('new portrait projects append the portrait outro image after imported media', () => {
  useProject.getState().addClips([sourceClip]);

  const { project } = useProject.getState();
  const outro = project.tracks.video.at(-1);

  expect(outro).toMatchObject({
    kind: 'image',
    uri: PROMO_OUTRO_PORTRAIT_URI,
    startMs: 0,
    endMs: PROMO_OUTRO_DURATION_MS,
    animation: { in: { id: 'fade', durationMs: 650 } },
  });
  expect(outro?.endMs).toBe(1000);
  expect(project.tracks.text).toHaveLength(0);
});

test('deleting the outro clip removes only the outro image', () => {
  useProject.getState().addClips([sourceClip]);
  const { project } = useProject.getState();
  const outro = project.tracks.video.at(-1)!;

  useProject.getState().select({ kind: 'clip', id: outro.id });
  useProject.getState().deleteSelection();
  expect(useProject.getState().project.tracks.video.some((clip) => clip.id === outro.id)).toBe(false);
});

test('adding more media inserts it before the outro image', () => {
  useProject.getState().addClips([sourceClip]);
  useProject.getState().addClips([{ ...sourceClip, uri: 'file:///second.mp4' }]);

  const { project } = useProject.getState();
  const outro = project.tracks.video.at(-1)!;

  expect(project.tracks.video.map((clip) => clip.uri)).toEqual([
    'file:///video.mp4',
    'file:///second.mp4',
    PROMO_OUTRO_PORTRAIT_URI,
  ]);
  expect(outro.endMs).toBe(PROMO_OUTRO_DURATION_MS);
});

test('opening an existing empty project does not add an outro automatically', () => {
  useProject.getState().setProject(newProject());
  useProject.getState().addClips([sourceClip]);

  const { project } = useProject.getState();
  expect(project.tracks.video).toHaveLength(1);
  expect(project.tracks.text).toHaveLength(0);
});

test('landscape projects use the landscape outro image', () => {
  const project = newProject();
  project.ratio = '16:9';
  project.tracks.video = [{ ...sourceClip, id: 'template-clip' }];
  useProject.getState().setProject(project, true);

  const created = useProject.getState().project;
  expect(created.tracks.video.at(-1)?.uri).toBe(PROMO_OUTRO_LANDSCAPE_URI);
  expect(created.tracks.text).toHaveLength(0);
});
