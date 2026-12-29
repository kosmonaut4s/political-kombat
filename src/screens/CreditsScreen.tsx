import { useCallback } from 'react';
import { useNavigate } from 'react-router';
import { Backdrop } from '@/components/ui/Backdrop';
import { Screen } from '@/components/ui/Screen';
import { useT } from '@/hooks/useT';

function H({ children }: { children: string }) { const t = useT(); return <h2 className="title mt-6 text-2xl first:mt-0">{t(children)}</h2>; }

export function CreditsScreen() {
  const go = useNavigate(), t = useT();
  return (
    <Screen title="Hinweise und Quellen" onBack={useCallback(() => void go('/menue'), [go])}>
      <Backdrop dim mood="quiet" />
      <div className="scroll flex-1 px-4 pb-8 sm:px-14">
        <div className="sheet max-w-3xl p-5 leading-relaxed text-paper/90 sm:p-7">
          <H>Satire</H>
          <p>{t('POLITICAL KOMBAT ist ein fiktives, satirisches Spiel. Handlungen, Texte, Technik-Namen und Spielwerte sind frei erfunden und bewerten keine reale Person. Keine Zeile im Spiel ist ein Zitat. Es gibt keine Tonaufnahmen und keine nachgeahmten Stimmen realer Personen; alle Rufe im Kampf sind synthetische Laute ohne Worte.')}</p>
          <p className="mt-2">{t('Die Darstellung ist Slapstick. Niemand blutet, und nach jedem Schlusswort stehen alle wieder auf. In den Einstellungen lassen sich statt der Namen erfundene Bezeichnungen anzeigen.')}</p>
          <p className="mt-2">{t('Das Projekt steht in keiner Verbindung zu den dargestellten Personen, zu Parteien, Behörden, Sendern oder anderen Spielen.')}</p>
          <p className="mt-2">{t('Die Figuren sind Karikaturen öffentlicher Personen. Keine dargestellte Person, Partei oder Behörde hat dieses Spiel geprüft, freigegeben oder unterstützt es; eine Verbindung zu ihnen besteht nicht. Das Spiel ist kostenlos und enthält keine Werbung, keine Käufe und keine Spendenaufrufe.')}</p>
          <p className="mt-2">{t('Credits sind Spielpunkte in diesem Browser: kein Geldwert, nichts zu kaufen, und mit den Browserdaten sind sie weg.')}</p>
          <H>Rechtlicher Hinweis</H>
          <p>{t('POLITICAL KOMBAT ist ein unabhängiges, fiktives satirisches Videospiel, geschaffen zur Unterhaltung und zum künstlerischen Ausdruck. Alle spielbaren Figuren sind fiktionalisierte, KI-generierte 3D-Darstellungen öffentlicher Personen. Alle Kämpfe, Animationen, Interaktionen und Spielszenarien sind vollständig fiktiv. Das Spiel stellt keine realen Ereignisse dar, deutet kein tatsächliches Verhalten an und schreibt den dargestellten Personen keine fiktiven Aussagen oder Handlungen zu. Kein Politiker, keine politische Partei, keine staatliche Institution und keine Organisation ist mit diesem Projekt verbunden, unterstützt es oder sponsert es. Das Spiel soll niemanden verleumden, bedrohen oder falsch darstellen. Alle Inhalte stehen im Zusammenhang politischer Parodie und Satire.')}</p>
          <H>Datenschutz</H>
          <p>{t('Das Spiel enthält keine Werbung, keine Analyse- oder Tracking-Dienste und keine Konten. Einstellungen, Spielstände und der selbst gewählte Online-Name liegen nur im lokalen Speicher dieses Browsers. Den Spielstand löscht ein Knopf in den Einstellungen; alles andere verschwindet, sobald du die Websitedaten dieses Spiels im Browser löschst.')}</p>
          <p className="mt-2">{t('Für eine einfache, anonyme Zählung sendet das Spiel Summen an den Server: Besuche, gestartete Kämpfe mit der gewählten Figur und erstellte Online-Räume. Damit auch eindeutige Besucher gezählt werden können, speichert der Browser eine zufällige, anonyme Kennung; der Server speichert davon nur einen gesalzenen Hash, keine IP-Adresse und kein Profil. Die IP-Adresse wird nur kurz zur Missbrauchsabwehr verarbeitet. Feedback wird ohne Konto und ohne Namen gespeichert, damit der Betreiber antworten kann; die Antwort ist nur in diesem Browser sichtbar.')}</p>
          <p className="mt-2">{t('Nur für Online-Kämpfe verbindet sich das Spiel mit einem Vermittlungsserver (Fly.io, Frankfurt). Übertragen werden der selbst gewählte Name, die gewählte Figur und Arena sowie die Tasteneingaben des Kampfes; davon speichert der Server nichts dauerhaft, und er kennt keine Ergebnisse. Wie jeder Server sieht er die IP-Adresse der Verbindung; der Hosting-Anbieter (GitHub Pages) und Fly.io können Zugriffe technisch protokollieren.')}</p>
          <H>Impressum und Kontakt</H>
          <p>{t('Verantwortlich für dieses nicht-kommerzielle Fan- und Satireprojekt: [Name, Anschrift und E-Mail werden vom Projektinhaber eingetragen]. Hinweise zu Rechten an Darstellungen bitte an diese Kontaktadresse; begründete Hinweise werden geprüft und beanstandete Inhalte gegebenenfalls entfernt.')}</p>
          <H>Altershinweis</H>
          <p>{t('Slapstick-Kämpfe ohne Blut und ohne Kriegswaffen. Eine amtliche Altersfreigabe (USK/IARC) liegt nicht vor; Eltern entscheiden selbst, ob das Spiel für ihre Kinder geeignet ist.')}</p>
          <H>3D-Figuren</H>
          <p>{t('Alle fünfzehn Figuren beruhen auf 3D-Modellen, die der Projektinhaber selbst mit KI-Unterstützung erstellt hat; sie wurden für das Spiel umgebaut, neu texturiert und mit Gelenken versehen. Bei Lindner lag nur die Form vor, die Farben sind selbst gemalt. Porträts sind Aufnahmen dieser Modelle aus dem Spiel.')}</p>
          <p className="mt-2">{t('Die Hände aller Figuren beruhen auf dem Handmodell der Godot XR Tools von Miodrag Sejic, genannt DigitalN8m4r3 (CC0).')}</p>
          <p className="mt-2">{t('Die fertigen Helden sind erfunden. Ihre Körper beruhen auf Modellen des MakeHuman-Teams (CC0). Haare von Elvaerwyn und Stiefel von Mindfront und punkduck stehen unter CC BY und wurden für das Spiel verändert.')} {t('Die Zirkusfiguren unter ihnen sind Typen aus dem politischen Betrieb und stellen keine wirkliche Person dar.')} <a className="underline underline-offset-4" href="assets/heroes/CREDITS.txt" target="_blank" rel="noreferrer">{t('Urheber und Lizenzen der Heldenteile')}</a></p>
          <p className="mt-2">{t('Die Passanten der offenen Welt beruhen auf der Microsoft Rocketbox Avatar Library (MIT-Lizenz, Copyright (c) 2020 Microsoft) und wurden für das Spiel umgewandelt.')} <a className="underline underline-offset-4" href="assets/people/LICENSE.txt" target="_blank" rel="noreferrer">{t('Lizenztext der Passanten')}</a></p>
          <H>Bewegungen</H>
          <p>{t('Gang, Stürze, Gesten, Tänze und Schwünge mit Requisiten beruhen auf Aufnahmen von Freiwilligen aus der Bewegungsdatenbank der Carnegie Mellon University, übertragen auf das Skelett des Spiels. Grundschläge, Tritte und Würfe sind selbst gezeichnet. Keine Bewegung stammt von einer dargestellten Person.')}</p>
          <p className="mt-2" lang="en">The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.</p>
          <H>Eigene Inhalte</H>
          <p>{t('Arenen, Requisiten, Texturen, Effekte, Musik und Geräusche werden vom Programmcode dieses Projekts erzeugt. Menübilder und Porträts sind Aufnahmen aus dem Spiel selbst.')}</p>
          <H>Berlin</H>
          <p>{t('Gebäude, Gelände, Straßen, Wasser, Bäume und Laternen der offenen Welt stammen aus amtlichen Daten des Geoportals Berlin (Datenlizenz Deutschland – Zero – Version 2.0) und wurden für das Spiel umgewandelt. Fassaden, Schilder und Licht sind erfunden.')}</p>
          <H>Software und Schrift</H>
          <p>{t('three.js, React, React Router, Zustand, Tailwind CSS und Workbox (MIT-Lizenz), Schrift Barlow von Jeremy Tribby (SIL Open Font License 1.1).')}</p>
          {import.meta.env.PROD && <p className="mt-2"><a className="underline underline-offset-4" href="licenses.md" target="_blank" rel="noreferrer">{t('Lizenztexte der verwendeten Software')}</a></p>}
        </div>
      </div>
    </Screen>
  );
}
