import { STORY } from './story';

/** The case is solved: every chapter of the story is done. */
export const storyDone = (chapters: number): boolean => chapters >= STORY.length;

/**
 * Berlin opens with the end of the story. The plain test area stays open to everybody, and the admin gets into the city by link
 * without playing ten chapters first.
 */
export const berlinOpen = (chapters: number, place: string | undefined, admin: boolean): boolean => storyDone(chapters) || place === 'test' || admin;
