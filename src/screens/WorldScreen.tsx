import { type CSSProperties, lazy, type PointerEvent, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { useAdmin } from '@/app/admin';
import { exposeWorld } from '@/app/debug';
import { useDevice } from '@/app/device';
import { cinematics } from '@/app/liveMenu';
import { enableMenuNav } from '@/app/menuNav';
import { getRenderer, showStage } from '@/app/stage';
import { Office, type Tab } from '@/components/office/Office';
import { MissionChip, NEAR, PersonChip } from '@/components/office/MissionChip';
import { addPoint } from '@/components/office/MissionForm';
import { PersonCard } from '@/components/office/PersonCard';
import { RocketBoard } from '@/components/world-guide/RocketBoard';
import type { City } from '@/components/office/desk';
import { CheatPanel } from '@/components/cheats/CheatPanel';
import { HeroDialog, HeroFace } from '@/components/heroes/HeroPick';
import { Icon } from '@/components/ui/Icons';
import { Descent } from '@/components/world/Descent';
import { LEAST, LoadingMap, SETTLED } from '@/components/world/LoadingMap';
import '@/components/world/map.css';
import { MiniMap } from '@/components/world/MiniMap';
import { Unlocks } from '@/components/world/Unlocks';
import { WorldMap } from '@/components/world/WorldMap';
import type { Visit } from '@/components/world-places/IdeaBox';
import { PlaceCard } from '@/components/world-places/PlaceCard';
import { WORLD_TABS, WorldCheats } from '@/components/world-cheats/WorldCheats';
import { EnergyChip } from '@/components/world-guide/EnergyChip';
import { FestChip } from '@/components/world-guide/FestChip';
import { NewsChip } from '@/components/world-guide/NewsChip';
import { OfficeChip } from '@/components/world-guide/OfficeChip';
import { NaviChip, useNavi } from '@/components/world-guide/NaviChip';
import { type PortAct, PortCard } from '@/components/world-guide/PortCard';
import { ScoutHud } from '@/components/world-guide/ScoutHud';
import { WorkerCard } from '@/components/world-guide/WorkerCard';
import { FileCard, GuideCard, JobChip, type Way, WayChip } from '@/components/world-guide/GuideCard';
import { LobbyChip, useLobby } from '@/components/world-guide/Lobby';
import { PollChip, usePoll } from '@/components/world-guide/Poll';
import { Hours } from '@/components/world-guide/Hours';
import { Speech } from '@/components/world-guide/Speech';
import { CountChip, useCount } from '@/components/world-guide/Tally';
import { useLage } from '@/components/world-guide/useLage';
import { TaleCard, TaleChip, type Told, useTale } from '@/components/world-guide/Tale';
import { FilmWait } from '@/components/FilmFrame';
import { CityFilmView } from '@/components/world-cinema/CityFilmView';
import { type Challenge, StreetFightScreen } from '@/components/world-fight/StreetFightScreen';
import { audio } from '@/game/audio/AudioManager';
import { STREET } from '@/game/audio/voice';
import { getCharacter, hudName } from '@/game/characters/roster';
import { buildFighterDef } from '@/game/characters/derive';
import { avatarConfig, space, STORY_HERO, STREET_FOE, type StoryAvatar } from '@/game/characters/storyAvatar';
import { styled } from '@/game/characters/styles';
import type { FighterDef } from '@/game/combat/types';
import { type Action, keyName, padName } from '@/game/input/actions';
import type { CharacterConfig } from '@/game/characters/types';
import { fetchAhead } from '@/game/engine/assets';
import type { GameRenderer } from '@/game/rendering/GameRenderer';
import { Modal } from '@/components/ui/Modal';
import { useBack } from '@/hooks/useBack';
import { SettingsPanel } from './SettingsScreen';
import { useMusic } from '@/hooks/useMusic';
import { useT } from '@/hooks/useT';
import { tr } from '@/i18n';
import { inform } from '@/services/announcer';
import { portraitUrl } from '@/services/media';
import { type Cheats, useCheats } from '@/store/cheats';
import { newsOf, useDiary } from '@/store/diary';
import { claim, hearMission, owns, pay, refresh, running, shareOut, startJob, useEconomy } from '@/store/economy';
import { effort, ENERGY, minutesTo, useEnergy } from '@/store/energy';
import { useGuide } from '@/store/guide';
import { deedNow, discover, jobsNow, lockNow, reachNow, useReach } from '@/store/reach';
import { STORY_PICK } from '@/store/run';
import { keepPlace, lastPlace, sanitizePlace } from '@/store/place';
import { lightDue, lightUp, mineNow, share, takeLight, useLife, useMine } from '@/store/life';
import { useScenes } from '@/store/scenes';
import { useSettings } from '@/store/settings';
import { useProfile } from '@/store/profile';
import { useStoryAvatar } from '@/store/storyAvatar';
import { useStyle } from '@/store/style';
import { useThings } from '@/store/things';
import type { Emote } from '@/world/actor/wear';
import { useTally } from '@/store/tally';
import { useWallet } from '@/store/wallet';
import type { CityScene } from '@/world/cinema/CityFilm';
import { ARRIVAL, ARRIVAL_SPOT, AWAKENING, AWAKENING_SPOT, arenaFilm, FINALE, FINALE_SPOT, meeting, SIGHTS, triumph } from '@/world/cinema/scenes';
import { BREAKS, newsFilm, standBefore } from '@/world/cinema/news';
import { AGREED, DEAL } from '@/world/cinema/deal';
import { appointment, OFFICE_CUES } from '@/world/cinema/office';
import { ARRIVING, LAUNCHING, LEAVES as LEFT, PORT_SPOT } from '@/world/cinema/rocket';
import { useRocket } from '@/store/rocket';
import { type End, endOf } from '@/world/rocket/links';
import { AXIS, comeHome, depart, EXIT, FUEL, LIFT, next, PAD, type Part, PARTS, TOWER, turnBack } from '@/world/rocket/plan';
import { RocketSite } from '@/world/view/RocketSite';
import { HOLE } from '@/world/cinema/hole';
import { lageFilm } from '@/world/cinema/lage';
import { NIGHT } from '@/world/cinema/night';
import { VOTE } from '@/world/cinema/vote';
import { ARENAS } from '@/world/city/arenas';
import { ALIVE, type District, DISTRICTS, lightKey, type Lit, MORE, ownLife, PREVIEW, roundOf, type Walked } from '@/world/city/life';
import { liftAt, ROOFS, upstairs } from '@/world/city/roofs';
import { terraceLift } from '@/world/city/terrace';
import { BOARDS, CITY_START } from '@/world/city/places';
import type { Thing } from '@/world/core/chunk';
import { BrawlBar } from '@/components/world-fight/BrawlBar';
import { Brawl } from '@/world/fight/Brawl';
import { Encounters } from '@/world/fight/Encounters';
import { CALM_TEXT, PARTNER, type Passer, type Rival, RIVALS } from '@/world/fight/rivalList';
import { Guests } from '@/world/fight/Guests';
import { Rivals } from '@/world/fight/Rivals';
import { rivalPlayer } from '@/world/fight/passerby';
import { arenaPasser, opponentOf } from '@/store/arenaWins';
import { arenaAt, arenaSpot } from '@/world/fight/arenaSpot';
import { findSpot, nearMemorial, type Spot } from '@/world/fight/spot';
import { WorldTouch } from '@/components/touch/WorldTouch';
import { LifeChip } from '@/components/world-life/LifeChip';
import { EmoteBar } from '@/components/world/EmoteBar';
import { ControlTips, KeyList } from '@/components/world/ControlTips';
import { Dials, RIDE_NAMES, useRiding } from '@/components/world/Dials';
import { dayOf } from '@/world/guide/bulletin';
import { AREAS, idOf } from '@/world/guide/door';
import { ALL, POSTERS } from '@/world/guide/posters';
import { FILES, nextFile, nextPlace, nextRival, PRICE, type SecretFile } from '@/world/guide/guide';
import { CABINET, OFFICE, START as TALE_START, SWITCH } from '@/world/guide/tale';
import { type Duty, dutyOf, goalOf } from '@/world/guide/duties';
import { EGGS } from '@/world/guide/eggs';
import { WHO } from '@/world/guide/deal';
import { Hours as Consult, TRACK as HOLD } from '@/world/guide/hours';
import { Duel, TRACK } from '@/world/guide/speech';
import { FEST_TEXTS, type Kind, PLACES as FESTS } from '@/world/guide/fests';
import { AIR, type Deed, type Flash } from '@/world/guide/headlines';
import type { Result } from '@/world/guide/quarters';
import { RESULTS, resultOf } from '@/world/guide/vote';
import { lockOf, STEPS } from '@/world/guide/ladder';
import { front, LAWN, lawnAt, OFFICES, SIZES, upTo } from '@/world/guide/office';
import { inStreet, JOB_KINDS, type JobKind, JOBS, type Plan, plan, RIDDLES } from '@/world/guide/jobs';
import { cityUrl, type Say } from '@/world/online/cityNet';
import { Others } from '@/world/online/Others';
import { ClockShow } from '@/world/view/ClockShow';
import { KerbLine } from '@/world/view/KerbLine';
import { AGAIN, FINALE as WHOLE, LightRun } from '@/world/view/LightRun';
import { LightWalk } from '@/world/view/LightWalk';
import { openSpots, Repairs } from '@/world/view/Repairs';
import type { RoofGuest } from '@/world/people/roofGuests';
import { DealShow } from '@/world/view/DealShow';
import { HoursShow } from '@/world/view/HoursShow';
import { LageShow } from '@/world/view/LageShow';
import { PosterShow } from '@/world/view/PosterShow';
import { DoorShow } from '@/world/view/DoorShow';
import { NightShow } from '@/world/view/NightShow';
import { SpeechShow } from '@/world/view/SpeechShow';
import { OfficeShow } from '@/world/view/OfficeShow';
import { Desks } from '@/world/view/Desks';
import { Duties } from '@/world/view/Duties';
import { calm } from '@/world/fight/passerby';
import { Eggs } from '@/world/view/Eggs';
import { Fest } from '@/world/view/Fest';
import { Newsdesk } from '@/world/view/Newsdesk';
import { Errand } from '@/world/view/Errand';
import { Moods } from '@/world/view/Moods';
import { MOODS, readMoods } from '@/services/places';
import { Atlas } from '@/world/plan/Atlas';
import { type Located, locate } from '@/world/plan/locate';
import { MARKS } from '@/world/plan/marks';
import { linesOf, offerAt } from '@/world/under/area';
import { ARRIVES, clubOffer, LEAVES, PARTY } from '@/world/under/club';
import { DOORS } from '@/world/under/doors';
import { station } from '@/world/under/net';
import type { Phase } from '@/world/guide/Taxi';
import { PORTS } from '@/world/guide/dronePorts';
import { NOTES, noteOf } from '@/world/guide/droneTexts';
import { Scout } from '@/world/guide/Scout';
import { sight } from '@/world/guide/drones';
import type { Trade, Worker } from '@/world/guide/workers';
import { SIZE, watchRobot } from '@/world/guide/workerLens';
import { CREW } from '@/world/guide/workerTexts';
import { CAST } from '@/world/people/cast';
import { counter, DISHES, FOOD, TASTES } from '@/world/play/food';
import { isHull, isShut, isSky, type KerbRide } from '@/world/play/seat';
import type { Robot } from '@/world/view/city/LifeRobots';
import type { Near, WorldSession } from '@/world/WorldSession';

const KEYS = {
  keyboard: [['W A S D', 'Gehen'], ['Maus', 'Umsehen'], ['Mausrad drücken', 'Mauszeiger frei'], ['Umschalt', 'Rennen'], ['Leertaste', 'Springen'], ['F / Klick', 'Schlagen'], ['J K U I', 'Kombos'], ['L', 'Blocken'], ['V', 'Perspektive'], ['M', 'Stadt von oben'], ['P', 'Karte'], ['B', 'Ort bewerten'], ['N', 'Bürgeramt'], ['X', 'Spieler melden'], ['Esc', 'Menü']],
  gamepad: [['L', 'Gehen'], ['R', 'Umsehen'], ['RT', 'Rennen'], ['A / ✕', 'Springen'], ['B / ○', 'Schlagen'], ['X Y A B', 'Kombos'], ['RT', 'Blocken'], ['Y / △', 'Perspektive'], ['View / Share', 'Stadt von oben'], ['Start', 'Menü']],
} as const;
/** what the buttons of a fight are called */
const FIGHT = { keyboard: (a: Action) => useSettings.getState().controls.keys[0][a].slice(0, 1).map(keyName), gamepad: (a: Action) => useSettings.getState().controls.pad[a].slice(0, 1).map((b) => padName(b).split(' ')[0]) } as const;
/** With few pictures a second it has driven or flown on since the button was drawn: what that has named comes, and nothing else. */
const named = <T extends { kind: string }>(o: T, now: T | null): T => (now?.kind === o.kind ? now : o);
/** those of a fight are the ones the player has chosen */
const mine = (device: keyof typeof FIGHT, k: readonly [string, string]): readonly [string, string] => { const of = k[1] === 'Kombos' ? (['lp', 'hp', 'lk', 'hk'] as const) : k[1] === 'Blocken' ? (['block'] as const) : null; return of ? [of.flatMap((a) => FIGHT[device](a)).join(' '), k[1]] : k; };
/** The building site is only there while developing; a published build has nothing of it. */
const DevSite = import.meta.env.DEV ? { Chip: lazy(async () => ({ default: (await import('@/components/site/Site')).SiteChip })), Board: lazy(async () => ({ default: (await import('@/components/site/Site')).SiteBoard })), Places: lazy(async () => ({ default: (await import('@/components/site/Site')).SitePlaces })) } : null;
/** instead of jumping, for whoever flies */
const FLY = { keyboard: [['Leertaste', 'Steigen'], ['C', 'Sinken']], gamepad: [['A / ✕', 'Steigen'], ['B / ○', 'Sinken']] } as const;
/** two buttons fit next to each other on a phone that is held upright */
const THUMB = { fontSize: 'clamp(0.95rem, 3.6vw, 1.28rem)' };
/** Metres within which somebody can be challenged, how far in front of the player whoever is called stands and how near they may be, and how far above the ground nobody is spoken to any more. */
const DRIVING = 'Gas geben, lenken, bremsen: Mit Springen driftest Du, mit Rennen zündet der Turbo.';
const HIDDEN = 'Du hast das Abstellgleis gefunden. Kein Plan kennt es, und das soll so bleiben.', FLYING = 'Mit Springen steigst Du, mit C oder B sinkst Du. Wer oben aussteigt, schwebt sanft zu Boden.', AFLOAT = 'Leinen los: Ein Boot dreht langsam und bremst noch langsamer. Aussteigen kannst Du nur am Ufer.', RAILS = 'Gas geben und bremsen, gelenkt wird von den Schienen. Mit Springen klingelst Du. Zu lange stehen geht nicht: Der Fahrplan fährt weiter.', NO_BANK = 'Hier ist kein Ufer, an dem Du stehen kannst. Fahr näher an die Mauer.';
/** What drivers say who have to get out. */
const BYES = ['„Nehmen Sie ihn! Der ist eh vom Steuerzahler.“', '„Endlich Feierabend. Der Schlüssel steckt im Haushaltsloch.“', '„Ich wollte sowieso auf den Nahverkehr warten. Seit März.“', '„Bitte volltanken. Mit Versprechen läuft er nicht.“', '„Das melde ich! Formular 27b, dreifach.“', '„Enteignung? Na gut, aber mit Quittung.“'];
/** Metres to something that can be used, and what is said there. */
const GRAB = 1.5, SEATS: Readonly<Record<KerbRide | 'bench', string>> = { bench: 'Hinsetzen', scooter: 'Auf den E-Scooter steigen', bike: 'Aufs E-Bike steigen', moto: 'Aufs Motorrad steigen', hover: 'Aufs Schwebebike steigen' };
const TALK = 3, HELPER = 2, /** to a robot that works, from its middle */ WORKER = 2.6, BOARD = 4.6, FILE = 1.9, FRONT = 2.2, ROOM = 2, ABOVE = 2, /** from which on somebody else’s repair is light for whoever stands there, too */ BESIDE = 60;
/** The direction of a fight in which the nearest famous place is behind it. */
const scenic = (x: number, z: number) => { const far = (m: { x: number; z: number }) => Math.hypot(m.x - x, m.z - z), m = MARKS.filter((e) => !e.calm).reduce((a, b) => (far(b) < far(a) ? b : a)); return Math.atan2(x - m.x, z - m.z); };

/** On a small phone or one held upright only the short form is seen; whoever listens hears all of it. */
const Short = ({ full, short }: { full: string; short: string }) => <span className="short" data-short={short}><span>{full}</span></span>;
/** What becomes of a question for a fight. */
const SAID: Record<Say, string> = {
  ask: '{name} fordert Dich heraus! Nimm an oder geh einfach weiter.', no: '{name} kann gerade nicht.', gone: '{name} ist nicht mehr nah genug.',
  version: 'Ihr spielt verschiedene Versionen. Bitte beide neu laden.', wait: 'Du hast gerade erst gefragt. Warte einen Moment.',
};
/** Whoever wants calm pictures gets no films, as in the story. */
/** How much of the width on the left and of the height at the top a card on the side leaves free. */
const besideCard = (): readonly [number, number] => { const r = document.querySelector('[data-testid=worker] > section, [data-testid=guide] > section, [data-testid=port] > section')?.getBoundingClientRect(), { innerWidth: w, innerHeight: h } = window; return !r ? [w > h ? 0.68 : 1, w > h ? 1 : 0.5] : r.left > w * 0.25 ? [r.left / w, 1] : [1, Math.max(0.3, r.top / h)]; };
const filmed = () => cinematics.allowed && !useSettings.getState().graphics.reducedMotion;
/** What is said to somebody who has not enough strength for a fight. */
const tired = (much: number): string => tr('Zu wenig Energie. Warte {n} Minuten, oder lade bei einem Roboter auf.', { n: minutesTo(useEnergy.getState(), much, Date.now()) });
/** What is said where something is not open yet. */
const barred = (at: number): string => tr('Noch verschlossen. Ab {n} % Stadtfortschritt geht es hier los, Du hast {m} %.', { n: at, m: reachNow().percent });
/** Gestures that are worth a headline. */
const MOVES: Readonly<Record<string, Deed>> = { winken: 'wave', lachen: 'laugh', tanzen: 'dance', muskeln: 'muscles' };
const NO_ROOM = 'Hier ist kein Platz für einen Kampf. Ein paar Schritte weiter geht es.';
/** What all of this is about, said once after the arrival. */
const GOAL = 'Fünfzehn Gegner stehen in der Stadt. Wer alle besiegt, hat das letzte Wort. Die kleinen Roboter kennen den Weg.';

/** The upgrade for the taxi. It is the passenger's computer that flies it and tells the others where it is, so everybody sees the same flight. */
const QUICK = 1.25;
/** Seconds after which the place where somebody is gets put down again. */
const KEEPS = 3, /** and after which it is asked whether that is a place they have not been to */ LOOKS = 0.5;

/** Berlin, and under /berlin/test the plain area on which the engine is tried. */
export function WorldScreen() {
  const go = useNavigate(), test = useParams().place === 'test', t = useT(), device = useDevice((s) => s.device), showFps = useSettings((s) => s.graphics.showFps);
  const area = useRef<HTMLDivElement>(null), fps = useRef<HTMLDivElement>(null), world = useRef<WorldSession | null>(null);
  const [ready, setReady] = useState<WorldSession | null>(null), [error, setError] = useState<string | null>(null), [thing, setThing] = useState<Thing | Near | null>(null), [read, setRead] = useState<Thing | null>(null), reading = useRef(false);
  const drives = useRiding(ready);
  /** the wait in front of Berlin: how many of its first two STEPS are there, how much of the rest, and whether it has given way to the world */
  const [built, setBuilt] = useState(0), loaded = useRef(0), /** everybody is here as well, and the map above may go */ [full, setFull] = useState(false), [landed, setLanded] = useState(false), /** it comes once more for another graphics level: how often it has, and where one stands */ [round, setRound] = useState<{ n: number; x: number; z: number } | null>(null);
  /** `maps`: there are some here; `atlas`: and they are ready */
  const [maps, setMaps] = useState(false), [atlas, setAtlas] = useState<Atlas | null>(null), [open, setOpen] = useState(false), [above, setAbove] = useState(false), [where, setWhere] = useState<string | null>(null);
  const admin = useAdmin(), flies = useCheats((s) => s.fly) && admin, panel = useCheats((s) => s.open), [note, setNote] = useState<string | null>(null), [news, setNews] = useState<Flash | null>(null);
  const beaten = useScenes((s) => s.beaten.length);
  const credits = useWallet((s) => s.credits), meets = useRef<Encounters | null>(null), /** something lies over the world */ covered = useRef(false);
  const [others, setOthers] = useState<Others | null>(null), [online, setOnline] = useState<number | null>(null), [shard, setShard] = useState<string | null>(null);
  const together = useSettings((s) => s.game.online);
  const [rivals, setRivals] = useState<Rivals | null>(null), [duel, setDuel] = useState<Challenge | null>(null);
  /** a robot listens, a secret file is open, or the story of the light is told; and where a robot leads to */
  const [talk, setTalk] = useState<{ who: Robot } | { worker: Worker } | { port: number } | { file: SecretFile; win: number | string } | { told: Told } | { speech: Duel; prize: string | null } | { hours: Consult; prize: string | null } | null>(null), story = useRef<ReturnType<typeof useTale> | null>(null), [way, setWay] = useState<{ name: string; x: number; z: number } | null>(null), [errand, setErrand] = useState<Errand | null>(null), task = useRef<Errand | null>(null), hire = useRef<(kind: JobKind) => void>(() => undefined), desks = useRef<Desks | null>(null), talks = useRef<DealShow | null>(null), speaks = useRef<SpeechShow | null>(null), serves = useRef<HoursShow | null>(null), nights = useRef<NightShow | null>(null), waitUp = useRef(() => {}), lages = useRef<LageShow | null>(null), boards = useRef<PosterShow | null>(null), seeLage = useRef(() => {}), papers = useRef(() => {}), signs = useRef<(who: number) => void>(() => undefined), palace = useRef<OfficeShow | null>(null), swears = useRef<() => void>(() => undefined), sworn = useRef(false);
  /** what the taxi does, what its passenger has named, and that the map is open for that */
  const [cab, setCab] = useState<Phase>('none'), [trip, setTrip] = useState(''), [asking, setAsking] = useState(false), cut = cab === 'form' && filmed(), riding = cab === 'fly' || cab === 'down';
  /** a film that is shown in the city, with whom, and what comes after it */
  const [film, setFilm] = useState<{ gr: GameRenderer; scene: CityScene; spot: Spot; then(seen: boolean): void; rival?: string } | null>(null), [rolling, setRolling] = useState(false), chip = useRef<GameRenderer | null>(null);
  /** Who one wants to be: asked for before the first visit, when the world waits for the `answer`, and whenever somebody wants to be somebody else. */
  const [asks, setAsks] = useState<'first' | 'again' | null>(null), answer = useRef<((hero?: string) => void) | null>(null), ask = useCallback(() => { setRead(null); setAsks('again'); }, []), shut = useCallback(() => setAsks(null), []), me = avatarConfig(useStoryAvatar((s) => s.avatar));
  /** only what the map has stopped goes on when it is closed */
  const shown = useRef(false), show = useCallback((on: boolean) => { if (shown.current === on) return; shown.current = on; world.current?.hold(on); setOpen(on); }, []), openMap = useCallback(() => show(true), [show]);
  /** the space port: what is drawn of it, and whether its desk is open */
  const site = useRef<RocketSite | null>(null), [dock, setDock] = useState<false | 'desk' | 'check'>(false), /** a part of the rocket is being paid for */ bills = useRef(false);
  /** the office, which tab was open there last, that a place for a mission is being chosen on the map, and the player whose card is open */
  const [office, setOffice] = useState(false), [tab, setTab] = useState<Tab>('shop'), [picking, setPicking] = useState(false), picks = useRef(false), [person, setPerson] = useState<{ id: number; name: string } | null>(null);
  const closeMap = useCallback(() => { setAsking(false); world.current?.overlook(false); show(false); if (picks.current) { picks.current = false; setPicking(false); setOffice(true); } }, [show]);
  /** The map has two looks: the plan, for which the world stands still, and the city itself from above, where it goes on. When that is not to be had right now, the plan stays. */
  const turnMap = useCallback(() => { const w = world.current; if (!w) return; if (!shown.current) { show(true); return; } w.overlook(true, true); if (w.camera.up) show(false); }, [show]);
  /** what somebody is saying something about, and where they stand */
  const [rate, setRate] = useState<{ at: Located; me: { x: number; z: number; heading: number } } | null>(null), street = useRef(where);
  /** the admin comes from the mailbox, to where a player has left an idea */
  const state = useLocation().state as { visit?: Visit; landed?: string; lost?: boolean } | null, /** from where the rocket has just brought somebody */ [landed0] = useState(() => (test ? null : endOf(state?.landed))), [visit] = useState(() => (sanitizePlace(state?.visit) ? state!.visit! : null)), /** where one is going to stand */ [last] = useState(() => (landed0 ? EXIT : null) ?? visit ?? (!test && useScenes.getState().arrived ? lastPlace() : null));
  const leave = useCallback(() => { void go('/menue', { replace: true }); }, [go]);
  /** the settings, from which one also leaves the city: nobody is thrown out of it by one key */
  const [menu, setMenu] = useState<boolean | 'site'>(false), openMenu = useCallback(() => { setRead(null); setMenu(true); }, []), closeMenu = useCallback(() => setMenu(false), []), openSite = useCallback(() => { setRead(null); setMenu('site'); }, []);
  useMusic(null, test ? 'plaza' : 'none'); useBack(asks === 'again' ? shut : ready ? openMenu : leave);
  // known as soon as it is seen: the next key may come before an effect would run
  useLayoutEffect(() => { reading.current = !!read; }, [read]);
  useEffect(() => { if (!note) return; const n = window.setTimeout(() => setNote(null), Math.max(5000, note.length * 65)); return () => clearTimeout(n); }, [note]);
  useEffect(() => { if (!news) return; const n = window.setTimeout(() => setNews(null), AIR * 1000); return () => clearTimeout(n); }, [news]);
  /** The plain area has no films. One that could not be shown has not been `seen` and comes again. */
  const play = useCallback((scene: CityScene, spot: Spot, then: (seen: boolean) => void, rival?: string, /** has a version for whoever wants calm pictures */ calm = false) => {
    if (test || !chip.current) return;
    if (!(calm ? cinematics.allowed : filmed())) { then(true); return; }
    world.current?.listen(false); setRolling(false); setFilm({ gr: chip.current, scene, spot, then, rival });
  }, [test]);
  const challenge = useCallback((rival: Rival, passer?: Passer, now = false, /** where it has to be */ there?: Spot): boolean => {
    const w = world.current;
    if (!w) return false;
    // a mask is not given away
    const takes = passer ? ENERGY.fight : effort(rival.id);
    if (!test && !useEnergy.getState().has(takes)) { setNote(tired(takes)); return false; }
    const x = (w.mover.x + rival.x) / 2, z = (w.mover.z + rival.z) / 2, spot = there ?? findSpot(w.ground, x, z, scenic(x, z)) ?? findSpot(w.ground, rival.x, rival.z, scenic(rival.x, rival.z));
    if (!spot) { setNote(nearMemorial(x, z) ? CALM_TEXT : NO_ROOM); return false; }
    // known at once, not only with the next picture of the screen
    covered.current = true;
    if (now) passer?.begin();
    setNote(null); setRead(null); w.listen(false); setDuel({ rival, spot, passer });
    // while the card is read
    if (passer) fetchAhead([getCharacter(rival.id).model]);
    const { met, films, mark } = useScenes.getState(), id = passer?.arena?.place.id;
    if (id && !films.includes(`arena-${id}`)) play(arenaFilm(id), spot, (seen) => { if (seen) mark({ films: [...films, `arena-${id}`] }); }, rival.id, true);
    if (passer) return true;
    if (!met.includes(rival.id)) play(meeting(rival.id), spot, (seen) => { if (seen) mark({ met: [...met, rival.id] }); }, rival.id);
    return true;
  }, [play, test]);
  const bought = () => {
    const { films, mark } = useScenes.getState(), id = duel?.passer?.arena?.place.id; if (!id || !duel || films.includes(`owner-${id}`)) return;
    world.current?.view.celebrate?.(duel.spot.x, duel.spot.z); play(triumph(id, 'owner'), duel.spot, (seen) => { if (seen) mark({ films: [...films, `owner-${id}`] }); }, undefined, true);
  };
  const walkOn = useCallback(() => {
    const w = world.current, { beaten, finale, mark } = useScenes.getState();
    w?.listen(true); setDuel(null); if (duel?.net) { duel.net.others.quit(); return; }
    // it ends where it began
    if (w && !test && !finale && filmed() && beaten.length === RIVALS.length) void w.jumpTo(CITY_START.x, CITY_START.z, CITY_START.heading).then((there) => { if (there) play(FINALE, FINALE_SPOT, (seen) => { if (seen) mark({ finale: true }); }); }, () => {});
  }, [play, test, duel]);

  useEffect(() => {
    let gone = false, end = () => {}, plan: Atlas | null = null, noMap = test, people: Rivals | null = null, guests: Guests | null = null, fellows: Others | null = null, nobody = () => {}, picked: string | undefined, /** where one would fight whoever has been asked */ stage: Spot | null = null, /** the money for something to eat is on its way */ paying = false, eggs: Eggs | null = null, /** what stands in the city for a story of its own, and has to be given back with it */ shows: readonly { dispose(): void }[] = [];
    const { avatar, chosen } = useStoryAvatar.getState(), first = !test && !chosen;
    space.on = !test && (useRocket.getState().suited || !!landed0);
    const hero = first ? new Promise<CharacterConfig>((yes, no) => { answer.current = (id) => { picked = id; yes(avatarConfig({ ...avatar, hero: id })); }; nobody = () => no(new Error('Niemand da')); }) : avatarConfig(avatar);
    // the film in front of the city does not just flash by
    const least = new Promise((yes) => setTimeout(yes, LEAST)), life = test ? null : useLife.getState().load();
    cinematics.close();
    void (async () => {
      if (hero instanceof Promise) { hero.catch(() => undefined); setAsks('first'); }
      try {
        const [gr, { WorldSession }, place] = await Promise.all([getRenderer(), import('@/world/WorldSession'), test ? import('@/world/stream/testPlace').then(async (m) => ({ ...(await m.openPlace()), plan: null })) : import('@/world/city/cityPlace').then((m) => m.openPlace())]);
        if (gone) return;
        setBuilt(1);
        chip.current = gr;
        const giveBack = gr.lend();
        gr.onQuality = null; gr.onResize = null; gr.onLost = (lost) => showStage(!lost);
        end = () => { gr.onQuality = gr.onLost = null; giveBack(); };
        gr.resize(true);
        // without a plan the world is there all the same, only without maps
        const drawn = place.plan?.().then((p) => Atlas.open(p, () => !gone)).then((a) => { if (gone) a?.dispose(); else setAtlas(plan = a); }).catch(() => { noMap = true; if (!gone) { setMaps(false); show(false); } });
        const buy = (what: keyof typeof FOOD, tastes: keyof typeof TASTES) => {
          const { price, energy } = FOOD[what], store = useEnergy.getState();
          if (paying) return;
          if (store.has(store.most)) { setNote('Du bist satt. Deine Energie ist voll.'); return; }
          paying = true;
          void pay(what, price).then((why) => {
            paying = false; if (why) { setNote(why); return; }
            store.add(energy); s.press?.report('eat'); audio.play('combo'); setNote(`${tr(TASTES[tastes][Math.floor(Math.random() * TASTES[tastes].length)])} ${tr('Energie +{n}', { n: energy })}`);
          });
        };
        /** A fight of somebody else. Whoever walks on watches no longer. */
        const arena = () => {
          const b = fellows?.arena(); if (!b || s.seated || s.brawl?.active) return null;
          return s.watch ? { title: tr('Nicht mehr zuschauen'), use: () => { s.watch = null; } } : { title: tr('Beim Kampf zuschauen'), use: () => { s.watch = (lens) => { if (!b.live) return false; b.film(lens, s.ground); return true; }; } };
        };
        /** An arena of the city: whoever stands in it can fight there. */
        const ring = () => {
          const { x, y, z } = s.mover, place = arenaAt(x, z); if (!place || s.seated || s.brawl?.active || Math.abs(y - (s.ground.height(x, z) ?? y)) > ABOVE) return null;
          const lock = lockNow(`arena-${place.id}`); if (lock !== undefined) return { title: `${tr(place.title)} (${tr('ab {n} %', { n: lock })})`, use: () => setNote(barred(lock)) };
          return { title: `${tr('Kampfarena')}: ${tr(place.title)}`, use: () => {
            const spot = arenaSpot(s.ground, place), o = opponentOf(place, useStoryAvatar.getState().avatar.hero); if (!spot) { setNote(NO_ROOM); return; }
            o.show(); challenge({ id: STREET_FOE, x: place.x, z: place.z, heading: 0, why: '', skill: o.skill }, arenaPasser(o), false, spot);
          } };
        };
        /** The lifts to the parties on the roofs, and the one of the parliament to its terrace. */
        const lift = () => {
          const { x, y, z } = s.mover; if (s.seated || s.brawl?.active || s.cheats.fly) return null;
          const house = terraceLift(x, y, z); if (house) return { title: tr(house.up ? 'Mit dem Aufzug zur Kuppel' : 'Mit dem Aufzug nach unten'), use: () => { s.lift(house.to); audio.play('teleport'); } };
          const at = liftAt(x, y, z, (px, pz) => s.ground.height(px, pz)); if (!at) return null;
          const { roof, up } = at, { foot } = roof, /* the story of the light ends up there, whoever is that far may go in */ asked = roof.id === 'ueberstunden' && useGuide.getState().tale >= 4, lock = up && !asked ? lockNow(`dach-${roof.id}`) : undefined; if (lock !== undefined) return { title: `${tr(roof.title)} (${tr('ab {n} %', { n: lock })})`, use: () => setNote(barred(lock)) };
          return { title: tr(up ? 'Mit dem Aufzug zur Party: {name}' : 'Mit dem Aufzug nach unten', { name: tr(roof.title) }), use: () => {
            s.lift(up ? upstairs(roof) : { ...foot, y: s.ground.height(foot.x, foot.z)!, heading: roof.turn }); audio.play('teleport');
          } };
        };
        /** The platform that no map knows: whoever knocks at the right machine is let in. */
        const club = () => {
          const { x, y, z } = s.mover, at = clubOffer(x, y, z, GRAB); if (!at) return null; const { kind } = at; if (kind === 'bench') return grab(at);
          if (kind === 'bar') return { title: price(DISHES.club, FOOD.stall.price), use: () => buy('stall', 'club') };
          if (kind === 'leave') return { title: tr('Zurück auf den Bahnsteig'), use: () => s.under.hop(() => { s.lift(LEAVES); audio.play('whoosh'); }, 0.3) };
          return { title: tr('Dreimal klopfen'), use: () => {
            for (const n of [0, 1, 2]) setTimeout(() => audio.play('land', { rate: 1.5, gain: 0.7 }), n * 210); setNote(null);
            s.under.hop(() => {
              s.lift(ARRIVES); audio.play('whoosh'); const { found, mark } = useGuide.getState(); if (found.includes(PARTY.id)) { setNote('Willkommen zurück auf dem Abstellgleis.'); return; }
              mark({ found: [...found, PARTY.id] }); audio.play('combo'); setNote(HIDDEN); void claim('file', true, PARTY.id).then(({ n, why }) => { setNote(`${tr(HIDDEN)} ${why ? tr(why) : tr('+{d} Credits', { d: n })}`); });
            }, 0.8);
          } };
        };
        /** What flies high above. It comes last: there is nearly always one of them over a street. */
        const sky = () => {
          const o = s.hail(true); if (!o) return null;
          return { title: tr(o.kind === 'sky-ship' ? 'Vom Luftschiff hochholen lassen' : o.flies ? '{car} herunterrufen und einsteigen' : 'In {car} einsteigen', { car: tr(RIDE_NAMES[o.kind]) }), use: () => { if (s.board(named(o, s.hail(true)))) { s.press?.report('fly'); audio.play('whoosh'); setNote(FLYING); } } };
        };
        /** What stands in the street: to eat, to sit on, to ride. */
        const price = (title: string, n: number) => `${tr(title)} (${tr('{n} Credits', { n })})`;
        const grab = ({ kind, ...at }: { kind: KerbRide | 'bench' | 'vending' | 'stall'; x: number; y: number; z: number; turn: number }) => {
          if (kind === 'vending') return { title: price('Etwas ziehen', FOOD.vending.price), use: () => buy('vending', 'vending') };
          if (kind === 'stall') return { title: price(DISHES.kiosk, FOOD.stall.price), use: () => buy('stall', 'kiosk') };
          return { title: tr(SEATS[kind]), use: () => { if (s.sit({ ...at, kind })) { s.press?.report(kind === 'bench' ? 'bench' : 'drive'); audio.play('land'); setNote(kind === 'bench' ? 'Pause. Hier kommt Deine Energie schneller zurück.' : DRIVING); } else if (s.under.on) setNote('Hier ist alles besetzt.'); } };
        };
        const offer = () => {
          const { x, y, z } = s.mover, stall = counter(x, z);
          if (stall) return { title: price(DISHES[stall.kind], FOOD.stall.price), use: () => buy('stall', stall.kind) };
          const at = s.view.props?.nearest(['scooter', 'bike', 'moto', 'hover', 'bench', 'vending'], x, z, GRAB); if (!at || Math.abs(at.y - y) > 1) {
            const car = s.hail(); if (!car) return null;
            if (isHull(car.kind)) return { title: tr(car.flies ? '{car} heranwinken und einsteigen' : 'In {car} einsteigen', { car: tr(RIDE_NAMES[car.kind]) }), use: () => { const now = named(car, s.hail()); if (s.board(now)) { audio.play('whoosh'); setNote(now.kind === 'tram' ? RAILS : AFLOAT); } } };
            return { title: tr(car.flies ? '{car} anhalten und einsteigen' : 'In {car} einsteigen', { car: tr(RIDE_NAMES[car.kind]) }), use: () => { const now = named(car, s.hail()); if (s.board(now)) { s.press?.report('drive'); audio.play('whoosh'); setNote(now.flies ? BYES[now.car % BYES.length] : DRIVING); } } };
          }
          return grab(at);
        };
        const s: WorldSession = await WorldSession.open(gr, {
          hero, ...place, last, area: area.current!, controls: { keys: useSettings.getState().controls.keys[0], pad: useSettings.getState().controls.pad },
          near: () => {
            if (s.scout?.steers) return { title: tr('Drohne zurückrufen'), use: () => s.scout?.recall() };
            const cab = s.view.life?.taxi;
            if (cab?.film || cab?.phase === 'down') return null;
            if (s.coming) return null; // it is still coming down
            if (s.seated) return { title: tr(s.seated === 'bench' ? 'Aufstehen' : isShut(s.seated) ? 'Aussteigen' : 'Absteigen'), use: () => { s.getOff(); setNote(s.seated && !s.leaving ? NO_BANK : null); } };
            if (s.along) return { title: tr('Aussteigen'), use: () => { s.getOff(); setNote(null); } };
            const { rail } = s, sign = rail.aboard ? -1 : rail.sign(s.mover.x, s.mover.z);
            if (rail.aboard) return { title: tr(rail.out ? 'Doch weiterfahren' : 'Am nächsten Halt aussteigen'), use: () => { rail.out = !rail.out; } };
            if (cab?.phase === 'fly') return { title: tr('Sofort ankommen'), use: () => cab.hurry() };
            // before whoever happens to stand at its door
            const up = test ? null : lift(); if (up) return up;
            const part = s.brawl?.active ? null : story.current?.tale?.near(s.mover.x, s.mover.y, s.mover.z); if (part) return { title: tr(part.title), use: () => story.current?.use(part.id) };
            const { x, y, z } = s.mover, r = Math.abs(y - (s.ground.height(x, z) ?? y)) < ABOVE ? people?.nearest(x, z, TALK) : null;
            if (sign >= 0 && !test && !s.brawl?.active) return { title: tr(rail.waits ? 'Doch nicht mitfahren' : 'Mit der Hochbahn fahren'), use: () => { if (rail.waits) { rail.quit(); setNote(null); } else { rail.ask(sign); setNote('Die nächste Bahn nimmt Dich mit. Bleib in der Nähe. Die Kontrolleure streiken, die Fahrt ist frei.'); } } };
            const shot = task.current?.job.sees(x, z, s.camera.yaw); if (shot) return { title: tr('Foto machen'), use: () => { const e = task.current; if (!e?.job.left.includes(shot)) return; audio.play('cameraFlash'); if (!useSettings.getState().graphics.reducedMotion) area.current?.animate([{ filter: 'brightness(4)' }, { filter: 'none' }], 450); e.job.snap(shot); e.look(); } };
            const sits = r ? -1 : talks.current?.nearest(x, z) ?? -1; if (sits >= 0) return { title: `${tr('Unterschreiben lassen')}: ${tr(WHO[sits].name)}`, use: () => signs.current(sits) };
            const office = r || task.current ? 0 : palace.current?.nearest(x, z) ?? 0; if (office) return { title: deedNow().due ? `${tr('Ernennen lassen')}: ${tr(STEPS[office].name)}` : tr('Ernennung noch einmal ansehen'), use: () => swears.current() };
            if (!r && !s.brawl?.active && !task.current) { const found = site.current?.nearest(x, z); if (found) { const price = 'find' in found.how ? found.how.price : undefined; return { title: `${tr(price ? 'Kaufen' : 'Mitnehmen')}: ${tr(found.name)}${price ? ` · ${tr('{n} Credits', { n: price })}` : ''}`, use: () => { const take = () => { const { got, mark } = useRocket.getState(); mark({ got: [...got, found.id] }); audio.play('combo'); setNote(tr(found.text)); }; if (!price) { take(); return; } if (bills.current) return; bills.current = true; void pay(`rocket-${found.id}`, price).then((why) => { if (why) setNote(why); else take(); }).finally(() => { bills.current = false; }); } }; } const port = site.current?.at(x, y, z), open = (first: 'desk' | 'check') => { covered.current = true; setNote(null); setRead(null); setDock(first); };
              if (port === 'desk') return { title: tr('Startpult bedienen'), use: () => open('desk') }; if (port === 'test') return { title: tr('Systeme prüfen'), use: () => open('check') }; if (port === 'pump') return { title: `${tr('Tanken')} · ${tr('{n} Credits', { n: FUEL.price })}`, use: () => { const { begun, built, fuel } = useRocket.getState(); if (!begun || built < PARTS.length) setNote('Tanken geht erst, wenn die Rakete fertig ist. Sonst steht hier nur eine Pfütze.'); else if (fuel >= 100) setNote('Der Tank ist schon voll.'); else if (!bills.current) { bills.current = true; void fuelUp.current().then((ok) => { if (ok) setNote('Vollgetankt. Der Preis steht noch aus dem letzten Wahlkampf.'); }).finally(() => { bills.current = false; }); } } };
              if (port === 'up' || port === 'down') return { title: tr(port === 'up' ? 'Mit dem Aufzug nach oben' : 'Mit dem Aufzug nach unten'), use: () => { const to = port === 'up' ? LIFT.roof : LIFT.deck; audio.play('whoosh'); Object.assign(s.mover, { x: AXIS.x + to.x, y: PAD.top + (port === 'up' ? TOWER.high : TOWER.deck), z: AXIS.z + to.z, vx: 0, vy: 0, vz: 0 }); } }; }
            const egg = eggs?.nearest(x, z); if (egg) return { title: tr(egg.act), use: () => eggs?.start() };
            const mend = r || s.brawl?.active ? null : mends.current?.nearest(x, z); if (mend) return { title: tr(mend.n ? MORE.act : mend.spot.act), use: () => fix.current(mend) };
            if (!test && !r && !s.brawl?.active && !task.current && lages.current?.near(x, z)) return { title: tr('Die Lage ansehen'), use: () => seeLage.current() };
            const asks = test || r || s.brawl?.active ? -1 : boards.current?.nearest(x, z) ?? -1; if (asks >= 0) return { title: `${tr('Nachhaken')}: ${tr(POSTERS[asks].office.name)}`, use: () => { if (!boards.current?.ask(asks)) return; audio.play('whoosh'); s.press?.heard('asked'); } };
            if (!test && !r && !s.brawl?.active && !task.current && nights.current?.near(x, z)) return { title: tr(useScenes.getState().films.includes('night') ? 'Noch einmal auf die Einigung warten' : 'Auf die Einigung warten'), use: () => waitUp.current() };
            const hours = r || s.brawl?.active ? null : watch.current?.near(x, y, z, setNote); if (hours) return hours;
            const desk = test || r || s.brawl?.active || task.current || (cab && cab.phase !== 'none') || Math.abs(y - (s.ground.height(x, z) ?? y)) > ABOVE ? null : desks.current?.nearest(x, z); /* the lecterns and the desk come with the ground below them */ if (desk && (desk !== 'speech' || speaks.current?.ready) && (desk !== 'hours' || serves.current?.ready)) return { title: `${tr('Auftrag annehmen')}: ${tr(JOBS[desk].name)}`, use: () => hire.current(desk) };
            const { life } = s.view, file = r ? undefined : FILES.find((f) => !useGuide.getState().found.includes(f.id) && Math.hypot(f.x - x, f.z - z) < FILE);
            if (file) return { title: tr('Geheimakte öffnen'), use: () => {
              const { found, mark } = useGuide.getState();
              mark({ found: [...found, file.id] }); s.press?.report('file'); audio.play('combo'); covered.current = true; s.listen(false); setNote(null); setTalk({ file, win: '' });
              void claim('file', true, file.id).then(({ n, why }) => setTalk((now) => (now && 'file' in now && now.file === file ? { file, win: why ? tr(why) : n } : now)));
              const { lead } = life!.robots; if (lead && lead.x === file.x && lead.z === file.z) { life!.robots.dismiss(); setWay(null); }
            } };
            if (!noMap && cab?.phase === 'wait' && Math.hypot(cab.x - x, cab.z - z) < BOARD) return { title: tr('Ins Taxi steigen'), use: () => {
              // until the next picture this is still offered to somebody who has just taken off
              if (cab.aboard) cab.hurry(); else { setNote(null); setAsking(true); openMap(); }
            } };
            // whoever has asked for a fight is answered first
            const free = test || s.brawl?.active || s.cheats.fly || !s.mover.grounded || fellows?.nearest(TALK)?.asks ? null : fellows?.lift();
            if (free) return { title: tr(free.up ? 'Zu {name} ins Luftschiff' : 'Bei {name} mitfahren', { name: free.name }), use: () => { const host = fellows?.along(free.id); if (host && s.join(host)) { audio.play('whoosh'); setNote(free.up ? 'Der Lichtstrahl holt Dich in die Lounge. Umsehen geht immer, aussteigen auch.' : 'Du fährst mit. Umsehen geht immer, aussteigen auch.'); } } };
            const o = fellows?.nearest(TALK), parcel = r || o ? null : life?.drones.box(x, z) ?? null, port = r || o ? null : parcel ?? life?.drones.desk(x, z) ?? null, helper = r || o || port !== null ? null : life?.robots.nearest(x, z, HELPER);
            const worker = r || o || helper || port !== null ? null : life?.workers.nearest(x, z, WORKER);
            if (port !== null) return { title: tr(parcel === null ? 'Drohnenport benutzen' : 'Wahlgeschenk öffnen'), use: () => {
              const { drones } = life!, p = PORTS[port], y = drones.height(port) ?? s.mover.y; let high = sight(drones.jobs.get(port)), last = performance.now();
              covered.current = true; s.listen(false); setNote(null); s.watch = watchRobot({ x: p.x, y, z: p.z }, () => { const now = performance.now(); high += (sight(drones.jobs.get(port)) - high) * (1 - Math.exp((last - now) / 420)); last = now; return [high, 3.4]; }, p.yaw, s.mover, s.ground, besideCard, !filmed(), undefined, () => drones.sky(port)); setTalk({ port });
            } };
            if (worker) return { title: tr('{name} ansprechen', { name: tr(CREW[worker.round.trade].name) }), use: () => { life!.workers.talk(worker); covered.current = true; s.listen(false); setNote(null); s.watch = watchRobot(worker, SIZE[worker.round.trade], worker.yaw, s.mover, s.ground, besideCard, !filmed(), () => (worker.round.trade === 'lamp' && worker.act ? Math.min(worker.age / 1.4, (9 - worker.age) / 2) : 0)); setTalk({ worker }); } };
            if (helper) return life!.robots.lead?.who === helper ? { title: tr('Danke, ab hier allein'), use: () => { life!.robots.dismiss(); setWay(null); } }
              : { title: tr('Roboter fragen'), use: () => { life!.robots.talk(helper); covered.current = true; s.listen(false); setNote(null); s.watch = watchRobot(helper, SIZE.small, Math.atan2(x - helper.x, z - helper.z), s.mover, s.ground, besideCard, !filmed()); setTalk({ who: helper }); } };
            if (o && (o.asks || !r)) return { title: tr(o.asks ? 'Kampf gegen {name} annehmen' : '{name} herausfordern', { name: o.name }), use: () => {
              const mx = (x + o.x) / 2, mz = (z + o.z) / 2; stage = findSpot(s.ground, mx, mz, scenic(mx, mz));
              if (!stage) { setNote(nearMemorial(mx, mz) ? CALM_TEXT : NO_ROOM); return; }
              if (!useEnergy.getState().has(ENERGY.fight)) { setNote(tired(ENERGY.fight)); return; }
              fellows!.ask(o.id, o.asks ? 'yes' : 'ask'); setNote(o.asks ? null : tr('Du hast {name} gefragt. Warte auf die Antwort.', { name: o.name }));
            } };
            return r ? { title: tr('{name} herausfordern', { name: hudName(getCharacter(r.id), useSettings.getState().game.fictional, tr) }), use: () => challenge(r) } : null;
          },
          deep: () => {
            if (s.seated) return { title: tr('Aufstehen'), use: () => { s.getOff(); setNote(null); } };
            const { x, y, z } = s.mover, own = club(); if (own) return own; const at = offerAt(x, y, z, GRAB); return at && grab(at);
          },
          also: () => (test ? null : ring() ?? offer()) ?? meets.current?.prompt() ?? arena() ?? (story.current?.tale?.chats && !s.brawl?.active ? { title: tr('Mit der Laterne reden'), use: () => story.current?.use('talk') } : null) ?? (test || story.current?.tale?.hunting ? null : sky()),
          // the idea that somebody was sent to stays, also when a car comes by that they could get into
          onThing: (at) => { setThing(at); setRead((r) => (r?.id === 'visit' && Math.hypot(s.mover.x - r.x, s.mover.z - r.z) < 15 ? r : null)); }, reads: () => reading.current, onUse: (at) => {
            if (reading.current) { setRead(null); return; } if (!at) return;
            const sight = SIGHTS[at.id.replace('berlin-', '')];
            if (sight && !test) play(sight.scene, sight.spot, () => setRead(at)); else setRead(at);
          }, onMap: () => { if (!noMap) openMap(); }, onAbove: (on) => { setAbove(on); if (!shown.current) audio.play('whoosh', { gain: 0.5 }); if (!on) closeMap(); }, onFigure: ask,
          // what lies over the world is closed first
          onLeave: () => { if (useCheats.getState().open) useCheats.getState().set({ open: false }); else openMenu(); },
        });
        if (!test && !gone) await least;
        if (gone) { s.dispose(); return; }
        // the city is shown as far as it is, not whole at first
        await Promise.race([life, new Promise((yes) => setTimeout(yes, 1500))]); if (gone) { s.dispose(); return; }
        for (const d of mineNow()) s.view.districts?.set(d.id, test ? ALIVE : d.levels, true, test ? {} : d.lit);
        setBuilt(2);
        // only whoever could be loaded is remembered
        if (first) useStoryAvatar.getState().choose(picked);
        // another graphics level makes all shaders of the city anew: that takes seconds, and the city from above is there meanwhile
        let turns = 0, turning = false;
        gr.onQuality = (q) => {
          if (!turning && !s.shifts) { s.quality(q); return; }
          const n = ++turns, over = () => gone || n !== turns; turning = true; loaded.current = 0; setRound({ n, x: s.mover.x, z: s.mover.z }); setFull(false); setLanded(false); setNote('Die Stadt wird für die neue Grafikstufe vorbereitet.');
          void (async () => {
            try { await s.level(q); if (over()) return; await s.settle((k) => { loaded.current = k * SETTLED; }, over); if (over()) return; s.hold(false); await s.gather((k) => { loaded.current = SETTLED + (1 - SETTLED) * k; }, over); }
            catch (e) { console.error('Grafikstufe', e); }
            if (over()) return; turning = false; s.hold(false); if (!covered.current) s.listen(true); setFull(true);
          })();
        };
        people = new Rivals(gr, s.view.world, s.ground, test ? [PARTNER] : RIVALS); s.extras.push(people); setRivals(people);
        if (!test) {
          s.extras.push(eggs = new Eggs(s.view.world, s.ground, () => s.camera.yaw, () => useSettings.getState().graphics.quality !== 'LOW', () => s.time, () => fellows?.places ?? []));
          eggs.onStart = (id) => fellows?.egg(id);
          eggs.onDone = ({ id, text }) => {
            const { found, mark } = useGuide.getState(); if (found.includes(id)) { setNote(text); return; }
            mark({ found: [...found, id] }); s.press?.report('egg'); audio.play('combo');
            void claim('file', true, id).then(({ n, why }) => { const { found: all } = useGuide.getState(); setNote(`${tr(text)} ${why ? tr(why) : tr('Geheimnis {n} von {all}. +{d} Credits', { n: EGGS.filter((e) => all.includes(e.id)).length, all: EGGS.length, d: n })}`); });
          };
        }
        if (!test && s.view.shared) {
          s.extras.push(site.current = new RocketSite(s.view.world, s.view.shared, s.ground, useRocket.getState, useSettings.getState().graphics.quality !== 'LOW'));
          const { shared } = s.view, nowhere = { x: Infinity, y: 0, z: 0, wheels: false }, fest = s.fest = new Fest(s.view.world, shared, s.ground, () => s.now, () => (covered.current ? nowhere : { x: s.mover.x, y: s.mover.y, z: s.mover.z, wheels: !!s.dials, act: s.gesture?.clip }), (id) => fellows?.whereIs(id) ?? null, (x, z, r) => s.view.people?.crowd.panic(x, z, r));
          s.extras.push(fest); fest.net = () => !!fellows?.hunts; fest.onTouch = (n, file) => fellows?.fest(n, file); const crowds: (readonly RoofGuest[])[] = [[], [], [], [], [], [], []], seat = (i: number) => (all: readonly RoofGuest[]) => { crowds[i] = all; const { people } = s.view; if (people) people.watchers = crowds.flat(); }; fest.onCrowd = seat(0);
          const talk = talks.current = new DealShow(s.view.world, shared, s.ground, () => s.mover, () => task.current?.job.deal ?? null); talk.onCrowd = seat(1); s.extras.push(talk);
          const stage = speaks.current = new SpeechShow(s.view.world, shared, s.ground); stage.onCrowd = seat(2); s.extras.push(stage);
          const office = serves.current = new HoursShow(s.view.world, shared, s.ground); office.onCrowd = seat(3); office.onEyes = (on) => s.figure(!on); s.extras.push(office);
          const late = nights.current = new NightShow(s.view.world, shared, s.ground); late.onCrowd = seat(4); s.extras.push(late);
          const avenue = boards.current = new PosterShow(s.view.world, shared, s.ground); let wondered = false; s.extras.push(avenue); avenue.onSmall = () => audio.play('noEnergy'); avenue.onTurn = () => { if (wondered) return; wondered = true; setNote('Stand da nicht eben noch etwas anderes?'); }; avenue.onAll = () => { audio.play('combo'); setNote(tr('Alle {n} Versprechen gelesen. Gehalten wurde keins. Das ist Rekord.', { n: ALL })); };
          const news = lages.current = new LageShow(s.view.world, shared, s.ground, () => newsOf(dayOf(s.now))); news.onCrowd = seat(5); s.extras.push(news);
          const turns = new DoorShow(s.view.world, shared, s.ground, () => (s.dials || s.seated || s.aboard || s.cheats.fly || s.under.on ? null : s.mover), () => s.under.when); turns.onCrowd = seat(6); s.extras.push(turns); s.carries = (m, time) => turns.carry(m, time); turns.onTick = () => audio.play('tick', { gain: 0.6 });
          turns.onGo = (what, post) => {
            if (what === 'in') { audio.play('whoosh', { gain: 0.6 }); return; } if (what === 'round') { setNote('Ausgang verpasst. Im Kreis drehen zählt hier als Berufserfahrung.'); return; } if (what === 'same') { audio.play('noEnergy'); setNote('Umgekehrt. Das zählt hier als Haltung und kommt selten vor.'); return; }
            audio.play('combo'); s.press?.heard('turned'); setTurned(idOf(post)); setNote(tr(post.side ? 'Glückwunsch! Du berätst jetzt zu genau dem, was Du eben noch beaufsichtigt hast: {area}.' : 'Willkommen im Amt! Du beaufsichtigst jetzt genau das, wozu Du eben noch beraten hast: {area}.', { area: tr(AREAS[post.area]) }));
          };
          s.extras.push(palace.current = new OfficeShow(s.view.world, shared, s.ground, () => s.mover, () => { const deed = deedNow(); return { ...deed, next: STEPS[deed.n + 1]?.at ?? null }; })); shows = [talk, stage, office, late, avenue, news, turns, palace.current];
          fest.onSoon = ({ place, kind, test: mine }) => { const { films: all, mark } = useScenes.getState(), told = kind === 'pig' ? 'fest' : `fest-${kind}`; if (all.includes(told) && !mine) return; if (!mine) mark({ films: [...all, told] }); audio.play('uiConfirm'); setNote(tr(FEST_TEXTS[kind].news, { place: tr(place.name) })); };
          fest.onLaw = (gait, merry) => { s.gait = gait; if (s.view.people) s.view.people.crowd.merry = merry; }; fest.onSky = (x, z) => s.view.celebrate?.(x, z);
          fest.onThrow = (v) => { Object.assign(s.mover, v, { grounded: false }); s.press?.report('cut'); setNote(tr('Eingespart! Bitte Abstand halten.')); };
          fest.onNear = ({ test: mine, kind }, show) => {
            if (covered.current || s.dials || s.seated || s.aboard || s.cheats.fly || s.brawl?.active) return false; const told = kind === 'hole' ? 'hole' : 'vote', seen = useScenes.getState().films.includes(told); if ((seen && !mine) || !filmed()) return true;
            const { x, y, z, yaw } = show.at; covered.current = true; play({ ...(told === 'hole' ? HOLE : VOTE), live: (t) => show.film(t) }, { x, y, z, yaw, tilt: 0 }, (done) => { show.film(null); const { films: all, mark } = useScenes.getState(); if (done && !all.includes(told)) mark({ films: [...all, told] }); }); return true;
          };
          fest.onEnd = ({ phase, kind, mine, test: only, vote, place }, paid) => {
            if (phase === 'lost') { if (mine) { setNote(FEST_TEXTS[kind].lost); if (vote) s.press?.report('nobody'); } return; }
            const at = fest.spot; if (at) s.view.celebrate?.(at.x, at.z);
            // what was decided holds for everybody, wherever they are
            const gate = vote && resultOf(vote.votes), says = vote ? `${tr(vote.law.name)}: ${tr(RESULTS[gate!])}${gate === 1 ? '' : ` ${tr(vote.law.holds)}`}` : tr(FEST_TEXTS[kind].won); if (!mine) { if (vote) setNote(`${tr('Abstimmung, {place}', { place: tr(place.name) })}. ${says}`); return; } audio.play('combo'); s.press?.report(vote ? (['yes', 'no', 'half'] as const)[gate!] : kind as Exclude<Kind, 'vote'>, vote?.law); if (only && vote) { setNote(says); return; } if (only) { setNote('Voll! Das war nur die Vorschau, dafür gibt es keine Credits.'); return; }
            const { n, why } = shareOut(paid); setNote(`${says} ${why ? tr(why) : tr('+{n} Credits', { n })}`);
          };
        }
        if (!test) s.extras.push(s.press = new Newsdesk(s, () => street.current, () => !covered.current && !reading.current && !s.brawl?.active, (flash, film = !useScenes.getState().films.includes('news')) => {
          const press = s.press!, stand = film && filmed() && !s.seated && !s.aboard && !s.cheats.fly && !task.current ? standBefore(s.ground, s.view.fronts ?? [], s.mover.x, s.mover.z) : null;
          if (!stand) { press.show(flash); setNews(flash); audio.play('gong', { gain: 0.5 }); return; }
          // the first time it is a film, before the nearest wall; whoever skips it gets the news all the same
          let told = false; const tell = () => { if (!told) press.show(flash); told = true; }; press.film = stand.spot; covered.current = true;
          play({ ...newsFilm(stand), live: (t) => { if (t >= BREAKS) tell(); } }, stand.spot, (seen) => { press.film = null; tell(); setNews(flash); const { films, mark } = useScenes.getState(); if (seen && !films.includes('news')) mark({ films: [...films, 'news'] }); });
        }));
        const url = test ? null : cityUrl();
        if (url) { fellows = new Others(url, useStoryAvatar.getState().avatar, gr, s.view.world, s.ground, s.mover); fellows.river = s.river; fellows.day = () => s.under.when; fellows.nick = useProfile.getState().nick; fellows.onCount = (n, shard) => { setOnline(n); setShard(shard ?? null); }; fellows.onTime = (now) => s.sync(now); fellows.onRevival = (all) => useLife.getState().hear(all); fellows.onEgg = (id, ago, n) => eggs?.hear(id, ago, n); fellows.onFest = (m, self) => s.fest?.hear(m, self); fellows.onLaw = ({ n, gate, ago }) => s.fest?.enact({ n, gate, at: s.now - ago }); fellows.view = s.view; fellows.act = () => s.brawl?.act(Math.hypot(s.mover.vx, s.mover.vz) < 0.25) ?? s.gesture; fellows.wear(useThings.getState().worn); fellows.onRival = (id, away) => { if (away) people?.hide(id); else people?.show(id); }; fellows.mine = () => (s.view.life?.taxi.aboard ? 'taxi' : s.coming ? null : s.seated); fellows.leaves = () => s.leaving; fellows.own = () => s.pose; s.gate = () => fellows?.gate() ?? 0; s.gates = () => fellows?.gates() ?? [0, 0]; s.onLift = (why) => setNote(why === 'taken' ? 'Das hat nicht geklappt. Da sitzt schon jemand, oder das Auto fährt los.' : 'Die Fahrt ist zu Ende.'); fellows.car = () => s.dials?.car ?? 0; fellows.onRefused = () => { s.lose(); setNote('Da war jemand schneller.'); }; s.extras.push(fellows); setOthers(fellows);
          const others = fellows;
          others.onDuel = (name, say) => {
            if (covered.current) return;
            setNote(tr(SAID[say], { name }));
            if (say === 'ask') { audio.play('combo'); if (useSettings.getState().controls.vibration) navigator.vibrate?.(120); }
          };
          others.onMission = (m) => {
            const { title = '', reward = 0, type = '' } = useEconomy.getState().doing.find((e) => e.id === m.id) ?? {}, n = m.seen.filter(Boolean).length;
            hearMission(m); if (m.state === 'REWARDED') s.press?.report('job'); audio.play(m.state === 'REWARDED' ? 'combo' : 'tick');
            setNote(m.state === 'REWARDED' ? tr('„{title}“ erledigt. +{n} Credits', { title, n: reward }) : m.state === 'COMPLETED' ? tr('„{title}“ geschafft. Jetzt heißt es warten.', { title }) : m.state === 'EXPIRED' ? tr('„{title}“: Die Zeit ist um.', { title }) : type === 'fight' && n ? 'Du bist da. Gewinne hier und melde den Sieg im Bürgeramt.' : n ? tr('Ort {n} von {all} erreicht', { n, all: m.seen.length }) : 'Zu langsam. Fang beim ersten Ort neu an.');
          };
          others.onMatch = ({ seed, side, look, foe }, name) => {
            // whoever has begun something else meanwhile does not come
            if (covered.current || !stage) { others.quit(); return; }
            s.rise(true); rivalPlayer(look); covered.current = true; setNote(null); setRead(null); s.listen(false);
            setDuel({ rival: { id: STREET_FOE, x: stage.x, z: stage.z, heading: 0, why: '', skill: 0 }, spot: stage, net: { others, seed, side, name, foe } });
          };
        }
        s.onRail = (on) => { audio.play('land'); setNote(on ? 'Zurückbleiben, bitte. Du sitzt in der Linie U0.' : 'Ausgestiegen. Danke, dass Du die U-Bahn über der Erde benutzt hast.'); };
        s.under.onHorn = () => { setNote('Runter von den Schienen! Der Zug hat Vorfahrt. Immer.'); if (useSettings.getState().controls.vibration) navigator.vibrate?.(120); };
        s.under.onNext = (t) => { const change = linesOf(t.next!).filter((l) => l !== t.line); inform(`${tr(t.next === t.to ? 'Endstation' : 'Nächster Halt')}: ${tr(station(t.next!).name)}.${change.length ? ` ${tr('Umsteigen zur {lines}.', { lines: change.join(', ') })}` : ''}`); };
        const { people: folk } = s.view;
        if (folk) s.extras.push(meets.current = new Encounters(s, folk.crowd, people, {
          busy: () => covered.current || !!s.seated || s.aboard || reading.current || !!s.brawl?.active || s.cheats.fly || useCheats.getState().open, auto: () => useSettings.getState().game.encounters && useEnergy.getState().has(ENERGY.fight), mine: () => useStoryAvatar.getState().avatar.hero,
          hires: () => useSettings.getState().game.encounters && !task.current && s.view.life?.taxi.phase === 'none', job: (kind) => hire.current(kind), kinds: () => jobsNow().filter(inStreet),
          shows: (p) => folk.shows(p), challenge, note: (text, alarm) => {
            setNote(text); if (!alarm) return;
            audio.play('ooh'); audio.duck(0.6, 1.5); if (useSettings.getState().controls.vibration) navigator.vibrate?.(120);
          },
        }, Date.now()));
        if (folk) {
          let fighter: { avatar: StoryAvatar; style: string; def: FighterDef } | null = null;
          s.extras.push(guests = new Guests(gr, s.view.world, folk.crowd, () => useStoryAvatar.getState().avatar.hero, Date.now())); people.onAway = () => guests?.away();
          s.extras.push(s.brawl = new Brawl(s, folk.crowd, {
            busy: () => covered.current || !!s.seated || s.cheats.fly || s.aboard, shows: (p) => folk.shows(p), sound: (id, gain = 1) => audio.play(id, { gain }), hushed: () => setNote(CALM_TEXT),
            // nobody cries out at every blow, but whoever falls does
            cry: (p, kind) => { if (kind === 'ko' || Math.random() < 0.4) audio.effort(p ? STREET[CAST[p.avatar].sex][Math.floor(p.own * 14) % 2] : avatarConfig(useStoryAvatar.getState().avatar).voice, kind); },
            // whoever is tired still fights, only for nothing
            won: (tough) => { s.press?.report('won'); useRocket.getState().count('street'); const e = useEnergy.getState(), pays = e.has(ENERGY.street), text = 'Umgehauen! Ohne Energie gibt es keine Credits.'; if (!pays) { setNote(text); return; } e.use(ENERGY.street); void claim(tough ? 'tough' : 'street', true).then(({ n, why }) => setNote(why ? `${tr('Umgehauen!')} ${tr(why)}` : tr('Umgehauen! +{n} Credits', { n }))); },
            struck: () => s.press?.heard('struck'),
            lost: () => { s.press?.report('lost'); audio.play('ooh'); void claim('street', false).then(({ n, why }) => setNote(why ? `${tr('Du liegst.')} ${tr(why)}` : tr('Du liegst. {n} Credits', { n }))); },
            fighter: () => { const { avatar } = useStoryAvatar.getState(), { style } = useStyle.getState(); if (fighter?.avatar !== avatar || fighter.style !== style) fighter = { avatar, style, def: buildFighterDef(styled(avatarConfig(avatar), style)) }; return fighter.def; },
            hurt: () => { if (useSettings.getState().controls.vibration) navigator.vibrate?.(60); },
          }, Date.now()));
        }
        s.onRest = () => useEnergy.getState().add(1); s.onQuiet = (above) => setNote(above ? 'Unter Dir ist ein Ort der Stille. Darüber fliegt niemand.' : 'Hier ist ein Ort der Stille. Weiter geht es zu Fuß.');
        // a page that is closed or falls over says nothing: the place is put down now and then
        if (!test) { let wait = KEEPS, look = 0; s.extras.push({ update: (dt, x, z) => { if ((wait -= dt) <= 0) { wait = KEEPS; keepPlace(s.mover); } if ((look -= dt) <= 0) { look = LOOKS; const y = s.ground.height(x, z); if (y !== null) discover(s.mover, y); } } }); }
        // whoever walks off waits for nothing more: not for a street, not for a shader, and the small map is there as well
        await Promise.all([s.settle((n) => { loaded.current = n * SETTLED; }, () => gone), !test && drawn && Promise.race([drawn, new Promise((yes) => setTimeout(yes, 8000))])]); if (gone) { s.dispose(); return; }
        world.current = s; exposeWorld(s); enableMenuNav(false); s.start(); showStage(true); setMaps(!noMap); setReady(s); if (visit) setRead({ id: 'visit', x: visit.x, y: 0, z: visit.z, title: visit.title, text: visit.text });
        // the world runs already, but nobody walks through it blindly: what the page has just put into it comes in, and whoever is out there
        if (!test) { s.listen(false); await s.gather((n) => { loaded.current = SETTLED + (1 - SETTLED) * n; }, () => gone); if (gone) return; if (!covered.current) s.listen(true); }
        setFull(true);
        const { arrived, beaten: all, finale, mark } = useScenes.getState();
        if (landed0) play({ ...ARRIVING, live: (t) => site.current?.play(t, true) }, PORT_SPOT, () => { site.current?.play(null); { const { mark } = useRocket.getState(); mark(state?.lost ? turnBack() : comeHome(useRocket.getState(), landed0)); /* a page that is loaded anew has not landed again */ window.history.replaceState({ ...(window.history.state as object | null), usr: null }, ''); } if (!useRocket.getState().suited) void undress.current(false); setNote(useRocket.getState().built < PARTS.length ? 'Gelandet. Das Amt hat Deine Rakete sofort zerlegt: Die Plakette fehlt. Für den Rückflug baust Du hier eine neue. Geh ans Startpult.' : 'Willkommen zurück in Berlin. Die Rakete steht wieder auf ihrem Platz.'); });
        else if (useRocket.getState().aloft) { useRocket.getState().mark(turnBack()); setNote('Der Flug wurde unterbrochen. Deine Rakete steht wieder am Raumhafen, der Tank ist voll.'); }
        else if (!arrived) play(ARRIVAL, ARRIVAL_SPOT, (seen) => { if (seen) mark({ arrived: true }); setNote(GOAL); });
        // whoever closed the page or opened the map right after the last win still gets it
        else if (!finale && filmed() && all.length === RIVALS.length) play(FINALE, FINALE_SPOT, (seen) => { if (seen) mark({ finale: true }); });
      } catch (e) { if (!gone) { setError(e instanceof Error ? e.message : String(e)); end(); } }
    })();
    const put = () => { if (world.current && !test) keepPlace(world.current.stand); };
    window.addEventListener('pagehide', put);
    return () => { put(); window.removeEventListener('pagehide', put); gone = true; space.on = false; site.current?.dispose(); site.current = null; nobody(); answer.current = null; setAsks(null); setBuilt(0); loaded.current = 0; setFull(false); setLanded(false); setRound(null); exposeWorld(null); enableMenuNav(true); showStage(false); people?.dispose(); guests?.dispose(); fellows?.dispose(); eggs?.dispose(); world.current?.fest?.dispose(); for (const show of shows) show.dispose(); setOthers(null); setOnline(null); meets.current = null; world.current?.dispose(); world.current = null; plan?.dispose(); setReady(null); setRivals(null); setDuel(null); setTalk(null); setWay(null); setCab('none'); setAsking(false); setMenu(false); setOffice(false); setPerson(null); setPicking(false); picks.current = false; setFilm(null); setAtlas(null); setMaps(false); setOpen(false); shown.current = false; end(); };
  }, [openMenu, test, show, openMap, closeMap, challenge, play, ask, visit, last, landed0]); // eslint-disable-line react-hooks/exhaustive-deps -- state.lost comes with landed0
  useEffect(() => {
    if (!ready || !showFps) return;
    const n = window.setInterval(() => { const f = world.current?.stats(); if (f && fps.current) fps.current.textContent = `${Math.round(f.fps)} FPS · ${f.quality} · ${Math.round(f.scale * 100)} % · ${Math.round(f.triangles / 1000)}k · CPU ${f.work.toFixed(1)} ms · ${f.chip}`; }, 500);
    return () => clearInterval(n);
  }, [ready, showFps]);

  useEffect(() => {
    if (!ready || !admin) return;
    const give = ({ fly, speed, leap }: Cheats) => { ready.cheats = { fly, speed, leap }; }, stop = useCheats.subscribe(give);
    give(useCheats.getState()); ready.onCheats = () => useCheats.getState().set({ open: true }); ready.onFly = (fly) => useCheats.getState().set({ fly });
    return () => { stop(); ready.onCheats = ready.onFly = null; };
  }, [ready, admin]);
  /** A controller is for the panel while it is open, and the world waits. This ends in the same step in which a card or a film comes, before that one asks for the buttons. */
  const steers = panel && admin && device === 'gamepad' && !duel && !film && !asks && !menu && !office && !dock && !person;
  useLayoutEffect(() => {
    if (!ready || !steers) return;
    ready.listen(false); enableMenuNav(true);
    return () => { enableMenuNav(false); ready.listen(true); };
  }, [ready, steers]);
  useLayoutEffect(() => {
    if (!ready || !(asks || menu || office || dock)) return;
    ready.listen(false); enableMenuNav(true);
    return () => { enableMenuNav(false); ready.listen(true); };
  }, [ready, asks, menu, office, dock]);
  const choose = async (hero?: string) => {
    if (answer.current) { answer.current(hero); answer.current = null; setAsks(null); return; }
    const { avatar, choose } = useStoryAvatar.getState();
    if (hero !== avatar.hero && !(await ready!.dress(avatarConfig({ ...avatar, hero })))) return;
    choose(hero); others?.dress(useStoryAvatar.getState().avatar); setAsks(null);
  };
  useLayoutEffect(() => { covered.current = open || !!duel || !!film || !!asks || !!talk || !!rate || !!menu || office || !!dock || !!person || cut || riding; }, [open, duel, film, asks, talk, rate, menu, office, dock, person, cut, riding]);
  useEffect(() => { street.current = where; }, [where]);
  useEffect(() => { if (atlas) ready?.view.spread?.(atlas.rough.canvas, atlas.area); }, [ready, atlas]);
  // a film or a fight has a camera of its own, and afterwards one is with the player again
  useEffect(() => { if (duel || film || cut) ready?.overlook(false); }, [ready, duel, film, cut]);
  // the reactions of everybody float in the city; a new one of one's own as soon as the card is closed
  const linked = online !== null && !!others?.tells, rating = !!rate;
  useEffect(() => {
    if (!ready || test || !linked || rating) return;
    const m = new Moods(ready.ground); let gone = false;
    ready.view.world.add(m.group); ready.extras.push(m);
    const ask = () => void readMoods().then((all) => { if (all && !gone) m.set(all.map(({ votes, ...at }) => ({ ...at, faces: MOODS.map(([mood, face]) => [face, votes[mood] ?? 0] as const) }))); });
    ask(); const n = window.setInterval(ask, 15_000);
    return () => { gone = true; clearInterval(n); ready.extras.splice(ready.extras.indexOf(m), 1); m.dispose(); };
  }, [ready, test, linked, rating]);
  const openRate = useCallback(() => {
    if (!ready || test || covered.current) return;
    const { x, z, heading } = ready.mover; covered.current = true; ready.listen(false); setNote(null); setRead(null); setRate({ at: locate(ready.ground, x, z, heading, street.current), me: { x, z, heading } });
  }, [ready, test]), endRate = useCallback(() => { ready?.listen(true); setRate(null); }, [ready]);
  const openOffice = useCallback((to?: Tab) => { if (!ready || test || covered.current) return; covered.current = true; if (document.pointerLockElement) document.exitPointerLock(); setNote(null); setRead(null); if (to) setTab(to); setOffice(true); }, [ready, test]), closeOffice = useCallback(() => setOffice(false), []);
  const openPerson = useCallback(() => { const who = others?.around(NEAR)[0]; if (!ready || !who || covered.current) return; covered.current = true; ready.listen(false); setNote(null); setRead(null); setPerson(who); }, [ready, others]), endPerson = useCallback(() => { ready?.listen(true); setPerson(null); }, [ready]);
  const city = useMemo<City | null>(() => (ready && !test ? {
    shard, count: online, near: () => others?.around(30) ?? [], here: () => ({ x: ready.mover.x, z: ready.mover.z }), mute: (id) => others?.mute(id), follow: (nick) => others?.follow(nick) ?? false,
    pick: () => { if (!maps) { setNote('Hier gibt es gerade keine Karte.'); return; } picks.current = true; setPicking(true); setOffice(false); openMap(); },
  } : null), [ready, test, shard, online, others, maps, openMap]);
  useEffect(() => {
    const does: Readonly<Record<string, () => void>> = { KeyB: openRate, KeyN: () => openOffice(), KeyX: openPerson, KeyU: () => { if (deedNow().due) swears.current(); } };
    const down = (e: KeyboardEvent) => { if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !useCheats.getState().open && !ready?.brawl?.active) does[e.code]?.(); };
    addEventListener('keydown', down); return () => removeEventListener('keydown', down);
  }, [ready, openRate, openOffice, openPerson]);
  /** the camera looks at whoever one talks to, or at a port: nothing else may lie over that */
  const /** what takes place on a stage of its own */ staged = !!talk && ('speech' in talk || 'hours' in talk), facing = !!talk && (staged || 'worker' in talk || 'who' in talk || 'port' in talk), found = useGuide((s) => s.found);
  useEffect(() => { if (ready?.view.life) ready.view.life.found = found; }, [ready, found]);
  const endTalk = useCallback(() => { if (ready) ready.watch = null; if (talk && 'who' in talk) ready?.view.life?.robots.bye(talk.who); if (talk && 'worker' in talk) { ready?.view.life?.workers.bye(talk.worker); ready?.view.stage?.(null); } if (talk && 'port' in talk) ready?.view.stage?.(null); if (talk && 'speech' in talk) { speaks.current?.begin(null); if (ready) ready.song = null; } if (talk && 'hours' in talk) { serves.current?.begin(null); if (ready) { ready.song = null; ready.rise(); } } ready?.listen(true); setTalk(null); }, [ready, talk]);
  /** a robot that works has done what it was asked to: that can be heard, and people who like it come and cheer */
  const worked = (trade: Trade, crowd: boolean) => {
    if (!ready || !talk || !('worker' in talk)) return; const { x, z, yaw } = talk.worker; audio.play(({ sweep: 'whoosh', lamp: 'heal', vote: 'tick', office: 'land', demo: 'cheer' } as const)[trade]);
    if (crowd) { ready.view.stage?.({ x, z, yaw, r: 4, cheer: true, robots: true }); if (trade === 'demo' && !ready.seated && !ready.aboard) ready.emote('cheer', 4); }
  };
  /** the drone with the camera: whoever has called it steers it, until its battery is empty or it is called back */
  const [scout, setScout] = useState<Scout | null>(null);
  const steer = (port: number) => {
    const life = ready?.view.life, ground = life?.drones.height(port); if (!ready || !life || ground === null || ground === undefined) return; const id = noteOf(PORTS[port].id), it = new Scout(port, ground, useGuide.getState().found.includes(id));
    endTalk(); setNote(null); setRead(null); life.drones.scout = ready.scout = it; setScout(it); audio.play('whoosh'); it.onEnd = () => { setScout(null); audio.play('whoosh'); };
    it.onRead = () => { const { found: had, mark } = useGuide.getState(); if (!had.includes(id)) mark({ found: [...had, id] }); audio.play('combo'); };
  };
  /** a drone is on its way, has put down its parcel, or the parcel was opened, or somebody is on the air: that can be heard, and people come and cheer */
  const flown = (what: PortAct) => {
    if (!ready || !talk || !('port' in talk)) return; if (what === 'film') { steer(talk.port); return; } const { x, z, yaw } = PORTS[talk.port]; audio.play(({ order: 'whoosh', down: 'land', open: 'heal', asks: 'tick', air: 'gong', light: 'heal' } as const)[what]);
    if (what === 'open' || what === 'air' || what === 'light') { audio.play('cheer'); ready.view.stage?.({ x, z, yaw, r: 4.5, cheer: true, robots: true }); } else if (what === 'order') ready.view.stage?.(null);
  };
  /** the robot sets out as soon as it knows the way, and only then it is paid */
  const lead = (what: Way) => {
    if (!ready?.view.life || !talk || !('who' in talk)) return;
    const { robots } = ready.view.life, { x, z } = ready.mover, { shown, mark } = useGuide.getState(), rival = what === 'rival' ? nextRival(useScenes.getState().beaten, x, z) : null, file = what === 'file' ? nextFile(found, x, z) : null, place = what === 'tour' ? nextPlace(shown, x, z) : null, to = rival ?? file ?? place, { who } = talk;
    endTalk(); if (!to) return;
    const name = rival ? hudName(getCharacter(rival.id), useSettings.getState().game.fictional, tr) : file ? 'Eine Geheimakte' : place!.title;
    setNote('Der Roboter sucht den Weg …');
    robots.guide(who, to.x, to.z, (now) => {
      if (now === 'go') {
        setNote(null); setWay({ name, x: to.x, z: to.z });
        void pay(what, PRICE[what]).then((why) => { if (!why) return; setNote(why); if (robots.lead?.who === who) { robots.dismiss(); setWay(null); } });
        return;
      }
      setWay(null);
      if (now === 'there' && place) mark({ shown: [...(BOARDS.every((b) => b.calm || shown.includes(b.id)) ? [] : shown), place.id] });
      setNote(now === 'there' ? (file ? 'Hier muss sie sein. Sie leuchtet golden.' : 'Wir sind da. Ich nehme auch Trinkgeld, aber nur theoretisch.') : now === 'none' ? 'Von hier finde ich keinen Weg. Das kostet Dich nichts.' : 'Der Roboter hat Dich verloren. Frag den nächsten.');
    });
  };
  const worn = useThings((s) => s.worn), /** the title from the revolving door, for a while in place of their own */ [turned, setTurned] = useState<string | null>(null);
  useEffect(() => { ready?.wear(worn); }, [ready, worn]);
  useEffect(() => { others?.wear(turned ? { ...worn, title: turned } : worn); }, [others, worn, turned]);
  useEffect(() => { if (!turned) return; const end = window.setTimeout(() => setTurned(null), 600_000); return () => window.clearTimeout(end); }, [turned]);
  const gesture = useCallback((e: Emote) => {
    if (!ready || ready.seated || ready.aboard || ready.brawl?.active) return;
    if (e.loud && calm(ready.mover.x, ready.mover.z)) { setNote('Hier ist ein stiller Ort. Winken geht, tanzen nicht.'); return; }
    ready.emote(e.clip, e.seconds); if (MOVES[e.id]) ready.press?.report(MOVES[e.id]);
  }, [ready]);
  const giveUp = useCallback(() => { const e = task.current; if (e && ready) { ready.extras.splice(ready.extras.indexOf(e), 1); e.dispose(); } task.current = null; setErrand(null); }, [ready]);
  useEffect(() => giveUp, [giveUp]);
  /** Somebody steps up to the free lectern before the Reichstag: once, or once more. */
  const speak = () => {
    const show = speaks.current; if (!ready || !show?.ready) return; giveUp(); const duel = new Duel(), { x, z, heading } = show.stand, { mover } = ready, paper = startJob('speech'); covered.current = true; ready.listen(false); setNote(null); setRead(null);
    Object.assign(mover, { x, z, y: ready.ground.height(x, z) ?? mover.y, vx: 0, vy: 0, vz: 0, heading }); ready.song = TRACK; show.begin(duel); ready.watch = show.film; audio.play('uiStart'); setTalk({ speech: duel, prize: null });
    papers.current = () => { const { done, mark } = useGuide.getState(); if (!done.includes('speech')) mark({ done: [...done, 'speech'] }); useRocket.getState().count('jobs'); ready.press?.report('speech'); void paper.done().then(({ n, why }) => setTalk((now) => (now && 'speech' in now && now.speech === duel ? { ...now, prize: why ? tr(why) : tr('+{n} Credits', { n }) } : now))); };
  };
  /** Somebody sits down at the desk on the Gendarmenmarkt: once, or once more. */
  const serve = () => {
    const show = serves.current; if (!ready || !show?.ready) return; giveUp(); const hours = new Consult(), { x, z, heading } = show.chair, { mover } = ready, paper = startJob('hours'); covered.current = true; ready.listen(false); setNote(null); setRead(null);
    // a bench has two halves, and the chair is the left one
    if (!ready.seated) { Object.assign(mover, { x, z }); ready.sit({ kind: 'bench', x: x + Math.cos(heading) * 0.42, y: show.at.y, z: z - Math.sin(heading) * 0.42, turn: heading }); }
    ready.song = HOLD; show.begin(hours); ready.watch = show.film; audio.play('uiStart'); setTalk({ hours, prize: null });
    papers.current = () => { const { done, mark } = useGuide.getState(); if (!done.includes('hours')) mark({ done: [...done, 'hours'] }); useRocket.getState().count('jobs'); ready.press?.report('hours'); void paper.done().then(({ n, why }) => setTalk((now) => (now && 'hours' in now && now.hours === hours ? { ...now, prize: why ? tr(why) : tr('+{n} Credits', { n }) } : now))); };
  };
  /** a job from a robot or from somebody in the street */
  const work = (asked: JobKind) => {
    if (asked === 'speech') { speak(); return; } if (asked === 'hours') { serve(); return; }
    // the first time it is a film, at the tables themselves
    const show = asked === 'deal' ? talks.current : null, { films, mark: saw } = useScenes.getState(); if (show && !films.includes('deal') && filmed()) { covered.current = true; let agreed = false; play({ ...DEAL, live: (t) => { show.film(t); if (t >= AGREED && !agreed) { agreed = true; ready?.view.celebrate?.(show.at.x, show.at.z); } } }, { ...show.at, tilt: 0 }, () => { show.film(null); saw({ films: [...useScenes.getState().films, 'deal'] }); hire.current('deal'); }); return; }
    const { x, z } = ready!.mover, { life } = ready!.view, roll = (a: number, b: number) => life?.roll(a, b) ?? null; giveUp();
    // where there is no room for this one there may be for another
    let p: Plan | null = null; for (const kind of [asked, ...jobsNow().filter((k) => k !== asked && inStreet(k))]) if ((p = plan(kind, roll, x, z))) break;
    // whoever has only just been put down here has no streets around them yet
    const { here, all } = ready!.chunks.near(x, z); if (!p && here < all) { setNote('Einen Augenblick, die Straßen hier laden noch.'); window.setTimeout(() => { const { mover: m } = ready!; if (world.current === ready && !task.current && Math.hypot(m.x - x, m.z - z) < 8) hire.current(asked); }, 400); return; }
    const { jobs, mark } = useGuide.getState(); mark({ jobs: jobs + 1 });
    if (!p) { setNote('Hier ist kein Platz für diesen Auftrag. Frag ein paar Straßen weiter.'); return; }
    const paper = startJob(p.kind), e = new Errand(p, ready!.ground, () => covered.current, () => ready!.dials, useSettings.getState().graphics.quality !== 'LOW'); ready!.view.world.add(e.group); ready!.extras.push(e); task.current = e; setErrand(e); audio.play('uiStart'); setNote(JOBS[p.kind].say);
    e.onStop = () => { audio.play('tick'); const { job } = e; if (job.kind === 'taxi') setNote(job.wish!.say); else if (job.kind === 'clues') setNote(RIDDLES[job.left[0].id!]); };
    // not in the middle of the picture that says so
    e.onEnd = (won) => queueMicrotask(() => { giveUp(); if (won) { const { done, mark } = useGuide.getState(); if (!done.includes(p.kind)) mark({ done: [...done, p.kind] }); useRocket.getState().count('jobs'); ready!.press?.report(p.kind === 'deal' ? 'deal' : 'job'); audio.play('combo'); void paper.done().then(({ n, why }) => setNote(`${tr(JOBS[p.kind].done ?? 'Auftrag erledigt.')} ${why ? tr(why) : tr('+{n} Credits', { n })}`)); } else { audio.play('noEnergy'); setNote(e.job.kind === 'drone' ? 'Die Drohne ist weg. Offiziell war sie nie da.' : 'Zeit abgelaufen. In Berlin gilt das als pünktlich, der Auftrag ist trotzdem weg.'); } });
  };
  /** Somebody at one of the three tables is asked to sign the treaty. */
  const sign = (who: number) => {
    const e = task.current, show = talks.current; if (!e?.job.deal || !show) return; const how = e.job.sign(who); show.sign(who, how, e.job.deal);
    if (how === 'again' || how === 'leaves') { audio.play('noEnergy'); setNote(tr(how === 'again' ? 'Zweimal hintereinander geht nicht. Erst sind die anderen dran.' : '{name} ist schon ganz unten. Noch ein Zugeständnis, und die Koalition platzt.', { name: tr(WHO[(who + 1) % 3].name) })); return; }
    audio.play('whoosh', { rate: 1.3, gain: 0.5 }); for (const [id, after, rate, gain] of [['heal', 550, 1.5, 0.7], ['tick', 1150, 0.6, 0.9], ...(how === 'signed' ? [] : [['gong', 1250, 1, 0.9], ['cheer', 1350, 1, 0.5]] as const)] as const) window.setTimeout(() => { if (world.current === ready) audio.play(id, { rate, gain }); }, after);
    if (how === 'chapter') setNote(tr('Kapitel {n} steht. Alle drei sind gleich unzufrieden.', { n: e.job.deal.chapter })); if (how === 'done') { ready!.view.celebrate?.(show.at.x, show.at.z); e.look(); }
  };
  useEffect(() => { hire.current = work; signs.current = sign; });
  const reach = useReach(), kinds = useMemo(() => JOB_KINDS.filter((k) => lockOf(reach.done, reach.percent, `auftrag-${k}`) === undefined), [reach]), offered = kinds.join(), outside = kinds.filter(inStreet), offer = outside[useGuide((s) => s.jobs) % outside.length];
  // where a job can be had without asking anybody; whoever is on one looks for something else
  useEffect(() => {
    if (!ready || test) return;
    const d = desks.current = new Desks(jobsNow(), ready.ground); ready.view.world.add(d.group); ready.extras.push(d);
    return () => { desks.current = null; ready.extras.splice(ready.extras.indexOf(d), 1); d.dispose(); };
  }, [ready, test, offered]);
  useEffect(() => { if (desks.current) desks.current.group.visible = !film && !duel && !errand && !staged; }, [ready, test, offered, film, duel, errand, staged]);
  const taxi = () => {
    if (!ready?.view.life || !talk || !('who' in talk)) return;
    const { taxi, robots } = ready.view.life, { x, z } = ready.mover, { who } = talk, film = filmed();
    endTalk(); setWay(null); taxi.quick = owns('plus-taxi') ? QUICK : 1;
    taxi.onPhase = (p) => {
      setCab(p);
      if (p === 'form') { audio.play('buff'); if (film) ready.listen(false); }
      if (p === 'wait') { audio.play('land'); if (film) ready.listen(true); setNote('Dein Taxi steht bereit. Steig ein und zeig auf der Karte, wohin es gehen soll.'); }
      if (p === 'fly') audio.play('teleport');
      if (p === 'back') { setAsking(false); audio.play('land'); setNote(taxi.rode ? 'Wir sind da. Bitte beim Aussteigen auf die Koalition achten.' : 'Das Taxi hat Feierabend.'); }
      // passers-by make room for it
      if (p === 'form' || p === 'down') ready.view.stage?.({ ...taxi.spot, yaw: taxi.yaw, r: 5, cheer: false }); else if (p === 'wait' || p === 'back') ready.view.stage?.(null);
    };
    if (!taxi.call(who, x, z, film)) { robots.bye(who); setNote('Hier ist kein Platz für ein Taxi. Frag mich ein paar Schritte weiter noch einmal.'); }
  };
  const fare = useRef(false), fly = useMemo(() => (ready && asking ? { price: PRICE.taxi, onGo: (x: number, z: number, name: string) => {
    const taxi = ready.view.life?.taxi; if (taxi?.phase !== 'wait') { closeMap(); return; }
    if (fare.current) return;
    fare.current = true;
    void pay('taxi', PRICE.taxi).then((why) => { fare.current = false; if (why) { setNote(why); return; } setTrip(name); taxi.ride(x, z); closeMap(); });
  } } : ready && picking ? { onGo: (x: number, z: number) => { const why = addPoint(x, z); closeMap(); if (why) setNote(why); } } : undefined), [ready, asking, picking, closeMap]);
  // the missions of other players that somebody is on; what comes from the server is a new list only when something has changed
  const doing = useEconomy((s) => s.doing), duties = useMemo(() => running(doing), [doing]), live = useEconomy((s) => s.live), known = useEconomy((s) => s.opened);
  useEffect(() => {
    if (!ready || test || !duties.length) return;
    const d = new Duties(duties.map(dutyOf), ready.ground); ready.view.world.add(d.group); ready.extras.push(d);
    return () => { ready.extras.splice(ready.extras.indexOf(d), 1); d.dispose(); };
  }, [ready, test, duties]);
  /** What is dark for this player; the light goes on once it is repaired. */
  const told = useLife((s) => s.all), previews = useLife((s) => !!s.shown), light = useMine(), mends = useRef<Repairs | null>(null), standing = useCallback(() => ready!.mover, [ready]), openLife = useCallback(() => openOffice('life'), [openOffice]), left = previews ? '' : openSpots(light).map((o) => `${o.spot.id}${o.n}`).join();
  useEffect(() => {
    if (!ready || test || !left) return;
    const m = mends.current = new Repairs(openSpots(mineNow()), ready.ground); if (useLife.getState().moment?.all) m.wait = AGAIN; ready.view.world.add(m.group); ready.extras.push(m);
    return () => { mends.current = null; ready.extras.splice(ready.extras.indexOf(m), 1); m.dispose(); };
  }, [ready, test, left]);
  // nothing of a game is in the picture of a film
  const walk = useRef<LightWalk | null>(null);
  useEffect(() => { if (mends.current) mends.current.group.visible = !film && !duel && !staged; ready?.view.revival?.hide(!!film || !!duel); if (walk.current) walk.current.off = !!film || !!duel || previews; }, [film, duel, staged, ready, left, previews]);
  const run = useRef<LightRun | null>(null), hand = useRef(new Set<string>()), fix = useRef((_: NonNullable<ReturnType<Repairs['nearest']>>) => {});
  useEffect(() => { fix.current = ({ district, spot, n: had }) => {
    if (!ready) return;
    const said = had ? MORE.done[(had + district.spots.indexOf(spot)) % MORE.done.length] : spot.done;
    hand.current.add(spot.id); ready.press?.report('repair'); audio.play('land'); ready.emote('cheer', 2.4); setNote(said); useRocket.getState().count('lights'); lightUp(district.id, spot.id);
    void share(district.id, spot.id).then((n) => { if (n) setNote(`${tr(said)} ${tr('+{n} für ganz Berlin.', { n })}`); });
  }; }, [ready]);
  /** The Weltzeituhr goes by the time that is the same for everybody, and answers whoever asks it. */
  const watch = useRef<ClockShow | null>(null);
  useEffect(() => { if (!ready || test) return; const show = watch.current = new ClockShow(ready); ready.extras.push(show); return () => { ready.extras.splice(ready.extras.indexOf(show), 1); watch.current = null; }; }, [ready, test]);
  /** The light of this player: whatever they bring back wakes up before their eyes, with everything around it. */
  useEffect(() => {
    const field = ready?.view.districts; if (!ready || !field || test) return;
    const chain = run.current = new LightRun(ready, (moment) => useLife.setState({ moment })); ready.extras.push(chain);
    let was = mineNow(), looked = !!useLife.getState().shown, alone = true;
    const hear = () => {
      const now = mineNow(), old = was, { shown } = useLife.getState(), same = looked === !!shown; was = now; looked = !!shown;
      DISTRICTS.forEach((d, i) => {
        // many at once are a save from another device, nobody has done them here
        const fresh = d.spots.filter((s) => (now[i].lit[s.id] ?? 0) > (old[i].lit[s.id] ?? 0)); ready.view.revival?.keep(d.id, roundOf(d, now[i].lit)); field.set(d.id, now[i].levels, !shown && fresh.length > 1, now[i].lit);
        if (fresh.length === 1 && same) useLife.setState({ moment: chain.lit(d, fresh[0], old[i], now[i], alone) });
      });
    }, stops = [
      useGuide.subscribe((s, p) => { if (s.light !== p.light) hear(); }),
      useLife.subscribe((s, p) => {
        if (s.shown !== p.shown || s.lit !== p.lit) hear();
        // somebody else has repaired something right here: that is light for whoever stands beside them as well
        if (s.all !== p.all) for (const { id, spots } of DISTRICTS) { const a = p.all.find((e) => e.id === id)?.lit, b = s.all.find((e) => e.id === id)?.lit; if (a && b) for (const e of spots) if ((b[e.id] ?? 0) > (a[e.id] ?? 0) && Math.hypot(e.x - ready.mover.x, e.z - ready.mover.z) < BESIDE) { alone = false; if (!lightUp(id, e.id, true) && !hand.current.delete(e.id)) chain.beside(e); alone = true; } }
      }),
    ];
    for (const [i, d] of was.entries()) { field.set(d.id, d.levels, true, d.lit); ready.view.revival?.keep(d.id, roundOf(DISTRICTS[i], d.lit)); }
    return () => { for (const stop of stops) stop(); ready.extras.splice(ready.extras.indexOf(chain), 1); chain.dispose(); run.current = null; useLife.setState({ moment: null }); };
  }, [ready, test]);
  /** Whoever walks by brings the light as well: how far they have come stands in their save. */
  useEffect(() => {
    if (!ready?.view.districts || test) return; let own: Walked | null = null, ends = 0;
    const w = walk.current = new LightWalk(ready, {
      keep: (walked) => { own = walked; useGuide.getState().mark({ walked }); }, wave: (wave) => useLife.setState({ wave }),
      show: (p, first) => { if (first) setNote(tr('{place}: Die Lichtshow ist zurück.', { place: tr(p.title) })); },
      whole: (d) => { run.current?.finale(d, 1); ends = window.setTimeout(() => setNote(tr('{place} ist ganz erkundet und leuchtet überall. Weiter geht es, so oft Du willst.', { place: tr(d.name) })), WHOLE * 1000); },
    }), recall = () => { const { walked } = useGuide.getState(), asleep = !!useLife.getState().shown; if (walked !== own) w.recall(walked, asleep); }, left = () => { if (document.visibilityState === 'hidden') w.save(); };
    recall(); w.off = !!useLife.getState().shown; ready.extras.push(w); document.addEventListener('visibilitychange', left);
    const stops = [useGuide.subscribe((s, p) => { if (s.walked !== p.walked) recall(); }), useLife.subscribe((s, p) => { if (!!s.shown !== !!p.shown) { w.save(); own = null; recall(); } })];
    return () => { clearTimeout(ends); document.removeEventListener('visibilitychange', left); for (const stop of stops) stop(); ready.extras.splice(ready.extras.indexOf(w), 1); w.dispose(); walk.current = null; };
  }, [ready, test]);
  /** A district that somebody has brought back alone pays once, after the fireworks. */
  const due = useGuide((s) => lightDue(s.light, s.found, told, live));
  useEffect(() => {
    if (!ready || test || !due) return;
    const n = window.setTimeout(() => void takeLight(due).then((r) => { if (r.n) setNote(tr('{place} leuchtet wieder. +{n} Credits', { place: tr(DISTRICTS.find((d) => d.id === due)!.name), n: r.n })); }), 14_000); return () => clearTimeout(n);
  }, [ready, test, due]);
  /** Shows the admin what a repair does, one place after the other, on a square that is dark otherwise. */
  const tryRepair = (d: District) => {
    if (!ready) return; const { shown, lit } = useLife.getState(), had = shown ? lit : {}, { x, z } = ready.mover, away = (s: { x: number; z: number }) => Math.hypot(s.x - x, s.z - z), show = (on: Lit) => useLife.setState({ shown: ownLife(Object.fromEntries(Object.keys(on).map((s) => [lightKey(d.id, s), 1]))).find((o) => o.id === d.id)!.levels, lit: on });
    const spot = d.spots.filter((s) => !had[s.id]).sort((a, b) => away(a) - away(b))[0] as (typeof d)['spots'][number] | undefined; if (!spot) { setNote('Hier ist nichts mehr kaputt. Such Dir etwas anderes.'); return; }
    const go = () => { show({ ...had, [spot.id]: 1 }); setNote(spot.done); };
    show(had); useCheats.getState().set({ open: false });
    // a few steps back, to see what happens around it
    if (away(spot) < 25) go(); else travel({ x: spot.x, z: spot.z + 9 }, Math.PI, () => setTimeout(go, 800));
  };
  const showLife = () => {
    if (!ready) return; const { id } = DISTRICTS[0], show = (n: number) => { const shown = PREVIEW[Math.min(3, n)]; ready.view.districts?.set(id, shown, n === 0); useLife.setState({ shown, lit: {} }); if (n) ready.view.revival?.celebrate(id); };
    useCheats.getState().set({ open: false });
    travel({ x: AWAKENING_SPOT.x - 9, z: AWAKENING_SPOT.z + 12 }, Math.PI * 0.8, () => { show(0); play({ ...AWAKENING, rule: show }, AWAKENING_SPOT, () => { show(3); setNote('Vorschau: So sieht der Platz aus, wenn alles geschafft ist. Zurück geht es unter Admin, Welt, Stadtaufbau.'); }, undefined, true); });
  };
  const leads = useCallback((x: number, z: number) => { const all = duties.flatMap((m) => goalOf(dutyOf(m), x, z) ?? []); return goalOf({ id: '', stops: all, inOrder: false } satisfies Duty, x, z); }, [duties]);
  /** For the admin: it begins at once on the next square, only here. */
  const tryFest = (kind: Kind) => {
    if (!ready?.fest) return; useCheats.getState().set({ open: false }); const { x, z } = ready.mover, to = FESTS.reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a)), [sx, sz] = to.way;
    travel({ x: sx, z: sz }, Math.atan2(to.x - sx, to.z - sz), () => ready.fest?.preview(to.id, kind));
  };
  const tell = useCallback((told: Told | null) => { if (!world.current) return; covered.current = !!told; world.current.listen(!told); setTalk(told && { told }); }, []);
  const tale = useTale(test ? null : ready, { play, tell, note: setNote, covered }); useEffect(() => { story.current = tale; });
  const poll = useGuide((s) => s.poll), polled = usePoll(test ? null : ready, covered), counted = useCount(test ? null : ready, others, !!polled || !!note);
  const lobby = useLobby(test ? null : ready, { note: setNote, covered, walk, off: !!film || !!duel || previews });
  // the next film begins with the card of the one before gone
  const tellers = !!talk && 'told' in talk; useLayoutEffect(() => { if (!ready || !tellers) return; ready.listen(false); return () => ready.listen(true); }, [ready, tellers]);
  const navi = useNavi(ready, atlas, useCallback((place: string) => setNote(tr('Du bist da: {place}', { place: tr(place) })), []));
  /** what somebody is doing leads there */
  const target = () => { if (!ready) return null; const { x, z } = ready.mover, j = errand?.job; return j ? j.leads(x, z) : way ?? leads(x, z) ?? tale.tale?.goal ?? null; };
  const undress = useRef(async (_on: boolean) => {}), aims = useRef(target); useEffect(() => { aims.current = target; });
  // what the line of light in the kerb says
  useEffect(() => {
    if (!ready || !navi) return;
    const line = new KerbLine({ navi, light: () => ready.light, goal: () => aims.current(), dark: () => (test ? [] : openSpots(mineNow()).map((o) => o.spot)), foes: () => { const { beaten } = useScenes.getState(); return rivals?.places.filter((r) => !beaten.includes(r.id)) ?? []; }, onFull: () => setNote('Lichtlauf! Solange Du auf der Linie am Bordstein rennst, bist Du schneller.') });
    ready.extras.push(line); return () => { ready.extras.splice(ready.extras.indexOf(line), 1); line.dispose(); };
  }, [ready, navi, rivals, test]);
  useEffect(() => { if (ready && !test) void refresh(); }, [ready, test]);
  /** said once each time the line breaks: what is earned from here on is not handed in later */
  const was = useRef(live);
  useEffect(() => { if (ready && !test && known && was.current && !live) setNote('Offline: Was Du jetzt verdienst, gilt nur in diesem Browser.'); was.current = live; }, [ready, test, known, live]);
  const token = useProfile((s) => (s.problem ? null : s.token));
  useEffect(() => { others?.sign(token); }, [others, token]);
  useEffect(() => { others?.connect(together); }, [others, together]);
  // a film or a fight has the place to itself
  useEffect(() => { others?.hide(!!duel || !!film); }, [others, duel, film]);
  // the browser keeps the Escape that lets a caught mouse go, so that is what opens the menu
  useEffect(() => {
    let caught = !!document.pointerLockElement;
    const change = () => { const had = caught; caught = !!document.pointerLockElement; if (ready?.camera.up) return; if (!caught && ready?.mouseFree) { setNote('Maus frei. Mausrad drücken oder in die Stadt klicken, und es geht weiter.'); return; } if (had && !caught && document.hasFocus() && !covered.current && !useCheats.getState().open) openMenu(); };
    document.addEventListener('pointerlockchange', change); return () => document.removeEventListener('pointerlockchange', change);
  }, [openMenu, ready]);
  // a mouse that is caught cannot reach the panel
  useEffect(() => { if (panel && document.pointerLockElement) document.exitPointerLock(); }, [panel]);
  /** where the admin was before the last jump */
  const [before, setBefore] = useState<{ x: number; z: number; heading: number } | null>(null);
  const travel = (to: { x: number; z: number }, heading: number, then?: () => void) => {
    if (ready) { const { x, z, heading: was } = ready.mover; setBefore({ x, z, heading: was }); }
    setNote('Der Ort wird geladen.');
    void ready?.jumpTo(to.x, to.z, heading).then((there) => { setNote(null); if (there) { closeMap(); then?.(); } }, () => setNote('Der Ort ließ sich nicht laden.'));
  };
  /** At the desk of the space port: a part goes in, somebody is led to where one lies, puts the suit on, or leaves Berlin. */
  const install = (p: Part) => { const r = useRocket.getState(), step = next(r); if (step.do !== 'build' || step.part !== p) return; r.mark({ built: r.built + 1 }); setDock(false); site.current?.install(); audio.play('land'); window.setTimeout(() => audio.play('hitEnergy'), 500); window.setTimeout(() => audio.play('combo'), 3200); setNote(tr('{part} eingebaut. {n} von {all} Teilen.', { part: tr(p.name), n: r.built + 1, all: PARTS.length })); };
  const seek = (p: Part) => { if (!ready || !('find' in p.how)) return; const [x, z] = p.how.find, a = p.id.length * 1.7; setDock(false); setNote(p.hint); navi?.start({ name: `${tr('Suchgebiet')}: ${tr(p.name)}`, x: x + Math.sin(a) * 30, z: z + Math.cos(a) * 30 }, ready.mover.x, ready.mover.z); };
  const refuel = async () => { const { built, fuel, mark } = useRocket.getState(); if (built < PARTS.length || fuel >= 100) return false; const why = await pay('rocket-fuel', FUEL.price); if (why) { setNote(why); setDock(false); return false; } mark({ fuel: 100 }); audio.play('whoosh'); return true; };
  const fuelUp = useRef(refuel); useEffect(() => { fuelUp.current = refuel; });
  const suitUp = async (on: boolean) => { if (!ready) return; space.on = on; const there = await ready.dress(avatarConfig(useStoryAvatar.getState().avatar)).catch(() => false); if (!there) { space.on = !on; return; } useRocket.getState().mark({ suited: on }); audio.play('whoosh'); }; useEffect(() => { undress.current = suitUp; });
  const takeOff = (to: End) => {
    if (!ready || next(useRocket.getState()).do !== 'fly') return; setDock(false);
    const leave = () => { const gone = depart(useRocket.getState(), to); if (!gone) return; useRocket.getState().mark(gone); void go(`/flug/${to}`); };
    if (!filmed() || !site.current?.there) { leave(); return; }
    // what comes next is fetched while the film is on
    void import('./FlightScreen').catch(() => {}); let gone = false; covered.current = true; setNote(null); play({ ...LAUNCHING, live: (s) => { site.current?.play(s); if (s >= LEFT && !gone) { gone = true; leave(); } } }, PORT_SPOT, () => { if (!gone) { gone = true; leave(); } });
  };
  /** Somebody is appointed before the palace, or sees that once more. From far away they are taken there, and back again afterwards. */
  const swear = () => {
    const w = ready, show = palace.current, { n, due } = deedNow(); if (!w || !show || !n || sworn.current || covered.current || task.current || w.dials || w.seated || w.aboard || w.cheats.fly || w.brawl?.active) return;
    const { x, z, heading } = w.mover, far = !show.ready || Math.hypot(LAWN.x - x, LAWN.z - z) > 60, says = OFFICES[n].says, back = lawnAt(0, -26), light = () => w.view.celebrate?.(back.x, back.z); sworn.current = true;
    const end = (seen: boolean) => {
      show.film(null); sworn.current = false; if (world.current !== w) return; const { films, mark } = useScenes.getState();
      if (seen && due) { mark({ films: [...films, ...upTo(n)] }); w.press?.report('office'); } const tell = () => { if (seen && !filmed()) setNote(says); }; const home = () => { if (world.current !== w) return; if (w.paused) window.setTimeout(home, 50); else travel({ x, z }, heading, tell); }; if (far) home(); else tell();
    };
    const roll = () => { if (!filmed()) { audio.play('gong'); light(); end(true); return; } let party = false; covered.current = true; setNote(null); play({ ...appointment(n), live: (s) => { show.film(s); if (s >= OFFICE_CUES.party && !party) { party = true; light(); } } }, { ...show.at, tilt: 0 }, end); };
    if (!far) { roll(); return; }
    // the lawn, the palace and the certificate have to be there first
    const spot = lawnAt(0, front(SIZES[n]) + 3.5), since = performance.now(), wait = () => { if (world.current !== w) { sworn.current = false; return; } const { here, all } = w.chunks.near(LAWN.x, LAWN.z), late = performance.now() - since > 15_000; if (show.ready && (here >= all || late)) roll(); else if (late) { setNote('Der Ort ließ sich nicht laden.'); end(false); } else window.setTimeout(wait, 120); };
    setNote('Der Amtsschimmel wird gesattelt.'); void w.jumpTo(spot.x, spot.z, LAWN.yaw + Math.PI).then((there) => { if (there) wait(); else sworn.current = false; }, () => { sworn.current = false; setNote('Der Ort ließ sich nicht laden.'); });
  };
  /** They wait with the press before the chancellery until something has been agreed on: the film about the long night. */
  const waitNight = () => {
    const w = ready, show = nights.current; if (!w || !show || covered.current || task.current || w.dials || w.seated || w.aboard || w.cheats.fly || w.brawl?.active) return;
    if (!show.awake) { setNote('Im Kanzleramt ist noch kein Licht. Verhandelt wird trotzdem, man sieht es nur nicht.'); return; }
    covered.current = true; setNote(null); play({ ...NIGHT, live: (seconds, part, lens) => show.film({ part, seconds, lens }) }, { ...show.at, tilt: 0 }, (seen) => { show.film(null); const { films, mark } = useScenes.getState(); if (seen && !films.includes('night')) mark({ films: [...films, 'night'] }); if (!cinematics.allowed) setNote('Man hat sich geeinigt: Man trifft sich wieder.'); }, undefined, true);
  };
  /** Nothing else has the player right now. */
  const idle = () => { const w = ready; return !!w && !covered.current && !task.current && !w.dials && !w.seated && !w.aboard && !w.under.on && !w.cheats.fly && !w.brawl?.active && w.mover.grounded; };
  /** The news of the day, in the studio over Potsdamer Platz or in the same one above the player. False where there is no air for it. */
  const showLage = async (): Promise<boolean> => {
    const w = ready, show = lages.current; if (!w || !show || !idle()) return false; const day = dayOf(w.now), { see } = useDiary.getState();
    if (!cinematics.allowed) { see(day); setNote(newsOf(day).top.says); return true; }
    const at = await show.call(() => ({ x: w.mover.x, y: w.mover.y, z: w.mover.z, heading: w.camera.yaw }), () => world.current === w && idle()); if (!at) return false;
    see(day); covered.current = true; setNote(null); play({ ...lageFilm(newsOf(day), at.up, at.off), live: (seconds, part, lens) => show.film({ part, seconds, lens }) }, { x: at.x, y: at.y, z: at.z, yaw: at.yaw, tilt: 0 }, () => show.film(null), undefined, true); return true;
  };
  useLage(test ? null : ready, others, () => idle() && !panel && useScenes.getState().arrived, showLage);
  useEffect(() => { swears.current = swear; waitUp.current = waitNight; seeLage.current = () => void showLage(); });
  /** in front of the board of a famous place, looking at it */
  const jump = (place: string) => {
    if (place === 'raumhafen') { travel({ x: EXIT.x, z: EXIT.z + 9 }, Math.PI); return; }
    const ring = ARENAS.find((a) => place === `arena-${a.id}`); if (ring) { travel({ x: ring.x + Math.sin(ring.yaw) * 7, z: ring.z + Math.cos(ring.yaw) * 7 }, ring.yaw + Math.PI); return; }
    const roof = ROOFS.find((r) => place === `dach-${r.id}`); if (roof) { travel(roof.foot, roof.turn + Math.PI); return; }
    const down = DOORS.find((d) => place === `bahn-${d.id}`); if (down) { const { mouth: { x, z }, yaw } = down; travel({ x: x - Math.sin(yaw) * 3, z: z - Math.cos(yaw) * 3 }, yaw); return; }
    const b = BOARDS.find((e) => e.id === place)!, s = Math.sin(b.turn), c = Math.cos(b.turn);
    travel({ x: b.x + s * 1.6, z: b.z + c * 1.6 }, b.turn + Math.PI);
  };
  /** to where a chapter of the story begins */
  const toTale = (n: number) => { const at = [TALE_START, TALE_START, CABINET][n]; if (n > 3) travel(SWITCH.roof.foot, SWITCH.yaw, () => tale.to(n)); else if (at) travel({ x: at.x + Math.sin(at.yaw) * 2.2, z: at.z + Math.cos(at.yaw) * 2.2 }, at.yaw + Math.PI, () => tale.to(n)); else travel({ x: OFFICE.x, z: OFFICE.z }, Math.PI, () => tale.to(n)); };
  /** puts somebody in front of the player, or beside or behind them where a wall or a board is too near */
  const call = (id: string) => {
    const { mover: { x, z, heading }, ground } = ready!, y = (ground.height(x, z) ?? 0) + 1;
    const ways = [0, 1, -1, Math.PI].map((a) => { const s = Math.sin(heading + a), c = Math.cos(heading + a), d = ground.sweep(x, y, z, s, 0, c, FRONT, 0.3); return { d, x: x + s * d, z: z + c * d, heading: heading + a + Math.PI }; }), at = ways.find((w) => w.d >= ROOM) ?? ways[0];
    rivals!.call(id, at.x, at.z, at.heading); challenge({ ...RIVALS.find((r) => r.id === id)!, ...at });
  };

  const meet = (as: 'offer' | 'attack' | 'mask' | 'job') => { useCheats.getState().set({ open: false }); if (!meets.current?.send(as)) setNote('Gerade kommt hier niemand vorbei.'); };

  // they stay where they are while the map is open
  const mapped = open || above, people = useMemo(() => (mapped && rivals ? rivals.places : []), [mapped, rivals]);
  // a second finger never makes a click while the first one walks
  const act = () => world.current?.give('use'), USE = { onClick: act, onPointerDown: (e: PointerEvent) => { if (!e.isPrimary) act(); } };
  /** what is still needed while the city is seen from above lies over the map */
  const OVER = above && !open ? { visibility: 'visible' as const, zIndex: 31 } : undefined;
  const touch = device === 'touch', use = touch ? null : device === 'gamepad' ? (above ? 'LB / L1' : 'X / □') : 'E', does = thing && ('use' in thing ? thing.title : t('{thing} ansehen', { thing: t(thing.title) }));
  const arrives = film?.scene === ARRIVAL, still = useSettings((s) => s.graphics.reducedMotion) || chip.current?.software === true;
  return (
    <div className="mini-room absolute inset-0 select-none" data-mini={!maps ? 'none' : touch ? 'top' : 'corner'} data-testid="world" data-status={error ? 'error' : full ? 'live' : 'loading'}>
      <div ref={area} className="absolute inset-0 touch-none" />
      {/* nobody sees the world before the film that leads into it */}
      {error ? <div className="absolute inset-0 grid place-items-center bg-ink p-6"><div className="text-center" role="status"><p className="title text-3xl">{t(error)}</p><button type="button" className="btn btn-red mt-5" onClick={leave}>{t('Zurück')}</button></div></div>
        : test ? !ready && <FilmWait arena="brandenburg" label={t('Offene Welt')} title="Testfläche" />
          : landed0 && !still && !round ? !landed && <Descent built={built} share={loaded} full={full} done={full && !film} onGone={() => setLanded(true)} />
          : (arrives ? !rolling : !landed) && <LoadingMap key={round?.n} built={built} share={loaded} at={round ?? last ?? CITY_START} streets={atlas?.streets} calm={still} done={full && !arrives} onGone={() => setLanded(true)} />}
      {!full && !error && <button type="button" className="icon-btn absolute z-31 top-[calc(var(--safe-t)+0.75rem)] left-[calc(var(--safe-l)+0.75rem)]" data-sound="back" aria-label={t('Zurück')} onClick={leave}><Icon name="back" /></button>}
      {/* what lies under the large map cannot be reached with the keyboard */}
      {/* while the map of the loading screen is still over it, it is painted below that already: its first picture keeps the graphics chip busy for up to a fifth of a second */}
      {ready && <div className={landed || test || arrives ? 'contents' : 'absolute inset-0 isolate'} inert={(!landed && !test) || open || !!duel || !!film || !!asks || !!talk || !!rate || !!menu || office || !!dock || !!person || cut} style={{ visibility: duel || film || cut || mapped || facing ? 'hidden' : undefined }}>
        {scout && <ScoutHud scout={scout} count={NOTES.filter((n) => found.includes(n.id)).length} touch={touch} still={still} />}
        <div style={{ visibility: scout ? 'hidden' : undefined }} className="reports pointer-events-none absolute top-[calc(var(--safe-t)+0.75rem)] left-[calc(var(--safe-l)+0.75rem)] flex flex-col items-start gap-3 low:flex-row low:flex-wrap low:gap-2 low:max-w-[calc(100vw-var(--mini-top)-1.75rem-var(--safe-l)-var(--safe-r))] low:[&>header]:w-full">{/* never under the mini map, whose room is counted in map.css; on a low screen what hangs below stands side by side, or it would lie under the stick, and the wide sign of an event comes last, or a short one would stand before the head of the hero */}<header data-covers="self" className="flex flex-wrap items-center gap-3 whitespace-nowrap landscape:max-w-[calc(100vw-var(--mini-top)-1.75rem-var(--safe-l)-var(--safe-r))] landscape:gap-y-1.5 portrait:max-w-56 portrait:gap-2">
          <button type="button" className="icon-btn pointer-events-auto" data-sound="back" aria-label={t('Zurück')} onClick={openMenu}><Icon name="back" /></button>
          <button type="button" className="hero-now pointer-events-auto" style={{ '--accent': me.accent } as CSSProperties} aria-label={t('Figur')} data-testid="world-figure" onClick={ask}><HeroFace src={portraitUrl(STORY_HERO)} /><span className="label">{t('Figur')}</span>{!touch && !flies && <kbd className="key">{device === 'gamepad' ? 'RB / R1' : 'C'}</kbd>}</button>
          <span className="label bg-ink/70 px-3 py-1 text-[0.95rem] portrait:px-2">{test ? t('Testfläche') : <Short full={t('Besiegt: {n} von {all}', { n: beaten, all: RIVALS.length })} short={`${beaten}/${RIVALS.length}`} />}</span>
          {!test && <span className="label bg-ink/70 px-3 py-1 text-[0.95rem] portrait:px-2 text-gold" data-testid="world-credits"><Short full={t('{n} Credits', { n: credits })} short={`${credits} C`} /></span>}
          {!test && <EnergyChip />}
          {!test && <button type="button" className="label pointer-events-auto bg-ink/70 px-3 py-1 text-[0.95rem] portrait:px-2" aria-label={t('Ort bewerten')} title={t('Ort bewerten')} data-testid="world-rate" onClick={openRate}><span aria-hidden="true">👍💡</span>{device === 'keyboard' && <kbd className="key ml-2">B</kbd>}</button>}
          {!test && <button type="button" className="label pointer-events-auto bg-ink/70 px-3 py-1 text-[0.95rem] portrait:px-2" aria-label={t('Bürgeramt')} title={t('Bürgeramt')} data-testid="world-office" onClick={() => openOffice()}><span aria-hidden="true">🏛️</span><span className="ml-1.5 tabular-nums" title={t('Umfrage: {n} %', { n: poll })} data-testid="world-poll">{poll} %</span>{device === 'keyboard' && <kbd className="key ml-2">N</kbd>}</button>}
          {!test && !flies && <EmoteBar device={device} off={open || !!duel || !!film || !!asks || !!talk || !!rate || !!menu || office || !!dock || !!person || cut} onEmote={gesture} />}
          {!test && <button type="button" className="label pointer-events-auto bg-ink/70 px-3 py-1 text-[0.95rem] portrait:px-2" aria-pressed={together} title={t('Berlin mit anderen Spielern')} data-testid="world-online" onClick={() => useSettings.getState().patch('game', { online: !together })}><Short full={!together ? t('Offline: allein') : online === null ? t('Online: suche Server') : shard ? t('Berlin {shard}, {n} da', { shard, n: online }) : t('Spieler hier: {n}', { n: online })} short={!together ? 'Offline' : online === null ? 'Online …' : shard ? `${shard} · ${online}` : `Online ${online}`} /></button>}
        </header><div className="reports-list" data-covers>{!flies && !drives && <ControlTips world={ready} device={device} maps={maps} open={above} />}{polled ? <PollChip c={polled} /> : counted && <CountChip c={counted} />}{news && <NewsChip news={news} />}{!test && <FestChip world={ready} device={device} onEmote={flies ? undefined : gesture} onGo={navi ? (to) => navi.start(to, ready.mover.x, ready.mover.z) : undefined} />}{tale.tale && !errand && !way && <TaleChip tale={tale.tale} world={ready} onGo={navi ? (to) => navi.start(to, ready.mover.x, ready.mover.z) : undefined} />}{!test && !flies && !drives && !errand && !way && !news && <OfficeChip keys={device === 'keyboard'} onGo={swear} />}{!test && !errand && !way && <LifeChip at={standing} onOpen={openLife} />}{lobby && !flies && !drives && !errand && !way && <LobbyChip hunt={lobby} world={ready} onGo={navi ? (to) => navi.start(to, ready.mover.x, ready.mover.z) : undefined} />}{way && <WayChip name={way.name} far={() => Math.round(Math.hypot(way.x - ready.mover.x, way.z - ready.mover.z))} />}{errand && <JobChip job={errand.job} at={() => ready.mover} />}{navi?.goal && <NaviChip navi={navi} world={ready} />}{DevSite && !test && <Suspense><DevSite.Chip world={ready} onGo={(to) => travel(to, to.heading)} onOpen={openSite} /></Suspense>}{/* side by side on a low screen, or they would lie under the stick */}<div className="flex flex-col items-start gap-3 low:flex-row low:gap-2 empty:hidden">{!!duties.length && <MissionChip all={duties} at={() => ready.mover} />}{others && online !== null && <PersonChip others={others} keys={device === 'keyboard'} onOpen={openPerson} />}</div>{riding && <WayChip title="Cyber-Taxi" name={trip} far={() => { const { x, z } = ready.view.life!.taxi.goal; return Math.round(Math.hypot(x - ready.mover.x, z - ready.mover.z)); }} />}</div></div>
        {/* the hints below take two rows on a narrow screen */}
        <div data-covers style={OVER} className={`use-row pointer-events-none absolute inset-x-0 grid place-items-center px-4 ${touch && above ? 'bottom-[calc(var(--safe-b)+0.8rem)] pl-[10rem] landscape:pr-[9rem]' : touch ? 'bottom-[calc(var(--safe-b)+4.2rem)] portrait:bottom-[calc(var(--safe-b)+13rem)] landscape:px-[12rem]' : above ? 'bottom-[calc(var(--safe-b)+6.9rem)]' : 'bottom-[calc(var(--safe-b)+4.2rem)] max-[1100px]:bottom-[calc(var(--safe-b)+5.8rem)]'}`} aria-live="polite">
          {ready.brawl && !read && <div className="mb-2"><BrawlBar brawl={ready.brawl} /></div>}
          {read ? <div className="sheet max-w-md px-5 py-4" data-testid="world-text"><h2 className="title text-xl">{t(read.title)}</h2><p className="mt-1 leading-snug">{t(read.text)}</p><button type="button" className="btn pointer-events-auto mt-3" style={THUMB} {...USE}>{use && <kbd className="key">{use}</kbd>}{t('Schließen')}</button></div>
            : thing && (!touch || above) && !drives ? <button type="button" className={`btn pointer-events-auto ${touch ? 'text-[1.05rem]!' : ''}`} data-testid="world-use" {...USE}>{use && <kbd className="key">{use}</kbd>}{does}</button> : null}
        </div>
        {/* in the corner, on the mini map: in the middle it would lie over what is driven */}
        {drives && <div style={OVER} className={`pointer-events-none absolute flex flex-col items-center gap-2 ${above && !touch ? 'bottom-[calc(var(--safe-b)+6.9rem)] left-1/2 -translate-x-1/2' : touch && above ? 'bottom-[calc(var(--safe-b)+0.6rem)] left-1/2 -translate-x-1/2 portrait:bottom-[calc(var(--safe-b)+11.5rem)]' : touch ? 'bottom-[calc(var(--safe-b)+0.6rem)] left-1/2 -translate-x-1/2' : 'right-[calc(var(--safe-r)+0.75rem)] bottom-[calc(var(--safe-b)+1rem)]'}`}>
          <Dials world={ready} kind={drives} slim={touch} />{thing && (!touch || above) && !read && <button type="button" className="btn pointer-events-auto" data-testid="world-use" {...USE}>{use && <kbd className="key">{use}</kbd>}{does}</button>}
        </div>}
        {maps && <MiniMap atlas={atlas} world={ready} rivals={rivals} others={others} where={where} onWhere={setWhere} job={errand?.job ?? null} goal={(x, z) => leads(x, z) ?? navi?.goal ?? tale.tale?.goal ?? null} navi={navi} onOpen={openMap} onAbove={() => ready.give('map')} />}
        {touch ? (
          <WorldTouch above={above && !open} world={ready} flies={flies || !!scout || isSky(drives)} act={thing && !read ? { says: does!, fight: 'use' in thing, ...USE } : null} />
        ) : (
          <KeyList keys={(KEYS[device] as readonly (readonly [string, string])[]).flatMap<readonly [string, string]>((k) => ((flies || !!scout || isSky(drives)) && k[1] === 'Springen' ? FLY[device] : drives && k[1] === 'Springen' ? [[k[0], 'Handbremse, Drift']] : drives && k[1] === 'Rennen' ? [[k[0], 'Turbo']] : drives && k[1] === 'Gehen' ? [[k[0], 'Gas, Bremse, Lenken']] : maps || k[1] !== 'Karte' ? [mine(device, k)] : []))} />
        )}
        {showFps && <div ref={fps} className="pointer-events-none absolute top-[calc(var(--safe-t)+4px)] left-1/2 -translate-x-1/2 bg-ink/70 px-2 text-[0.8rem] tabular-nums" />}
      </div>}
      {ready && admin && !mapped && !duel && !film && !asks && !talk && !rate && !menu && !office && !dock && !person && <CheatPanel tabs={test ? WORLD_TABS.slice(0, 1) : WORLD_TABS}>{(tab) => <WorldCheats tab={tab} {...(!test && { onGo: (to) => travel(to, to.heading), onBack: before && (() => travel(before, before.heading)), onLife: showLife, onRepair: tryRepair, onFest: tryFest, onCount: (won: Result | undefined) => { useCheats.getState().set({ open: false }); useTally.setState({ preview: won }); }, onNews: (film: boolean) => { useCheats.getState().set({ open: false }); ready.press?.preview(film); }, onTale: toTale, onVisit: (v) => { useCheats.getState().set({ open: false }); travel(v, v.heading, () => setRead({ id: 'visit', x: v.x, y: 0, z: v.z, title: v.title, text: v.text })); }, onJump: jump, onCall: call, onClear: () => rivals?.clear(), onMeet: meet })} />}</CheatPanel>}
      {ready && mapped && <WorldMap live={!open} onTurn={maps ? turnMap : undefined} atlas={atlas} world={ready} where={where} rivals={people} onClose={closeMap} onJump={admin ? jump : undefined} onVisit={admin ? (p) => travel(p, p.heading) : undefined} fare={fly} navi={navi} task={target} />}
      {ready && rivals && film && <CityFilmView world={ready} gr={film.gr} spot={film.spot} scene={film.scene} cast={{ hero: STORY_PICK, rival: film.rival ? { id: film.rival, outfit: 0 } : undefined }} onStart={() => { rivals.away(); setRolling(true); setLanded(true); }} onDone={(seen) => { setFilm(null); film.then(seen); }} />}
      {ready && rivals && duel && !film && <StreetFightScreen {...duel} others={others} world={ready} rivals={rivals} films={!test} onEnd={walkOn} onBought={bought} />}
      {talk && ready && ('who' in talk ? <GuideCard done={beaten === RIVALS.length} onWay={lead} onTaxi={taxi} onLook={() => { ready.view.life!.parcel(talk.who); audio.play('tick'); }} job={errand ? { use: () => { giveUp(); endTalk(); } } : { kind: offer, use: () => { endTalk(); work(offer); } }} onClose={endTalk} /> : 'worker' in talk ? <WorkerCard who={talk.worker} crew={ready.view.life!.workers} onAct={worked} onClose={endTalk} /> : 'port' in talk ? <PortCard port={talk.port} drones={ready.view.life!.drones} onAct={flown} onClose={endTalk} /> : 'told' in talk ? <TaleCard key={talk.told.title ?? talk.told.lines[0].text} told={talk.told} onLine={(l) => tale.tale?.reads(l)} onClose={endTalk} /> : 'speech' in talk ? <Speech key={talk.speech.turns.map((n) => n.q.ask).join()} duel={talk.speech} show={speaks.current!} prize={talk.prize} onMove={(clip, seconds) => ready.emote(clip, seconds)} onWon={() => papers.current()} onAgain={speak} onClose={endTalk} /> : 'hours' in talk ? <Hours key={talk.hours.people.map((p) => p.wish.say[0]).join()} hours={talk.hours} show={serves.current!} prize={talk.prize} onWon={() => papers.current()} onAgain={serve} onClose={endTalk} /> : <FileCard {...talk.file} win={talk.win} onClose={endTalk} />)}
      {rate && ready && <PlaceCard {...rate} onClose={endRate} />}
      {person && ready && city && <PersonCard who={person} city={city} onClose={endPerson} />}
      {dock && ready && !error && <Modal title="Raumhafen Berlin-Mitte" wide onClose={() => setDock(false)}><RocketBoard first={dock === 'check' ? 'check' : undefined} onBegin={() => { useRocket.getState().mark({ begun: true }); audio.play('uiStart'); }} onBuild={install} onSeek={seek} onSuit={() => { void suitUp(!useRocket.getState().suited); }} onFuel={refuel} onChecked={() => { useRocket.getState().mark({ checked: true }); }} onFly={takeOff} /></Modal>}
      {office && ready && city && !error && <Modal title="Bürgeramt" wide onClose={closeOffice}><Office tab={tab} onTab={setTab} city={city} /></Modal>}
      {DevSite && ready && !test && <Suspense><DevSite.Places world={ready} hidden={!!film || !!duel} /></Suspense>}
      {DevSite && menu === 'site' && ready && !error && <Modal title="Baustelle" wide onClose={closeMenu}><Suspense><DevSite.Board here onGo={(to) => { closeMenu(); travel(to, to.heading); }} onPath={(path) => void go(path)} /></Suspense></Modal>}
      {menu === true && ready && !error && <Modal title="Einstellungen" wide onClose={closeMenu}>
        <div className="mb-4 grid gap-2 border-b border-edge pb-4 sm:grid-cols-2" data-testid="world-menu">
          <button type="button" className="btn btn-red" data-autofocus="" data-testid="world-stay" onClick={closeMenu}>{t('Weiterspielen')}</button>
          <button type="button" className="btn" data-sound="back" data-testid="world-leave" onClick={leave}>{t('Berlin verlassen, zum Hauptmenü')}</button>
          {!test && <button type="button" className="btn" data-testid="menu-office" onClick={() => { setMenu(false); setOffice(true); }}>{t('Zum Bürgeramt')}</button>}
          {!test && <button type="button" className="btn" data-testid="menu-rate" onClick={() => { setMenu(false); covered.current = false; openRate(); }}>{t('Ort bewerten, Idee hinterlassen')}</button>}
        </div>
        <SettingsPanel />
      </Modal>}
      {asks && !error && <HeroDialog onChoose={choose} onBack={asks === 'first' ? leave : shut} />}
      {ready && !test && <Unlocks quiet={mapped || !!duel || !!film || !!asks || !!talk || !!rate || !!menu || office || !!dock || !!person || cut} />}
      {/* upright it goes below the small map, across it stays between the count and the map */}
      {/* not over the card of a robot: what goes on in the city stands at the edge as well, once the talk is over */ note && !film && !facing && <p data-covers="self" className="label pointer-events-none absolute top-[calc(var(--safe-t)+4.4rem)] left-1/2 z-40 w-max max-w-[88vw] -translate-x-1/2 bg-ink/90 px-4 py-2 text-center portrait:top-[calc(var(--safe-t)+max(4.4rem,var(--mini-head)+0.6rem))] landscape:left-[58%] landscape:max-w-[44vw] [@media(max-height:500px)]:landscape:top-[calc(var(--safe-t)+7rem)]" role="alert">{t(note)}</p>}
    </div>
  );
}
