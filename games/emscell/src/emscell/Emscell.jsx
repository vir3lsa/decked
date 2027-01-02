import React from "react";
import Playmat from "../../../../lib/playmat";
import Stack from "../../../../lib/stack";
import "./Emscell.css";
import { SPREAD_FACTOR, CARD_HEIGHT, CARD_WIDTH } from "../../../../lib/common/constants";
import useWindowDimensions from "./useWindowDimensions";

const findStack = (cardStacks, cardId) => {
  let fromStack, fromIndex;
  Object.values(cardStacks).forEach((stack) => {
    if (fromStack) {
      // Short-circuit if we've already found the stack.
      return;
    }

    const indexOfCard = stack.cards.indexOf(cardId);

    if (indexOfCard > -1) {
      fromStack = stack;
      fromIndex = indexOfCard;
    }
  });

  return [fromStack, fromIndex];
};

const setup = (cardStacks, moveCardThunk) => {
  const deck = cardStacks["spaceA"].cards;
  const indices = Array.from(Array(52)).map((_, index) => index);
  const shuffledDeck = Array.from(Array(52));

  deck.forEach((card) => {
    const index = indices[Math.floor(Math.random() * indices.length)];
    shuffledDeck[index] = card;
    indices.splice(indices.indexOf(index), 1);
  });

  let toStack = 1;
  shuffledDeck.forEach((card) => {
    moveCardThunk({ cards: [card], toStack: `col${toStack}` });
    toStack++;

    if (toStack > 8) {
      toStack = 1;
    }
  });
};

const isWin = (cardStacks) =>
  cardStacks["suit1"].cards.length === 13 &&
  cardStacks["suit2"].cards.length === 13 &&
  cardStacks["suit3"].cards.length === 13 &&
  cardStacks["suit4"].cards.length === 13;

const MOVE_TIMEOUT = 50;

const canDrag = (cards, cardStacks, stackName, card) => {
  const cardsInStack = cardStacks[stackName].cards;
  const index = cardsInStack.indexOf(card.id);
  const isTopCard = index === cardsInStack.length - 1;

  // If it's the top card then we can definitely drag it.
  if (isTopCard) {
    return true;
  }

  // If not, we need to see whether it's part of a sequence.
  for (let i = index + 1; i < cardsInStack.length; i++) {
    const nextCard = cards[cardsInStack[i]];
    const previousCard = cards[cardsInStack[i - 1]];

    if (nextCard.colour === previousCard.colour || nextCard.rank !== previousCard.rank - 1) {
      // It's not part of a sequence, so it can't be dragged.
      return false;
    }
  }

  return true;
};

const canDropOnSpace = (_, cardStacks, stackName, card) => {
  const [fromStack, fromIndex] = findStack(cardStacks, card.id);
  const movingSequence = fromIndex < fromStack.cards.length - 1;
  return cardStacks[stackName].cards.length < 1 && !movingSequence;
};
const canDropOnSuit = (cardMap, cardStacks, stackName, card) => {
  const [fromStack, fromIndex] = findStack(cardStacks, card.id);
  const movingSequence = fromIndex < fromStack.cards.length - 1;
  const cards = cardStacks[stackName].cards;
  const lastCard = cardMap[cards[cards.length - 1]];
  const canDrop = (!lastCard && card.rank === 1) || (lastCard?.suit === card.suit && lastCard?.rank === card.rank - 1);
  return canDrop && !movingSequence;
};
const canDropOnSpread = (cardMap, cardStacks, stackName, card) => {
  const [fromStack, fromIndex] = findStack(cardStacks, card.id);
  const movingSequence = fromIndex < fromStack.cards.length - 1;

  if (movingSequence) {
    // If we're moving a sequence, work out whether there are enough free spaces.
    const numFreeCells = Object.values(cardStacks).filter(
      (stack) => stack.name.startsWith("space") && !stack.cards.length
    ).length;
    const numFreeSpreads = Object.values(cardStacks).filter(
      (stack) => stack.name.startsWith("col") && !stack.cards.length && stack.name !== stackName
    ).length;
    const maxMoveableCards = (numFreeCells + 1) * 2 ** numFreeSpreads;
    const cardsToMove = fromStack.cards.length - fromIndex;

    if (cardsToMove > maxMoveableCards) {
      return false;
    }
  }

  const cards = cardStacks[stackName].cards;
  const lastCard = cardMap[cards[cards.length - 1]];
  const canDrop = !lastCard || (card.colour !== lastCard.colour && lastCard.rank === card.rank + 1);
  return canDrop;
};

const onMove = (cards, cardStacks, move, moveCardThunk, setSlide) => {
  const playStacks = Object.values(cardStacks).filter((stack) => !stack.name.startsWith("suit"));
  const suitStacks = Object.values(cardStacks).filter((stack) => stack.name.startsWith("suit"));

  let cardToMove, destinationStack;

  playStacks.forEach((playStack) => {
    if (cardToMove) {
      // Short-circuit if we've already found a card to move.
      return;
    }
    // Look at the last card of the stack.
    const candidate = playStack.cards.length && cards[playStack.cards[playStack.cards.length - 1]];

    if (!candidate) {
      // If the stack's empty, move on.
      return;
    }

    // Check there's nothing in the top layer that could be put on this card.
    const stackWithDroppableCard = playStacks
      .filter((stack) => stack.name !== playStack.name)
      .find((stack) => {
        const topCard = cards[stack.cards[stack.cards.length - 1]];

        if (topCard && topCard.colour !== candidate.colour && topCard.rank === candidate.rank - 1) {
          // This card could drop on the candidate, so it's a match.
          return true;
        }
      });

    if (stackWithDroppableCard) {
      // Short-circuit as this candidate has a card that could drop on it.
      return;
    }

    const availableSuitStack = suitStacks.find((suitStack) => {
      const lastSuitCard = suitStack.cards.length && cards[suitStack.cards[suitStack.cards.length - 1]];

      if (lastSuitCard && lastSuitCard.suit === candidate.suit && lastSuitCard.rank === candidate.rank - 1) {
        return true;
      } else if (!lastSuitCard && candidate.rank === 1) {
        return true;
      }
    });

    if (availableSuitStack) {
      // We've got a match!
      cardToMove = candidate;
      destinationStack = availableSuitStack;
    }
  });

  if (cardToMove && destinationStack) {
    setSlide({
      animating: true,
      slidingCards: [cardToMove.id],
      slidingToStack: destinationStack,
      slideType: "fast",
      onSlideStart: () => moveCardThunk({ cards: [cardToMove.id], toStack: destinationStack.name })
    });

    return true;
  }

  return false;
};

const preferredMoveStacks = [
  "suit1",
  "suit2",
  "suit3",
  "suit4",
  "col1",
  "col2",
  "col3",
  "col4",
  "col5",
  "col6",
  "col7",
  "col8",
  "spaceA",
  "spaceB",
  "spaceC",
  "spaceD"
];

const compareMoveStacks = (stack1, stack2) => {
  const occupancyComparison =
    stack1.cards.length && !stack2.cards.length ? -1 : stack2.cards.length && !stack1.cards.length ? 1 : 0;

  if (occupancyComparison !== 0) {
    return occupancyComparison;
  }

  return preferredMoveStacks.indexOf(stack1.name) - preferredMoveStacks.indexOf(stack2.name);
};

const MIN_SCALE = 0.7;
const MAX_SCALE = 1.3;

// The number of cards that should fit in a column without having to scroll.
const TARGET_ROWS = 11.5;

// The size of the board at a scale of 1. The gaps and margins are those in Emscell.css and the engine's Playmat.css.
const PAGE_PADDING = 10;
const BUTTON_BAR_HEIGHT = 48;
const TOP_ROW_HEIGHT = 250;
const STACK_GAP = 22;
const SUITS_MARGIN = 50;
// The top row is the widest, with four spaces and four suits.
const BOARD_WIDTH = 8 * CARD_WIDTH + 6 * STACK_GAP + SUITS_MARGIN + 2 * PAGE_PADDING;
const BOARD_HEIGHT =
  BUTTON_BAR_HEIGHT + TOP_ROW_HEIGHT + CARD_HEIGHT + (TARGET_ROWS - 1) * SPREAD_FACTOR + 2 * PAGE_PADDING;

const Emscell = () => {
  const { width, height } = useWindowDimensions();
  // As large as will fit both ways, within limits.
  const scale = Math.max(Math.min(width / BOARD_WIDTH, height / BOARD_HEIGHT, MAX_SCALE), MIN_SCALE);

  return (
    <Playmat scale={scale} setup={setup} isWin={isWin} compareMoveStacks={compareMoveStacks} onMove={onMove}>
      <>
        <div className="topRow">
          <span className="spaces">
            <Stack name="spaceA" canDrag={canDrag} canDrop={canDropOnSpace} initialContents="fullDeck" />
            <Stack name="spaceB" canDrag={canDrag} canDrop={canDropOnSpace} />
            <Stack name="spaceC" canDrag={canDrag} canDrop={canDropOnSpace} />
            <Stack name="spaceD" canDrag={canDrag} canDrop={canDropOnSpace} />
          </span>
          <span className="suits">
            <Stack name="suit1" canDrag={() => false} canDrop={canDropOnSuit} />
            <Stack name="suit2" canDrag={() => false} canDrop={canDropOnSuit} />
            <Stack name="suit3" canDrag={() => false} canDrop={canDropOnSuit} />
            <Stack name="suit4" canDrag={() => false} canDrop={canDropOnSuit} />
          </span>
        </div>
        <div className="bottomRow">
          <Stack name="col1" spread canDrag={canDrag} canDrop={canDropOnSpread} />
          <Stack name="col2" spread canDrag={canDrag} canDrop={canDropOnSpread} />
          <Stack name="col3" spread canDrag={canDrag} canDrop={canDropOnSpread} />
          <Stack name="col4" spread canDrag={canDrag} canDrop={canDropOnSpread} />
          <Stack name="col5" spread canDrag={canDrag} canDrop={canDropOnSpread} />
          <Stack name="col6" spread canDrag={canDrag} canDrop={canDropOnSpread} />
          <Stack name="col7" spread canDrag={canDrag} canDrop={canDropOnSpread} />
          <Stack name="col8" spread canDrag={canDrag} canDrop={canDropOnSpread} />
        </div>
      </>
    </Playmat>
  );
};

export default Emscell;
