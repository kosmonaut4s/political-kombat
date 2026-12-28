/**
 * Who is responsible for the game, one entry a line: name, street, town, e-mail. It is handed in when the game is built (the secret IMPRESSUM of the
 * repository, see DEPLOYMENT.md) and is not in the code: from there it could never be taken out again, the history of a public repository keeps everything.
 */
export const imprintLines = (raw: unknown): string[] => (typeof raw === 'string' ? raw : '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
export const IMPRINT = imprintLines(import.meta.env.VITE_IMPRINT);
/** The address of a line like "E-Mail: name@example.org", or nothing. */
export const mailIn = (line: string): string | undefined => /[^\s:<>()]+@[^\s:<>()]+\.[^\s:<>().,]+/.exec(line)?.[0];
