import { create } from 'zustand';
import { type Result, type Tally, resultOf } from '@/world/guide/quarters';

/** How the districts stand. `preview`: what the admin wants to see, until the next full hour. Nothing of it is kept: the server knows it, and without the server it was only an hour. */
interface Counting { tally: Tally | null; /** the server counts */ online: boolean; preview?: Result }
export const useTally = create<Counting>()(() => ({ tally: null, online: false }));
/** Who has decided the colour that the city has now. */
export const wonBy = ({ tally, preview }: Counting): Result => (preview !== undefined ? preview : tally && resultOf(tally));
