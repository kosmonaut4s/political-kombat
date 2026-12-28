/**
 * Who is responsible for the game, one entry a line: name, street, town, e-mail. It is handed in when the public page is built (the secret IMPRESSUM or
 * .github/impressum.b64, see DEPLOYMENT.md) and is not in the code: a copy of this project must not name somebody who has nothing to do with it.
 */
export const imprintLines = (raw: unknown): string[] => (typeof raw === 'string' ? raw : '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
export const IMPRINT = imprintLines(import.meta.env.VITE_IMPRINT);
/** The address of a line like "E-Mail: name@example.org", or nothing. */
export const mailIn = (line: string): string | undefined => /[^\s:<>()]+@[^\s:<>()]+\.[^\s:<>().,]+/.exec(line)?.[0];
