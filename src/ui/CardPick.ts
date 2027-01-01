import { CARD_KEYS } from '../input/bindings';
import type { CardOffer } from '../sim/modes/CampaignMode';

const CSS = `
.card-pick { position: fixed; left: 50%; top: 30%; transform: translateX(-50%); z-index: 47;
  padding: 14px 16px; text-align: center; color: #e6e6dc; font: 13px/1.4 ui-monospace, Menlo, monospace;
  background: rgba(14, 16, 15, 0.9); border: 1px solid rgba(159, 239, 122, 0.5); border-radius: 4px; }
.card-pick[hidden] { display: none; }
.card-pick p { margin: 0 0 12px; }
.card-pick .cards { display: flex; gap: 10px; justify-content: center; flex-wrap: wrap; }
.card-pick button { font: inherit; width: 176px; min-height: 110px; padding: 10px; cursor: pointer;
  text-align: left; color: #e6e6dc; background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.25); border-radius: 3px; display: flex; flex-direction: column; gap: 6px; }
.card-pick button:hover, .card-pick button:focus-visible, .card-pick button.marked { border-color: #9fef7a; background: rgba(159, 239, 122, 0.12); }
.card-pick .key { color: #9fef7a; }
.card-pick .name { font-weight: bold; font-size: 14px; }
.card-pick .text { color: #c9c9bd; }
`;

/**
 * After a campaign room is held: your three cards, picked with 1, 2 or 3 or
 * a click; then, in co-op, a word that the other player is still picking.
 * Clicks and keys on it stay out of the game. The pick goes in as a tick
 * action, so both machines play it.
 */
export class CardPick {
  private readonly style = document.createElement('style');
  private readonly root = document.createElement('div');
  private readonly text = document.createElement('p');
  private readonly row = document.createElement('div');
  private offer: CardOffer | undefined;
  private shown = '';
  /** The card the pad is on; none until it moves. */
  private marked: number | undefined;
  private readonly onKey = (event: KeyboardEvent): void => {
    const index = (CARD_KEYS as readonly string[]).indexOf(event.code);
    if (index < 0 || event.repeat || this.offer === undefined || this.offer.picked !== undefined) {
      return;
    }
    const card = this.offer.cards[index];
    if (card !== undefined) {
      event.preventDefault();
      this.choose(card.id);
    }
  };

  constructor(
    parent: HTMLElement,
    private readonly onPick: (card: string) => void,
  ) {
    this.style.textContent = CSS;
    document.head.append(this.style);
    this.root.className = 'card-pick';
    this.root.hidden = true;
    this.row.className = 'cards';
    this.root.append(this.text, this.row);
    for (const type of ['pointerdown', 'pointerup'] as const) {
      this.root.addEventListener(type, (event) => event.stopPropagation());
    }
    parent.append(this.root);
    window.addEventListener('keydown', this.onKey);
  }

  /**
   * Once a frame: `offer` is this player's (undefined outside the card
   * phase); `waitingFor` names a partner still picking.
   */
  update(offer: CardOffer | undefined, waitingFor: string | undefined): void {
    this.offer = offer;
    const key = JSON.stringify([offer, waitingFor]);
    if (key === this.shown) {
      return;
    }
    this.shown = key;
    this.marked = undefined;
    const open = offer !== undefined && (offer.picked === undefined || waitingFor !== undefined);
    this.root.hidden = !open;
    if (offer === undefined || !open) {
      return;
    }
    if (offer.picked !== undefined) {
      const picked = offer.cards.find((card) => card.id === offer.picked);
      this.text.textContent = `You took ${picked?.name ?? 'a card'}. ${waitingFor ?? ''} is still picking…`;
      this.row.replaceChildren();
      return;
    }
    const hint = document.createElement('span');
    hint.className = 'key-hint'; // not on a phone
    hint.textContent = ' (1, 2, 3)';
    this.text.replaceChildren('Room taken. Pick a card', hint, ':');
    this.row.replaceChildren(
      ...offer.cards.map((card, i) => {
        const button = document.createElement('button');
        const key = document.createElement('span');
        key.className = 'key';
        key.textContent = String(i + 1);
        const name = document.createElement('span');
        name.className = 'name';
        name.textContent = card.name;
        const text = document.createElement('span');
        text.className = 'text';
        text.textContent = card.text;
        button.append(key, name, text);
        button.addEventListener('click', () => {
          this.choose(card.id);
          button.blur();
        });
        return button;
      }),
    );
  }

  /** The pad's left / right: marks the next card that way, round. */
  move(step: 1 | -1): void {
    const count = this.offer?.picked === undefined ? (this.offer?.cards.length ?? 0) : 0;
    if (count === 0) {
      return;
    }
    const from = this.marked ?? (step === 1 ? -1 : count);
    this.marked = (from + step + count) % count;
    [...this.row.children].forEach((card, index) => {
      card.classList.toggle('marked', index === this.marked);
    });
  }

  /** The pad's A: takes the marked card. */
  accept(): void {
    const card = this.marked === undefined ? undefined : this.offer?.cards[this.marked];
    if (card !== undefined) {
      this.choose(card.id);
    }
  }

  private choose(card: string): void {
    if (this.offer !== undefined && this.offer.picked === undefined) {
      this.onPick(card);
    }
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKey);
    this.root.remove();
    this.style.remove();
  }
}
