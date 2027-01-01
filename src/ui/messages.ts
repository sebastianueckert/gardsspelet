/** The short messages over the farm. They follow a child who reads slowly: one after another, and none is lost unread. */
export interface Message { text: string; /** The reply to a tap. */ answer: boolean; /** Seconds until it goes. */ left: number }

/** Seconds to notice a message, and for each letter of it. An eight-year-old reads about 12 letters in a second. */
const NOTICE = 2, LETTER = 0.085, SHORTEST = 4, LONGEST = 10;
/** So many stand on the screen, the others wait for their turn. */
const ROOM = 3;

export const readingTime = (text: string) => Math.min(LONGEST, Math.max(SHORTEST, NOTICE + text.length * LETTER));

export class Messages {
  /** The uppermost first. */
  private list: Message[] = [];

  get shown(): readonly Message[] { return this.list.slice(0, ROOM + (this.list[0]?.answer ? 1 : 0)); }

  /** News comes last. An answer stands at the top at once, instead of the answer before it. */
  add(text: string, answer = false): void {
    const same = this.list.find((m) => m.text === text);
    if (!answer) { if (!same) this.list.push({ text, answer, left: readingTime(text) }); return; }
    // The same answer again is the same message, which begins anew.
    if (same?.answer) { same.left = readingTime(text); return; }
    this.list = [{ text, answer, left: readingTime(text) }, ...this.list.filter((m) => !m.answer && m !== same)];
  }
  /** Only the uppermost is being read, so the time of the others has not begun. */
  update(seconds: number): void {
    const first = this.list[0];
    if (first && (first.left -= seconds) <= 0) this.list.shift();
  }
  close(m: Message): void { this.list = this.list.filter((q) => q !== m); }
}
