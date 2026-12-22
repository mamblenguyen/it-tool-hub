/** Thẻ ghi nhớ ôn theo hộp Leitner: nhớ thì lâu hơn mới hỏi lại, quên thì về đầu. Thuần. */
import { addDays, parseDate, toIso } from "../calculators/dates";

export type Card = { id: string; front: string; back: string; box: number; due: string };
export type Deck = { id: string; name: string; cards: Card[] };
export type Library = { updatedAt: string; decks: Deck[] };

export const MAX_CARDS = 1500;
export const MAX_TEXT = 300;
/** Số ngày chờ trước khi hỏi lại, theo hộp 1–5. */
const WAIT = [1, 2, 4, 8, 16];

export const emptyLibrary = (): Library => ({ updatedAt: "", decks: [] });

export function parseLibrary(raw: string): Library {
  try {
    const v = JSON.parse(raw) as Partial<Library>;
    const decks = Array.isArray(v.decks) ? v.decks.filter((d) => d && typeof d.name === "string" && Array.isArray(d.cards)) : [];
    return { updatedAt: String(v.updatedAt ?? ""), decks };
  } catch {
    return emptyLibrary();
  }
}

export const cardCount = (lib: Library) => lib.decks.reduce((s, d) => s + d.cards.length, 0);

/** Mỗi dòng một thẻ: mặt trước và mặt sau cách nhau bởi Tab, "|", "=" hoặc " - ". Dòng không tách được bị bỏ qua. */
export function parseCards(text: string): { front: string; back: string }[] {
  return text.split(/\r?\n/).flatMap((line) => {
    const m = /^(.*?)(?:\t|\||=| [-–] )(.*)$/.exec(line);
    const front = m?.[1].trim().slice(0, MAX_TEXT);
    const back = m?.[2].trim().slice(0, MAX_TEXT);
    return front && back ? [{ front, back }] : [];
  });
}

/** Thẻ đến lượt ôn hôm nay (thẻ mới có due rỗng). */
export function dueCards(deck: Deck, today: Date): Card[] {
  const t = toIso(today);
  return deck.cards.filter((c) => !c.due || c.due <= t);
}

export function review(card: Card, remembered: boolean, today: Date): Card {
  if (!remembered) return { ...card, box: 0, due: toIso(today) };
  const box = Math.min(WAIT.length, Math.max(0, card.box) + 1);
  return { ...card, box, due: toIso(addDays(parseDate(toIso(today))!, WAIT[box - 1])) };
}

export const mastered = (deck: Deck) => deck.cards.filter((c) => c.box >= 4).length;
