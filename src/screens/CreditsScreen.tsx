import { useCallback } from 'react';
import { useNavigate } from 'react-router';
import { IMPRINT, mailIn } from '@/app/imprint';
import barlow from '@/assets/fonts/Barlow-OFL.txt?url';
import ofl from '@/assets/fonts/OFL.txt?url';
import { Backdrop } from '@/components/ui/Backdrop';
import { Screen } from '@/components/ui/Screen';
import { useT } from '@/hooks/useT';
import { assetUrl } from '@/services/assetUrl';

function H({ children }: { children: string }) { const t = useT(); return <h2 className="title mt-6 text-2xl first:mt-0">{t(children)}</h2>; }

export function CreditsScreen() {
  const go = useNavigate(), t = useT();
  return (
    <Screen title="Hinweise und Quellen" onBack={useCallback(() => void go('/menue'), [go])}>
      <Backdrop dim mood="quiet" />
      <div className="scroll flex-1 px-4 pb-8 sm:px-14">
        <div className="sheet max-w-3xl p-5 leading-relaxed text-paper/90 sm:p-7">
          <H>Satire</H>
          <p>{t('POLITICAL KOMBAT ist ein fiktives, satirisches Spiel. Handlungen, Texte, Technik-Namen und Spielwerte sind frei erfunden und bewerten keine reale Person. Keine Zeile im Spiel ist ein Zitat. Die Stimmen der dargestellten Personen kommen nicht vor, weder aufgenommen noch nachgeahmt; alle Rufe im Kampf sind synthetische Laute ohne Worte.')}</p>
          <p className="mt-2">{t('Die Darstellung ist Slapstick. Niemand blutet, und nach jedem Schlusswort stehen alle wieder auf. In den Einstellungen lassen sich statt der Namen erfundene Bezeichnungen anzeigen.')}</p>
          <p className="mt-2">{t('Das Projekt steht in keiner Verbindung zu den dargestellten Personen, zu Parteien, Behörden, Sendern oder anderen Spielen.')}</p>
          <p className="mt-2">{t('Die Figuren sind Karikaturen öffentlicher Personen. Keine dargestellte Person, Partei oder Behörde hat dieses Spiel geprüft, freigegeben oder unterstützt es; eine Verbindung zu ihnen besteht nicht. Das Spiel ist kostenlos und enthält keine Werbung, keine Käufe und keine Spendenaufrufe.')}</p>
          <p className="mt-2">{t('Credits sind Spielpunkte in Deinem Profil: kein Geldwert und nichts zu kaufen.')}</p>
          <H>Rechtlicher Hinweis</H>
          <p>{t('POLITICAL KOMBAT ist ein unabhängiges, fiktives satirisches Videospiel, geschaffen zur Unterhaltung und zum künstlerischen Ausdruck. Alle spielbaren Figuren außer der eigenen Figur der Story sind fiktionalisierte, KI-generierte 3D-Darstellungen öffentlicher Personen. Alle Kämpfe, Animationen, Interaktionen und Spielszenarien sind vollständig fiktiv. Das Spiel stellt keine realen Ereignisse dar, deutet kein tatsächliches Verhalten an und schreibt den dargestellten Personen keine fiktiven Aussagen oder Handlungen zu. Kein Politiker, keine politische Partei, keine staatliche Institution und keine Organisation ist mit diesem Projekt verbunden, unterstützt es oder sponsert es. Das Spiel soll niemanden verleumden, bedrohen oder falsch darstellen. Alle Inhalte stehen im Zusammenhang politischer Parodie und Satire.')}</p>
          <H>Datenschutz</H>
          <p>{t('Das Spiel enthält keine Werbung und keine Dienste Dritter zur Auswertung. Einstellungen, Spielstand, die eigene Story-Figur und der Zugang zum Profil liegen im lokalen Speicher dieses Browsers. „Alle Daten löschen“ in den Einstellungen entfernt sie, ebenso alles andere, was hier beschrieben ist und in diesem Browser liegt.')}</p>
          <p className="mt-2">{t('Für das Spielerprofil speichert der eigene Server (Fly.io, Frankfurt) den Nickname, den Spielstand samt Aussehen und Namen der eigenen Figur, die Zeit der Anlage und der letzten Nutzung und, wenn Du eines festlegst, einen Prüfwert Deines Passworts, nie das Passwort selbst. Eine E-Mail-Adresse wird nicht verlangt, ein vergessenes Passwort lässt sich deshalb nicht zurücksetzen. „Profil löschen“ entfernt alles davon sofort; in Sicherungen des Anbieters kann es noch einige Tage liegen.')}</p>
          <p className="mt-2">{t('Beim Öffnen des Hauptmenüs fragt das Spiel den eigenen Server (Fly.io, Frankfurt) nach Ankündigungen und zählt den Besuch. Gezählt werden außerdem gestartete Kämpfe mit der gewählten Figur und erstellte Online-Räume. Im Browser wird dafür nichts gespeichert. Damit niemand am selben Tag doppelt zählt, bildet der Server aus der IP-Adresse und der Browserkennung, die jede Anfrage mitbringt, mit einem zufälligen Schlüssel einen Prüfwert. Beides liegt nur im Arbeitsspeicher und wird um Mitternacht (UTC) verworfen. Übrig bleibt die Zahl. Eine Kennung aus älteren Fassungen löscht das Spiel beim Start.')}</p>
          <p className="mt-2">{t('Feedback wird ohne Konto und ohne Namen gespeichert, mit Text, Kategorie, Sprache, Spielversion und Zeit, bis der Betreiber es löscht. So ist eine Antwort möglich; sie ist nur in diesem Browser sichtbar.')}</p>
          <p className="mt-2">{t('Reaktionen und Ideen zu Orten in Berlin speichert derselbe Server mit Ort und Zeit zu Deinem Profil. Alle sehen nur, wie viele Reaktionen ein Ort hat. Den Text einer Idee und Deinen Nickname dazu liest nur der Betreiber. Du kannst beides jederzeit zurücknehmen; mit dem Profil wird alles davon gelöscht.')}</p>
          <p className="mt-2">{t('Credits, Sachen aus dem Laden, Angebote, eigene und angenommene Aufträge, Bewertungen und ausgeblendete Spieler speichert derselbe Server zu Deinem Profil. Angebote und Aufträge sehen andere mit Deinem Nickname. Jede Buchung, auch für Siege und Niederlagen, steht in einem Kassenbuch, das sich nicht ändern lässt. Löschst Du das Profil, bleiben ihre Zeilen ohne Namen unter einer zufälligen Nummer stehen. Eine Meldung enthält den Nickname, den Grund und den Text und bleibt beim Betreiber, auch wenn das Profil gelöscht ist. Abgeschlossene Aufträge verschwinden nach 30 Tagen.')}</p>
          <p className="mt-2">{t('Für Online-Kämpfe vermittelt derselbe Server den selbst gewählten Namen, die gewählte Figur und Arena sowie die Tasteneingaben an die Gegenseite. Davon speichert er nichts außer der Buchung der Credits. Wie jeder Server sieht er die IP-Adresse der Verbindung; zur Abwehr von Missbrauch hält er sie nach der letzten Anfrage noch gut eine Stunde im Arbeitsspeicher. GitHub Pages, wo das Spiel liegt, und Fly.io können Zugriffe technisch protokollieren.')}</p>
          <p className="mt-2">{t('Wer durch Berlin geht, ist dort mit bis zu 19 anderen zusammen. Solange die Stadt offen ist, gibt derselbe Server den Namen und das Aussehen der eigenen Figur und ihren Ort in der Stadt an alle weiter, die gerade dort sind.')}</p>
          <p className="mt-2">{t('In einem Kampf zwischen zwei Spielern gibt er auch die Eingaben an die andere Person weiter. Gespeichert wird davon nichts. Der Name ist für Fremde zu lesen: Nimm nicht Deinen echten. Wer das nicht möchte, schaltet oben in Berlin oder in den Einstellungen auf offline.')}</p>
          <p className="mt-2">{t('Wer wissen möchte, was gespeichert ist, oder eine Löschung wünscht, wendet sich an die Adresse unter „Impressum und Kontakt“ oder schreibt über „Feedback“. Beschwerden nimmt auch jede Datenschutzbehörde entgegen.')}</p>
          <H>Impressum und Kontakt</H>
          {IMPRINT.length > 0 ? (
            <>
              <p>{t('Verantwortlich für dieses nicht-kommerzielle Fan- und Satireprojekt:')}</p>
              <address className="mt-2 not-italic" translate="no">
                {IMPRINT.map((line) => <span key={line} className="block wrap-anywhere">{mailIn(line) ? <a className="underline underline-offset-4" href={`mailto:${mailIn(line)}`}>{line}</a> : line}</span>)}
              </address>
              <p className="mt-2">{t('Hinweise zu Rechten an Darstellungen bitte an diese Kontaktadresse; begründete Hinweise werden geprüft und beanstandete Inhalte gegebenenfalls entfernt.')}</p>
            </>
          ) : <p>{t('Verantwortlich für dieses nicht-kommerzielle Fan- und Satireprojekt: [Name, Anschrift und E-Mail werden vom Projektinhaber eingetragen]. Hinweise zu Rechten an Darstellungen bitte an diese Kontaktadresse und, solange sie fehlt, über „Feedback“ im Hauptmenü; begründete Hinweise werden geprüft und beanstandete Inhalte gegebenenfalls entfernt.')}</p>}
          <H>Altershinweis</H>
          <p>{t('Slapstick-Kämpfe ohne Blut und ohne Kriegswaffen. Eine amtliche Altersfreigabe (USK/IARC) liegt nicht vor; Eltern entscheiden selbst, ob das Spiel für ihre Kinder geeignet ist.')}</p>
          <H>3D-Figuren</H>
          <p>{t('Alle fünfzehn Figuren beruhen auf 3D-Modellen, die der Projektinhaber selbst mit KI-Unterstützung erstellt hat; sie wurden für das Spiel umgebaut, neu texturiert und mit Gelenken versehen. Bei Lindner lag nur die Form vor, die Farben sind selbst gemalt. Porträts sind Aufnahmen dieser Modelle aus dem Spiel.')}</p>
          <p className="mt-2">{t('Die Hände dieser fünfzehn Figuren beruhen auf dem Handmodell der Godot XR Tools von Miodrag Sejic, genannt DigitalN8m4r3 (CC0).')}</p>
          <p className="mt-2">{t('Die eigene Figur der Story beruht auf Körpern, Gesichtern, Haaren und Kleidung von MakeHuman (CC0) und stellt niemanden dar.')}</p>
          <p className="mt-2">{t('Die fertigen Helden sind erfunden. Ihre Körper beruhen auf Modellen des MakeHuman-Teams (CC0). Haare von Elvaerwyn und Stiefel von Mindfront und punkduck stehen unter CC BY und wurden für das Spiel verändert.')} {t('Die Zirkusfiguren unter ihnen sind Typen aus dem politischen Betrieb und stellen keine wirkliche Person dar.')} <a className="underline underline-offset-4" href={assetUrl('assets/heroes/CREDITS.txt')} target="_blank" rel="noreferrer">{t('Urheber und Lizenzen der Heldenteile')}</a></p>
          <p className="mt-2">{t('Die Passanten der offenen Welt beruhen auf der Microsoft Rocketbox Avatar Library (MIT-Lizenz, Copyright (c) 2020 Microsoft) und wurden für das Spiel umgewandelt.')} <a className="underline underline-offset-4" href={assetUrl('assets/people/LICENSE.txt')} target="_blank" rel="noreferrer">{t('Lizenztext der Passanten')}</a></p>
          <p className="mt-2">{t('Das Robotertaxi beruht auf dem Modell „Car Concept“ von Eric Chadwick, © 2024 Darmstadt Graphics Group GmbH (CC BY 4.0), nach einem freien Modell von Unity Fan. Es wurde für das Spiel verändert: ohne Logos, in Platten zerlegt, mit neuen Oberflächen und Lichtern.')} <a className="underline underline-offset-4" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a></p>
          <H>Bewegungen</H>
          <p>{t('Gang, Stürze, Gesten, Tänze und Schwünge mit Requisiten beruhen auf Aufnahmen von Freiwilligen aus der Bewegungsdatenbank der Carnegie Mellon University, übertragen auf das Skelett des Spiels. Grundschläge, Tritte und Würfe sind selbst gezeichnet. Keine Bewegung stammt von einer dargestellten Person.')}</p>
          <p className="mt-2" lang="en">The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.</p>
          <H>Eigene Inhalte</H>
          <p>{t('Arenen, Requisiten, Effekte, Musik und ein Teil der Geräusche werden vom Programmcode dieses Projekts erzeugt. Schläge, Schritte, Wetter, Stadt und Fahrzeuge beruhen auf freien Aufnahmen (CC0) von Freesound aus der Sammlung FSD50K, die Menschenmengen zum Teil von BerlinGameScene.com. Den Einschlag nach dem Druck auf „Fight“ und die Vorlage der 3D-Menüleiste hat der Projektinhaber beigesteuert. Logo und App-Symbol sind mit KI erstellt. Menübilder und Porträts sind Aufnahmen aus dem Spiel selbst.')}</p>
          <H>Berlin</H>
          <p>{t('Gebäude, Gelände, Straßen, Wasser, Bäume und Laternen der offenen Welt stammen aus amtlichen Daten des Geoportals Berlin (Datenlizenz Deutschland – Zero – Version 2.0) und wurden für das Spiel umgewandelt. Fassaden, Schilder und Licht sind erfunden.')}</p>
          <p className="mt-2">{t('Die Weltkarte der Weltzeituhr beruht auf Natural Earth (gemeinfrei).')}</p>
          <p className="mt-2">{t('Der goldene Widder beruht auf dem Scan einer antiken Skulptur aus dem Archiv „Three D Scans“ von Oliver Laric.')}</p>
          <H>Software und Schrift</H>
          <p>{t('three.js, React, React Router, Zustand, Tailwind CSS und Workbox (MIT-Lizenz), Schrift Barlow von Jeremy Tribby, für Russisch Sofia Sans Condensed von The Sofia Sans Project Authors (beide SIL Open Font License 1.1).')}</p>
          <p className="mt-2"><a className="underline underline-offset-4" href={ofl} target="_blank" rel="noreferrer">{t('Lizenztext der Schrift Sofia Sans')}</a></p>
          <p className="mt-2"><a className="underline underline-offset-4" href={barlow} target="_blank" rel="noreferrer">{t('Lizenztext der Schrift Barlow')}</a></p>
          {import.meta.env.PROD && <p className="mt-2"><a className="underline underline-offset-4" href="licenses.md" target="_blank" rel="noreferrer">{t('Lizenztexte der verwendeten Software')}</a></p>}
        </div>
      </div>
    </Screen>
  );
}
