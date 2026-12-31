import { STALLS, type Stall } from '../city/stalls';

/** Something to eat or drink: credits, and the energy it gives. A robot sells a full charge for 30. */
export const FOOD = { vending: { price: 5, energy: 15 }, stall: { price: 10, energy: 35 } } as const;
export const DISHES: Readonly<Record<Stall['kind'] | 'kiosk' | 'club', string>> = { club: 'Etwas trinken', kiosk: 'Etwas am Kiosk kaufen', wurst: 'Currywurst kaufen', doener: 'Döner kaufen', kaffee: 'Kaffee kaufen' };
export const TASTES: Readonly<Record<Stall['kind'] | 'kiosk' | 'club' | 'vending', readonly string[]>> = {
  club: ['Eine „Signalstörung“ auf Eis. Sie dauert länger als angekündigt.', 'Ein „Ersatzverkehr“, alkoholfrei. Er kommt spät, aber er kommt.', 'Eine Limo „Letzter Zug“. Es ist schon Deine dritte letzte.'],
  kiosk: ['Ein Kaffee „Untergrund“. Tiefer geht es nicht.', 'Eine Brezel von gestern, mit den Nachrichten von morgen.', 'Eine Zeitung. Vorne steht alles, hinten steht warum nicht.'],
  wurst: ['Mit oder ohne Darm? Darüber ist schon eine Koalition zerbrochen.', 'Scharf bestellt, mild geliefert. Man nennt es Kompromiss.'],
  doener: ['Mit alles. Das ist der einzige Antrag, der hier sofort durchgeht.', 'Der Preis steigt, die Soße bleibt. Immerhin eine Konstante.'],
  kaffee: ['Schwarz, stark und ohne Tagesordnung.', 'Der Hafermilchschaum wurde einstimmig beschlossen.'],
  vending: ['Du ziehst eine Limo „Klartext“. Sie schmeckt nach nichts Bestimmtem.', 'Ein Energydrink „Fraktionszwang“. Danach laufen alle in dieselbe Richtung.', 'Wasser „Sommerloch“, still. Sehr still.', 'Ein Riegel „Rettungsschirm“. Außen viel Folie, innen wenig drin.'],
};
/** The stall at whose counter somebody stands. */
export const counter = (x: number, z: number): Stall | null => STALLS.find((s) => Math.hypot(s.x + Math.sin(s.turn) * 2.1 - x, s.z + Math.cos(s.turn) * 2.1 - z) < 1.6) ?? null;
