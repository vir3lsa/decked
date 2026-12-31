import { positionMap } from "../src/card/common";
import { store } from "../src/model/storeModel";

const suits: Record<string, Suit> = { H: "hearts", S: "spades", D: "diamonds", C: "clubs" };
const rankNames = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];

// Cards are written as rank then suit, such as "AS" or "10H".
export const card = (name: string): ICard => {
  const suit = suits[name.slice(-1)];
  const rank = (rankNames.indexOf(name.slice(0, -1)) + 1) as Rank;
  const colour = suit === "hearts" || suit === "diamonds" ? "red" : "black";

  return { id: name, suit, rank, colour };
};

export const cardName = ({ suit, rank }: ICard) =>
  `${rankNames[rank - 1]}${Object.keys(suits).find((letter) => suits[letter] === suit)}`;

// On screen, cards can only be told apart by which part of the deck image they show.
const namesByImagePosition = new Map<string, string>();

Object.values(suits).forEach((suit) =>
  rankNames.forEach((_, index) => {
    const rank = (index + 1) as Rank;
    const { x, y } = positionMap[suit][rank];
    namesByImagePosition.set(`${x}px ${y}px`, cardName({ id: "", colour: "red", suit, rank }));
  })
);

export const renderedName = (element: Element) =>
  namesByImagePosition.get((element as HTMLElement).style.backgroundPosition) as string;

export const stackContents = (name: string) => {
  const { cards, cardStacks } = store.getState();

  return cardStacks[name].cards.map((id) => cardName(cards[id]));
};
