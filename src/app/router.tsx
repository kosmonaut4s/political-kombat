import { createHashRouter, createMemoryRouter, Navigate, replace, type RouteObject, useRouteError, type LoaderFunctionArgs } from 'react-router';
import { ArenaSelect } from '@/screens/ArenaSelect';
import { CharacterSelect } from '@/screens/CharacterSelect';
import { CreditsScreen } from '@/screens/CreditsScreen';
import { NewsScreen } from '@/screens/NewsScreen';
import { FightScreen } from '@/screens/FightScreen';
import { MainMenu } from '@/screens/MainMenu';
import { ModeScreen } from '@/screens/ModeScreen';
import { OnlineScreen } from '@/screens/OnlineScreen';
import { PlanScreen } from '@/screens/PlanScreen';
import { ProfileScreen } from '@/screens/ProfileScreen';
import { SettingsScreen } from '@/screens/SettingsScreen';
import { StoryScreen } from '@/screens/StoryScreen';
import { TitleScreen } from '@/screens/TitleScreen';
import { OfficeScreen } from '@/screens/OfficeScreen';
import { FeedbackScreen } from '@/screens/FeedbackScreen';
import { AdminScreen } from '@/screens/AdminScreen';
import { berlinOpen } from '@/game/modes/berlinGate';
import { useProgress } from '@/store/progress';
import { fetchConfig } from '@/services/feedback';
import { maybeAdmin } from './admin';
import { App } from './App';
import { isEmbedded } from './platform';
import { useT } from '@/hooks/useT';

function Crash() {
  const e = useRouteError(), t = useT();
  return (
    <div className="grid h-full place-items-center p-6"><div className="sheet max-w-lg p-6"><h1 className="title text-3xl">{t('Die Sitzung wurde unterbrochen')}</h1><p className="mt-3 leading-relaxed text-paper/85">{e instanceof Error ? e.message : t('Unbekannter Fehler')}</p><button type="button" className="btn btn-red mt-5" onClick={() => location.reload()}>{t('Neu laden')}</button></div></div>
  );
}

const LOADING = <div className="absolute inset-0 grid place-items-center bg-ink"><span className="label">…</span></div>;

const gate = async ({ params }: LoaderFunctionArgs) => (berlinOpen(useProgress.getState().story, params.place, maybeAdmin()) || await berlinFree() ? null : replace('/story?berlin'));

const routes: RouteObject[] = [{
  element: <App />, errorElement: <Crash />,
  children: [
    { path: '/', element: <TitleScreen /> },
    { path: '/menue', element: <MainMenu /> },
    { path: '/kampf', element: <ModeScreen /> },
    { path: '/auswahl', element: <CharacterSelect key="pick" /> },
    { path: '/kandidaten', element: <CharacterSelect key="browse" browse /> },
    { path: '/ort', element: <ArenaSelect key="pick" /> },
    { path: '/orte', element: <ArenaSelect key="browse" browse /> },
    { path: '/plan', element: <PlanScreen /> },
    { path: '/live', element: <FightScreen /> },
    { path: '/story', element: <StoryScreen /> },
    { path: '/story/figur', hydrateFallbackElement: LOADING, lazy: async () => ({ Component: (await import('@/screens/StoryEditor')).StoryEditor }) },
    { path: '/online', element: <OnlineScreen /> },
    // who one is and how far one has come, in front of the city and behind the same gate
    { path: '/lobby', hydrateFallbackElement: LOADING, loader: gate, lazy: async () => ({ Component: (await import('@/screens/LobbyScreen')).LobbyScreen }) },
    // Berlin opens with the end of the story. Until then its address leads to the chapters, which say why, and the address does not stay behind for Back to fall into again. A login is taken at its word here: it only leads into the city, the cheats ask the server.
    { path: '/berlin/:place?', hydrateFallbackElement: LOADING, loader: gate, lazy: async () => ({ Component: (await import('@/screens/WorldScreen')).WorldScreen }) },
    // the rocket between PixelMine and Berlin; the city behind it keeps its gate
    { path: '/flug/:way', hydrateFallbackElement: <div className="absolute inset-0 bg-[#ccf2ff]" />, lazy: async () => ({ Component: (await import('@/screens/FlightScreen')).FlightScreen }) },
    { path: '/einstellungen', element: <SettingsScreen /> },
    { path: '/profil', element: <ProfileScreen /> },
    { path: '/impressum', element: <CreditsScreen /> },
    { path: '/neues', element: <NewsScreen /> },
    { path: '/amt', element: <OfficeScreen /> },
    { path: '/feedback', element: <FeedbackScreen /> },
    { path: '/admin', element: <AdminScreen /> },
    // the building site: only while developing. The second address always leads to where something is being built at the moment
    ...(import.meta.env.DEV ? [
      { path: '/baustelle', hydrateFallbackElement: LOADING, lazy: async () => ({ Component: (await import('@/components/site/SiteScreen')).SiteScreen }) },
      { path: '/baustelle/jetzt', hydrateFallbackElement: LOADING, loader: async () => replace(await (await import('@/store/site')).toSite()) },
    ] : []),
    { path: '*', element: <Navigate to="/" replace /> },
  ],
}];

/** Whether the admin has opened Berlin for everybody. A server that says nothing keeps nobody waiting for long, and the rule of the story holds. */
const berlinFree = async (): Promise<boolean> => !!(await Promise.race([fetchConfig(), new Promise<null>((no) => { setTimeout(() => no(null), 4000); })]))?.berlinFree;

/** Hash addresses work on every static host; embedded pages keep their address untouched. */
export const router = isEmbedded() ? createMemoryRouter(routes) : createHashRouter(routes);
