import { useCallback } from 'react';
import { useNavigate } from 'react-router';
import { Backdrop } from '@/components/ui/Backdrop';
import { Screen } from '@/components/ui/Screen';

const H = ({ children }: { children: string }) => <h2 className="title mt-6 text-2xl first:mt-0">{children}</h2>;

export function CreditsScreen() {
  const go = useNavigate();
  return (
    <Screen title="Hinweise und Quellen" onBack={useCallback(() => void go('/menue'), [go])}>
      <Backdrop dim mood="quiet" />
      <div className="scroll flex-1 px-4 pb-8 sm:px-14">
        <div className="sheet max-w-3xl p-5 leading-relaxed text-paper/90 sm:p-7">
          <H>Satire</H>
          <p>POLITICAL KOMBAT ist ein fiktives, satirisches Spiel. Handlungen, Texte, Technik-Namen und Spielwerte sind frei erfunden und bewerten keine reale Person. Keine Zeile im Spiel ist ein Zitat. Es gibt keine Tonaufnahmen und keine nachgeahmten Stimmen realer Personen; alle Rufe im Kampf sind synthetische Laute ohne Worte.</p>
          <p className="mt-2">Die Darstellung ist Slapstick. Niemand blutet, und nach jedem Schlusswort stehen alle wieder auf. In den Einstellungen lassen sich statt der Namen erfundene Bezeichnungen anzeigen.</p>
          <p className="mt-2">Das Projekt steht in keiner Verbindung zu den dargestellten Personen, zu Parteien, Behörden, Sendern oder anderen Spielen.</p>
          <H>Datenschutz</H>
          <p>Das Spiel überträgt keine Daten an uns. Einstellungen und Spielstände liegen nur in diesem Browser und lassen sich in den Einstellungen löschen.</p>
          <H>3D-Figuren</H>
          <p>Merkel, Scholz, Merz, Habeck, Söder, Weidel, Trump, Putin und Selenskyj beruhen auf 3D-Modellen des Projektinhabers, die für das Spiel umgebaut, neu texturiert und mit Gelenken versehen wurden.</p>
          <p className="mt-2">Bei allen anderen stammen Körper, Hautgrundlage, Anzug, Schuhe und Frisuren vom MakeHuman-Team, die Brillen von spamrakuen aus der MakeHuman-Community (alle CC0). Die Formen dieser Gesichter entstanden mit eigenen Reglerwerten, ohne Fotos zu verwenden.</p>
          <H>Bewegungen</H>
          <p>Schläge, Tritte, Stürze, Schritte, Haltungen und Jubel beruhen auf Aufnahmen von Freiwilligen aus der Bewegungsdatenbank der Carnegie Mellon University, übertragen auf das Skelett des Spiels. Keine Bewegung stammt von einer dargestellten Person.</p>
          <p className="mt-2" lang="en">The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.</p>
          <H>Eigene Inhalte</H>
          <p>Arenen, Requisiten, Texturen, Effekte, Musik und Geräusche werden vom Programmcode dieses Projekts erzeugt. Menübilder und Porträts sind Aufnahmen aus dem Spiel selbst.</p>
          <H>Software und Schrift</H>
          <p>three.js, React, React Router, Zustand, Tailwind CSS und Workbox (MIT-Lizenz), Schrift Barlow von Jeremy Tribby (SIL Open Font License 1.1).</p>
          {import.meta.env.PROD && <p className="mt-2"><a className="underline underline-offset-4" href="licenses.md" target="_blank" rel="noreferrer">Lizenztexte der verwendeten Software</a></p>}
        </div>
      </div>
    </Screen>
  );
}
