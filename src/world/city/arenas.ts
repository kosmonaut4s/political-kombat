/** The fight arenas of the city, one for each district. Pure data: ids are kept in saves and by the server and are never renamed. */
export type RuleId = 'wall' | 'drain' | 'shrink' | 'files' | 'light' | 'shock' | 'clock' | 'spot' | 'wind' | 'charge';
export interface ArenaPlace {
  /** matches /^[a-z0-9-]{2,32}$/ */
  id: string; title: string; district: string; x: number; z: number;
  /** Turn of the stage; the camera looks at it from its +z. */
  yaw: number;
  rule: RuleId; ruleName: string; ruleText: string;
}

export const ARENAS: readonly ArenaPlace[] = [
  { id: 'plenum', title: 'Plenum im Freien', district: 'Regierungsviertel', x: -349, z: 11, yaw: 4.71, rule: 'wall', ruleName: 'Ordnungsruf', ruleText: 'Die Lichtwände links und rechts werfen dich zurück und tun weh. Dränge den anderen hinein!' },
  { id: 'kolonnade', title: 'Kolonnade der Zuschüsse', district: 'Unter den Linden und Museumsinsel', x: 1398, z: 205, yaw: 0.39, rule: 'drain', ruleName: 'Zuschuss', ruleText: 'Wer trifft, bekommt einen Teil des Schadens als Gesundheit zurück.' },
  { id: 'sparpaket', title: 'Das Sparpaket', district: 'Potsdamer und Leipziger Platz', x: -32, z: 1005, yaw: 0.39, rule: 'shrink', ruleName: 'Kürzung', ruleText: 'Der Platz wird immer kleiner. Alternativlos.' },
  { id: 'aktenregen', title: 'Aktenregen', district: 'Gendarmenmarkt und Friedrichstraße', x: 941, z: 618, yaw: 0.39, rule: 'files', ruleName: 'Posteingang', ruleText: 'Akten fallen vom Himmel. Der Kreis am Boden zeigt, wo. Geh weg!' },
  { id: 'schwebezeit', title: 'Schwebezeit', district: 'Alexanderplatz und Nikolaiviertel', x: 2302, z: -291, yaw: 0, rule: 'light', ruleName: 'Schwebendes Verfahren', ruleText: 'Wenig Schwerkraft: Sprünge und Würfe dauern hier viel länger.' },
  { id: 'umspannwerk', title: 'Umspannwerk 36', district: 'Kreuzberg', x: 2449, z: 1960, yaw: 5.5, rule: 'shock', ruleName: 'Stromstoß', ruleText: 'Der Boden steht im Takt unter Strom. Wenn er gelb blinkt: spring!' },
  { id: 'gleis-null', title: 'Gleis 0', district: 'Hauptbahnhof und Charité', x: -658, z: -564, yaw: 0, rule: 'clock', ruleName: 'Abfahrt', ruleText: 'Nur 40 Sekunden bis zur Abfahrt. Wer dann mehr Gesundheit hat, gewinnt.' },
  { id: 'rampenlicht', title: 'Rampenlicht', district: 'Hackesche Höfe und Volksbühne', x: 2235, z: -776, yaw: 0, rule: 'spot', ruleName: 'Rampenlicht', ruleText: 'Wer im Lichtkegel steht, schlägt härter und lädt Energie. Er wandert.' },
  { id: 'gegenwind', title: 'Gegenwind', district: 'Tiergarten und Siegessäule', x: -1940, z: 474, yaw: 0, rule: 'wind', ruleName: 'Gegenwind', ruleText: 'Böen schieben euch über den Platz. Wer blockt oder sich duckt, bleibt stehen.' },
  { id: 'ladepark', title: 'Ladepark Energiewende', district: 'Nollendorfplatz und Lützowplatz', x: -1686, z: 2009, yaw: 0, rule: 'charge', ruleName: 'Schnellladen', ruleText: 'Energie lädt bei beiden von allein. Zeig deine Spezialangriffe!' },
];
