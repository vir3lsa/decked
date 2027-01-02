import {
  action,
  Action,
  ActionCreator,
  computed,
  Computed,
  createStore,
  createTypedHooks,
  thunk,
  Thunk,
  ThunkCreator
} from "easy-peasy";
import { ON_MOVE_DELAY_MILLIS, SPREAD_FACTOR } from "../common/constants";

export type MoveCardThunk = ThunkCreator<MoveCardThunkPayload>;
export type UndoThunk = ThunkCreator;
export type SetSlideAction = ActionCreator<SlidePayload>;
export type OnMove = (
  cards: CardMap,
  cardStacks: CardStacks,
  move: Move,
  moveCardThunk: MoveCardThunk,
  setSlide: SetSlideAction
) => boolean;
export type OnUndo = (cardStacks: CardStacks, history: Move[], undoThunk: UndoThunk) => void;

export interface StoreModel {
  cards: CardMap;
  cardStacks: CardStacks;
  initialCardStacks: CardStacks;
  setupHasRun: boolean;
  // Goes up with each new game, so that work left over from an earlier one can be recognised.
  gameNumber: number;
  scale: number;
  isWin?: IsWin;
  win: boolean;
  history: Move[];
  compareMoveStacks: StackMoveComparator;
  onMove?: OnMove;
  onUndo?: OnUndo;
  dragMultiple?: boolean;
  slidingCards: string[];
  slidingToStack?: IStack;
  slideType?: SlideType;
  slideFrom?: Position;
  animating: boolean;
  onSlideStart?: VoidCallback;
  onSlideEnd?: VoidCallback;
  slidingCardObjs: Computed<StoreModel, ICard[]>;
  addStack: Action<StoreModel, AddStackPayload>;
  addCardsToStack: Action<StoreModel, AddCardsToStackPayload>;
  moveCards: Action<StoreModel, Move>;
  moveCardThunk: Thunk<StoreModel, MoveCardThunkPayload>;
  setSetupHasRun: Action<StoreModel, boolean>;
  setIsWin: Action<StoreModel, IsWin>;
  setWin: Action<StoreModel, boolean>;
  undo: Action<StoreModel>;
  undoThunk: Thunk<StoreModel>;
  clickMove: Thunk<StoreModel, string>;
  dropCard: Thunk<StoreModel, DropCardPayload>;
  setCompareMoveStacks: Action<StoreModel, StackMoveComparator>;
  setOnMove: Action<StoreModel, OnMove>;
  setOnUndo: Action<StoreModel, OnUndo>;
  setDragging: Action<StoreModel, SetDraggingPayload>;
  setDragMultiple: Action<StoreModel, boolean>;
  recordInitialCardStacks: Action<StoreModel>;
  resetToInitialState: Action<StoreModel>;
  recordPosition: Action<StoreModel, RecordPositionPayload>;
  setSlide: Action<StoreModel, SlidePayload>;
  setOnSlideEnd: Action<StoreModel, VoidCallback>;
  setAnimating: Action<StoreModel, boolean>;
  setScale: Action<StoreModel, number>;
  clearStore: Action<StoreModel>;
}

export const findStack = (cardStacks: CardStacks, cardId: string): [IStack, number] => {
  let fromStack: IStack | undefined, fromIndex: number | undefined;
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

  if (!fromStack || fromIndex === undefined) {
    throw Error(`Couldn't find card ${cardId} in any stack.`);
  }

  return [fromStack, fromIndex];
};

// Where a sliding card ends up: its own place if it's already in the stack, otherwise the next free one.
export const getSlideTarget = (stack: IStack, cardId: string, scale: number): Position => {
  const indexOfCard = stack.cards.indexOf(cardId);
  const index = indexOfCard > -1 ? indexOfCard : stack.cards.length;

  return { x: stack.position.x / scale, y: stack.position.y / scale + (stack.spread ? index * SPREAD_FACTOR : 0) };
};

// A function so that every reset gets fresh objects.
const initialState = () => ({
  cards: {},
  cardStacks: {},
  initialCardStacks: {},
  setupHasRun: false,
  gameNumber: 0,
  scale: 1,
  win: false,
  history: [],
  compareMoveStacks: () => 0,
  animating: false,
  slidingCards: [],
});

export const store = createStore<StoreModel>({
  ...initialState(),
  slidingCardObjs: computed((state) => state.slidingCards.map((card) => state.cards[card])),
  addStack: action((state, { stack, cards }) => {
    state.cardStacks[stack.name] = stack;
    // Add the cards to the model.
    cards?.forEach((card) => (state.cards[card.id] = card));
  }),
  addCardsToStack: action((state, { cards, stackName }) => {
    cards.forEach((card) => state.cardStacks[stackName].cards.push(card));
  }),
  moveCards: action((state, move) => {
    const { cards, fromIndex, fromStack, toStack } = move;
    // Add the card to the new stack if we're doing initial setup
    if (!state.setupHasRun) {
      cards.forEach((card) => state.cardStacks[toStack].cards.push(card));
    }

    // Remove the cards from the old stack
    state.cardStacks[fromStack].cards.splice(fromIndex, cards.length);

    if (state.setupHasRun) {
      // Record the move
      state.history.push(move);
    }
  }),
  moveCardThunk: thunk((actions, { cards, toStack }, helpers) => {
    const state = helpers.getState();
    let [fromStack, fromIndex] = findStack(state.cardStacks, cards[0]);

    if (!fromStack || fromIndex === undefined) {
      throw Error(`Couldn't find card ${cards[0]}.`);
    }

    const move = {
      cards,
      fromStack: fromStack.name,
      toStack,
      fromIndex,
      toIndex: state.cardStacks[toStack].cards.length,
      fromTop: fromIndex === fromStack.cards.length - 1,
    };

    // Update the state.
    actions.moveCards(move);

    if (state.setupHasRun) {
      const finishMoveCard = () => {
        actions.addCardsToStack({ cards, stackName: toStack });

        // Check the win condition
        if (state.isWin?.(helpers.getState().cardStacks)) {
          actions.setWin(true);
        }

        // A new game may be started before these run, in which case they mustn't touch it.
        const isSameGame = () => helpers.getState().gameNumber === state.gameNumber;

        setTimeout(() => {
          if (isSameGame()) {
            actions.setSlide({ animating: true, slidingCards: [], slidingToStack: undefined });
          }
        });

        setTimeout(() => {
          if (!isSameGame()) {
            return;
          }

          const anotherMove = state.onMove?.(
            helpers.getState().cards,
            helpers.getState().cardStacks,
            move,
            actions.moveCardThunk,
            actions.setSlide,
          );

          if (!anotherMove) {
            actions.setAnimating(false);
          }
        }, ON_MOVE_DELAY_MILLIS);
      };

      // Add card to new stack, stop animation and trigger onMove callback.
      if (state.animating) {
        actions.setOnSlideEnd(finishMoveCard);
      } else {
        // If we're dragging (not animating) finish straight away.
        finishMoveCard();
      }
    }
  }),
  setSetupHasRun: action((state, setupHasRun) => {
    state.setupHasRun = setupHasRun;
  }),
  setIsWin: action((state, isWin) => {
    state.isWin = isWin;
  }),
  undo: action((state) => {
    const lastMove = state.history.pop();

    if (lastMove) {
      const fromStack = state.cardStacks[lastMove.fromStack];
      const toStack = state.cardStacks[lastMove.toStack];

      if (lastMove.cards && fromStack && toStack) {
        lastMove.cards.forEach((card, index) => {
          toStack.cards.splice(lastMove.toIndex, 1);
          fromStack.cards.splice(lastMove.fromIndex + index, 0, card);
        });
      } else {
        throw Error("Couldn't undo: couldn't find cards or fromStack or toStack");
      }
    }
  }),
  undoThunk: thunk((actions, _, helpers) => {
    let state = helpers.getState();

    if (state.animating) {
      return;
    }

    const lastMove = state.history[state.history.length - 1];

    if (lastMove) {
      actions.undo();
      state = helpers.getState();
      state.onUndo?.(state.cardStacks, state.history, actions.undoThunk);
    }
  }),
  clickMove: thunk((actions, card, helpers) => {
    const state = helpers.getState();
    const [currentStack, cardIndex] = findStack(state.cardStacks, card);

    if (!currentStack || cardIndex === undefined) {
      throw Error(`Couldn't find card ${card} in any stack.`);
    }

    const availableStacks = Object.values(state.cardStacks).filter((stack) => {
      return (
        stack.name !== currentStack.name &&
        (stack.canDrop ? stack.canDrop(state.cards, state.cardStacks, stack.name, state.cards[card]) : true)
      );
    });

    if (!availableStacks.length) {
      // No stacks we can move to, so stop.
      return;
    }

    availableStacks.sort(state.compareMoveStacks);
    const toStack = availableStacks[0];
    let cards = [card];

    if (cardIndex < currentStack.cards.length - 1) {
      // Moving a stack.
      cards = currentStack.cards.slice(cardIndex);
    }

    // Animate the move.
    actions.setSlide({
      animating: true,
      slidingCards: cards,
      slidingToStack: toStack,
      slideType: "slow",
      onSlideStart: () => actions.moveCardThunk({ cards, toStack: toStack.name }),
    });
  }),
  dropCard: thunk((actions, { cardId, toStack, from }, helpers) => {
    const state = helpers.getState();
    const [fromStack, fromIndex] = findStack(state.cardStacks, cardId);
    const cards = fromStack.cards.slice(fromIndex); // Cards to top of stack.
    // Dropping a card nowhere, or back on its own stack, isn't a move.
    const isMove = !!toStack && toStack !== fromStack.name;
    const destination = isMove ? state.cardStacks[toStack] : fromStack;
    const move = () => actions.moveCardThunk({ cards, toStack: destination.name });
    const target = getSlideTarget(destination, cardId, state.scale);

    if (from.x === target.x && from.y === target.y) {
      // There's nowhere to slide, and without a transition onSlideEnd would never be called.
      if (isMove) {
        move();
      }
      return;
    }

    actions.setSlide({
      animating: true,
      slidingCards: cards,
      slidingToStack: destination,
      slideType: "slow",
      slideFrom: from,
      onSlideStart: isMove ? move : undefined,
      // moveCardThunk replaces this with its own handler, so it's only needed when nothing moves.
      onSlideEnd: isMove
        ? undefined
        : () => actions.setSlide({ animating: false, slidingCards: [], slidingToStack: undefined }),
    });
  }),
  setCompareMoveStacks: action((state, compareMoveStacks) => {
    state.compareMoveStacks = compareMoveStacks;
  }),
  setOnMove: action((state, onMove) => {
    state.onMove = onMove;
  }),
  setOnUndo: action((state, onUndo) => {
    state.onUndo = onUndo;
  }),
  setDragging: action((state, { cardId, dragging, stack }) => {
    const card = state.cards[cardId];

    if (!card) {
      throw Error(`Couldn't find card ${cardId}.`);
    }

    card.isDragging = dragging;

    // Set dragging on any cards on top
    if (state.dragMultiple) {
      const cards = state.cardStacks[stack].cards;
      cards
        .map((stackCardId) => state.cards[stackCardId])
        .forEach((stackCard, index) => {
          if (index > cards.indexOf(cardId)) {
            stackCard.isDragging = dragging;
          }
        });
    }
  }),
  setDragMultiple: action((state, dragMultiple) => {
    state.dragMultiple = dragMultiple;
  }),
  recordInitialCardStacks: action((state) => {
    const initialCardStacks: CardStacks = {};

    Object.values(state.cardStacks).forEach((stack) => {
      initialCardStacks[stack.name] = { ...stack, cards: [...stack.cards] };
    });

    state.initialCardStacks = initialCardStacks;
  }),
  resetToInitialState: action((state) => {
    const cardStacks: CardStacks = {};

    Object.values(state.initialCardStacks).forEach((stack) => {
      cardStacks[stack.name] = { ...stack, cards: [...stack.cards] };
    });

    state.cardStacks = cardStacks;
    state.history = [];
    state.setupHasRun = false;
    state.win = false;
    state.gameNumber += 1;

    // Cancel any slide that's in progress. Its cards have already been put back.
    state.animating = false;
    state.slidingCards = [];
    state.slidingToStack = undefined;
    state.slideType = undefined;
    state.slideFrom = undefined;
    state.onSlideStart = undefined;
    state.onSlideEnd = undefined;
  }),
  recordPosition: action((state, payload) => {
    const card = state.cards[payload.id];

    if (!card.position) {
      card.position = payload.position;
    } else {
      card.position.x = payload.position.x;
      card.position.y = payload.position.y;
    }
  }),
  setSlide: action((state, payload) => {
    state.animating = payload.animating;
    state.slidingCards = payload.slidingCards;
    state.slidingToStack = payload.slidingToStack;
    state.slideType = payload.slideType;
    state.slideFrom = payload.slideFrom;
    state.onSlideStart = payload.onSlideStart;
    state.onSlideEnd = payload.onSlideEnd;
  }),
  setOnSlideEnd: action((state, onSlideEnd) => {
    state.onSlideEnd = onSlideEnd;
  }),
  setAnimating: action((state, animating) => {
    state.animating = animating;
  }),
  setWin: action((state, win) => {
    state.win = win;
  }),
  setScale: action((state, scale) => {
    state.scale = scale;
  }),
  // Forgets everything about the current game, including the callbacks registered by the Playmat.
  clearStore: action((state) => {
    Object.assign(state, initialState(), {
      isWin: undefined,
      onMove: undefined,
      onUndo: undefined,
      dragMultiple: undefined,
      slidingToStack: undefined,
      slideType: undefined,
      slideFrom: undefined,
      onSlideStart: undefined,
      onSlideEnd: undefined,
    });
  }),
});

const typedHooks = createTypedHooks<StoreModel>();

export const useStoreActions = typedHooks.useStoreActions;
export const useStoreDispatch = typedHooks.useStoreDispatch;
export const useStoreState = typedHooks.useStoreState;
