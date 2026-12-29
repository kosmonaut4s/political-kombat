import { describe, expect, it } from 'vitest';
import { berlinOpen, storyDone } from '@/game/modes/berlinGate';
import { STORY } from '@/game/modes/story';
import { sanitizeProgress } from '@/store/progress';

const ALL = STORY.length;

describe('the way into Berlin', () => {
  it('opens with the last of the ten chapters, not before', () => {
    expect(ALL).toBe(10);
    for (let done = 0; done < ALL; done++) { expect(storyDone(done), `${done}`).toBe(false); expect(berlinOpen(done, undefined, false), `${done}`).toBe(false); }
    expect(storyDone(ALL)).toBe(true);
    expect(berlinOpen(ALL, undefined, false)).toBe(true);
  });
  it('stays open for progress that was stored with more chapters than there are', () => {
    expect(berlinOpen(sanitizeProgress({ story: 99 }).story, undefined, false)).toBe(true);
  });
  it('is closed for whatever broken storage is read as', () => {
    for (const raw of [null, [7, 'x'], { story: '10' }, { story: -3 }, { story: NaN }]) expect(berlinOpen(sanitizeProgress(raw).story, undefined, false), JSON.stringify(raw)).toBe(false);
  });
  it('leaves the test area open to everybody, and nothing else of the city', () => {
    expect(berlinOpen(0, 'test', false)).toBe(true);
    for (const place of [undefined, '', 'Test', 'tests', 'mitte']) expect(berlinOpen(0, place, false), `${place}`).toBe(false);
  });
  it('lets the admin in without the story', () => {
    expect(berlinOpen(0, undefined, true)).toBe(true);
    expect(berlinOpen(3, 'mitte', true)).toBe(true);
  });
});
