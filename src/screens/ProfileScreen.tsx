import { type FormEvent, type ReactNode, useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { Backdrop } from '@/components/ui/Backdrop';
import { Field } from '@/components/ui/fields';
import { Screen } from '@/components/ui/Screen';
import { useMusic } from '@/hooks/useMusic';
import { useT } from '@/hooks/useT';
import type { ProfileError } from '@/services/profile';
import { nickFits, PASSWORD_LEAST, useProfile } from '@/store/profile';
import { useProgress } from '@/store/progress';
import { useWallet } from '@/store/wallet';

const NICK_RULE = '3 bis 16 Zeichen: Buchstaben, Ziffern, Leerzeichen, Punkt und Striche.';
const SAYS: Record<ProfileError, string> = {
  taken: 'Diesen Nickname hat schon jemand. Nimm einen anderen.', nick: `Dieser Nickname geht nicht. ${NICK_RULE}`,
  login: 'Nickname oder Passwort stimmt nicht. Ohne Passwort geht ein Profil nur in dem Browser auf, in dem es angelegt wurde.', token: 'Du bist hier abgemeldet. Melde Dich neu an.',
  old: 'Das bisherige Passwort stimmt nicht.', password: 'Das Passwort braucht mindestens 8 Zeichen.', rate: 'Zu viele Versuche. Bitte später noch einmal.',
  'no-password': 'Lege zuerst ein Passwort fest, sonst kommst Du nie wieder in Dein Profil.', away: 'Der Server ist gerade nicht erreichbar. Bitte später noch einmal.',
};
const BOX = 'w-full max-w-96 bg-[#232730] px-3 py-2 text-lg';

/** One step with a button: what goes wrong is said below it, and nothing can be sent twice. */
function Form({ go, done, button, children, red = false, ready = true }: { go: () => Promise<ProfileError | null>; done?: string; button: string; children?: ReactNode; red?: boolean; ready?: boolean }) {
  const [busy, setBusy] = useState(false), [note, setNote] = useState<{ bad: boolean; text: string } | null>(null), t = useT();
  const send = (e: FormEvent) => {
    e.preventDefault(); if (busy || !ready) return;
    setBusy(true); setNote(null);
    void go().then((error) => setNote(error ? { bad: true, text: SAYS[error] } : done ? { bad: false, text: done } : null)).finally(() => setBusy(false));
  };
  return (
    <form className="grid justify-items-start gap-2" onSubmit={send}>
      {children}
      <button type="submit" className={red ? 'btn btn-red' : 'btn'} disabled={busy || !ready}>{t(busy ? 'Einen Moment …' : button)}</button>
      {note && <p role={note.bad ? 'alert' : 'status'} className={note.bad ? 'text-signal' : 'text-gold'}>{t(note.text)}</p>}
    </form>
  );
}
const Text = ({ label, value, onChange, kind = 'text', auto, focus = false }: { label: string; value: string; onChange: (v: string) => void; kind?: 'text' | 'password'; auto: string; focus?: boolean }) => {
  const t = useT();
  return <label className="grid w-full gap-1"><span className="label text-mute">{t(label)}</span><input className={BOX} type={kind} value={value} maxLength={kind === 'text' ? 16 : 128} autoComplete={auto} autoCapitalize="none" spellCheck={false} autoFocus={focus} data-autofocus={focus ? '' : undefined} onChange={(e) => onChange(e.target.value)} /></label>;
};

/** Before the game: who is playing? A nickname is enough. Whoever has a profile with a password gets it here as well. */
export function ProfileGate() {
  const go = useNavigate(), t = useT(), { register, login, rename, problem, nick: before } = useProfile();
  const [known, setKnown] = useState(problem === 'login'), [nick, setNick] = useState(before), [password, setPassword] = useState('');
  useMusic('menu');
  return (
    <Screen title="Spielerprofil" sub={known ? 'Anmelden' : 'Wie heißt Du im Spiel?'} onBack={useCallback(() => void go('/'), [go])}>
      <Backdrop dim mood="quiet" />
      <div className="scroll min-h-0 flex-1 px-3 pb-6 sm:px-14" data-testid="profile-gate">
        <div className="sheet mx-auto grid max-w-2xl gap-4 p-4 sm:p-6">
          {problem && <p role="alert" className="text-signal">{t(problem === 'taken' ? 'Den Nickname {name} hat inzwischen jemand anders. Wähle einen neuen, Dein Spielstand bleibt.' : 'Du bist auf diesem Gerät abgemeldet. Melde Dich neu an, Dein Spielstand hier bleibt.', { name: before })}</p>}
          <p className="leading-relaxed text-paper/85">{t(known ? 'Mit Nickname und Passwort bekommst Du Deinen Spielstand auf dieses Gerät.' : 'Ein Nickname reicht. Unter ihm wird Dein Spielstand im ganzen Spiel gespeichert. Ein Passwort kannst Du später im Profil festlegen.')}</p>
          {known
            ? <Form key="login" red button="Anmelden" ready={nick.trim().length > 2 && password.length >= PASSWORD_LEAST} go={() => login(nick, password)}><Text label="Nickname" value={nick} onChange={setNick} auto="username" focus /><Text label="Passwort" value={password} onChange={setPassword} kind="password" auto="current-password" /></Form>
            : <Form key="new" red button="Los geht’s" ready={nickFits(nick)} go={() => (problem === 'taken' ? rename(nick) : register(nick))}><Text label="Nickname" value={nick} onChange={setNick} auto="username" focus /><p className="text-[0.85rem] text-mute">{t(NICK_RULE)} {t('Andere Spieler sehen ihn. Nimm nicht Deinen echten Namen.')}</p></Form>}
          <button type="button" className="justify-self-start underline underline-offset-4 hover:text-paper" onClick={() => setKnown(!known)}>{t(known ? 'Neues Profil anlegen' : 'Ich habe schon ein Profil')}</button>
        </div>
      </div>
    </Screen>
  );
}

function Rename() {
  const { nick, rename } = useProfile(), [next, setNext] = useState(nick);
  return <Field label="Nickname" hint={NICK_RULE}><Form button="Nickname ändern" done="Gespeichert." ready={nickFits(next) && next.trim() !== nick} go={() => rename(next)}><Text label="Nickname" value={next} onChange={setNext} auto="username" /></Form></Field>;
}
function Password() {
  const { password, setPassword } = useProfile(), [old, setOld] = useState(''), [next, setNext] = useState('');
  return (
    <Field label="Passwort" hint={password ? 'Ein neues Passwort meldet alle anderen Geräte ab.' : 'Noch keins. Mit Passwort kommst Du auch auf anderen Geräten an Deinen Spielstand.'}>
      <Form button={password ? 'Passwort ändern' : 'Passwort festlegen'} done="Gespeichert." ready={next.length >= PASSWORD_LEAST && (!password || !!old)} go={async () => { const error = await setPassword(next, old); if (!error) { setOld(''); setNext(''); } return error; }}>
        {password && <Text label="Bisheriges Passwort" value={old} onChange={setOld} kind="password" auto="current-password" />}
        <Text label="Neues Passwort (mindestens 8 Zeichen)" value={next} onChange={setNext} kind="password" auto="new-password" />
      </Form>
    </Field>
  );
}

/** The player: name, password, and what the profile holds. */
export function ProfileScreen() {
  const go = useNavigate(), t = useT(), { nick, token, dirty, password, logout, remove, sync } = useProfile(), { fights, wins, story } = useProgress(), credits = useWallet((s) => s.credits), [sure, setSure] = useState(false);
  useMusic('menu');
  useEffect(() => { void sync(); }, [sync]);
  return (
    <Screen title="Spielerprofil" sub={nick} onBack={useCallback(() => void go('/menue'), [go])}>
      <Backdrop dim mood="quiet" />
      <div className="scroll min-h-0 flex-1 px-3 pb-6 sm:px-14" data-testid="profile">
        <div className="sheet max-w-4xl p-3 sm:p-6">
          <Field label="Spielstand" hint="Gilt für das ganze Spiel: Kämpfe, Story, Figur, Credits und Berlin."><p>{t('{wins} Siege in {fights} Kämpfen, {story} Kapitel, {credits} Credits', { wins, fights, story, credits })}</p><p role="status" data-testid="profile-state" className={token && !dirty ? 'text-gold' : 'text-mute'}>{t(token && !dirty ? 'Im Profil gespeichert.' : 'Bisher nur auf diesem Gerät. Das Profil folgt, sobald der Server antwortet.')}</p></Field>
          <Rename key={nick} />
          <Password />
          {password && <Field label="Abmelden" hint="Der Spielstand bleibt im Profil und verschwindet von diesem Gerät."><Form button="Abmelden" go={logout} /></Field>}
          <Field label="Profil löschen" hint="Löscht Nickname, Passwort und Spielstand für immer, auf dem Server und auf diesem Gerät.">
            {sure ? <div className="flex flex-wrap gap-2"><Form button="Wirklich löschen" go={remove} /><button type="button" className="btn self-start" onClick={() => setSure(false)}>{t('Abbrechen')}</button></div> : <button type="button" className="btn" onClick={() => setSure(true)}>{t('Profil löschen')}</button>}
          </Field>
        </div>
      </div>
    </Screen>
  );
}
