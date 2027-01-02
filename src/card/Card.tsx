import React, {
  CSSProperties,
  FunctionComponent,
  memo,
  Ref,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { DragSourceMonitor, useDrag } from "react-dnd";
import { getEmptyImage } from "react-dnd-html5-backend";
import deckImage from "../../assets/Macrovector/deck.jpg";
import ItemTypes from "../dnd";
import { useStoreActions, useStoreState } from "../model";
import "./Card.css";
import { positionMap } from "./common";

const cardStyle: CSSProperties = {
  backgroundImage: "",
  backgroundPosition: "",
};

interface Props {
  id: string;
  top?: string;
  stack?: string;
  stackDragging?: boolean;
  isDropTarget?: boolean;
  canDrag?: (card: ICard) => boolean;
}

// TODO prevent canDrag being different every time so memo() will work.
const Card: FunctionComponent<Props> = ({ id, top, stack, isDropTarget, canDrag }) => {
  const [style, setStyle] = useState(cardStyle);
  const [boxStyle, setBoxStyle] = useState<CSSProperties>({});
  const card = useStoreState((state) => state.cards[id]);
  const scale = useStoreState((state) => state.scale);
  const animating = useStoreState((state) => state.animating);
  const isSliding = useStoreState((state) => state.slidingCards.includes(id));
  const clickMove = useStoreActions((store) => store.clickMove);
  const setDragging = useStoreActions((store) => store.setDragging);
  const dropCard = useStoreActions((store) => store.dropCard);
  const recordPosition = useStoreActions((store) => store.recordPosition);
  const animationRef = useRef<HTMLDivElement>(null);
  const { suit, rank, isDragging: stackDragging } = card;

  const ableToDrag = useMemo(
    () => () => (canDrag ? canDrag(card) && !animating : !animating),
    [id, suit, rank, canDrag, animating],
  );

  const scrolledScaledX = useCallback((x: number) => (x + window.scrollX) / scale, [scale]);
  const scrolledScaledY = useCallback((y: number) => (y + window.scrollY) / scale, [scale]);

  const [{ isDragging }, dragRef, previewRef] = useDrag(
    () => ({
      type: ItemTypes.CARD,
      item: () => card,
      canDrag: ableToDrag,
      end: (_, monitor: DragSourceMonitor) => {
        const result = monitor.getDropResult<DropResult>();
        // There's no result if the drag was cancelled or the card was let go outside of every drop target.
        const offset = result?.offset ?? monitor.getSourceClientOffset();

        // Slide from where the card was let go to wherever it belongs.
        if (stack && offset) {
          dropCard({
            cardId: id,
            toStack: result?.toStack,
            from: { x: scrolledScaledX(offset.x), y: scrolledScaledY(offset.y) },
          });
        }
      },
      collect: (monitor: DragSourceMonitor) => ({
        isDragging: monitor.isDragging(),
      }),
    }),
    [id, suit, rank, stack, ableToDrag],
  );

  useEffect(() => {
    previewRef(getEmptyImage(), { captureDraggingState: true });
  }, []);

  useEffect(() => {
    if (stack) {
      setDragging({ cardId: id, dragging: isDragging, stack });
    }
  }, [isDragging, stack, id]);

  const handleClick = () => {
    const canMove = canDrag ? canDrag(card) : true;

    if (canMove && !animating) {
      if (animationRef.current) {
        const rect = animationRef.current.getBoundingClientRect();
        recordPosition({ id, position: { x: scrolledScaledX(rect.left), y: scrolledScaledY(rect.top) } });
      }

      clickMove(card.id);
    }
  };

  useEffect(() => {
    setStyle({
      ...cardStyle,
      backgroundImage: `url(${deckImage})`,
      backgroundPosition: `${positionMap[suit][rank].x}px ${positionMap[suit][rank].y}px`,
      backgroundSize: `${positionMap[suit][rank].size || 1480}px auto`,
    });
  }, [suit, rank]);

  // Worked out during render so that the card reappears in the same frame that the preview of it disappears.
  const opacity = isDragging || stackDragging || isSliding ? 0 : 1;

  useEffect(() => {
    setBoxStyle({ top });
  }, [top]);

  useEffect(() => {
    if (animationRef.current) {
      const rect = animationRef.current.getBoundingClientRect();
      recordPosition({ id, position: { x: scrolledScaledX(rect.left), y: scrolledScaledY(rect.top) } });
    }
  });

  return (
    <div
      style={boxStyle}
      className={`nudgeBox ${ableToDrag() ? "draggable" : ""}`}
      ref={dragRef as unknown as Ref<HTMLDivElement>}
      onClick={handleClick}
    >
      <div
        style={{ ...style, opacity }}
        className={`card ${isDropTarget ? "dropTarget" : ""}`}
        role="img"
        ref={animationRef}
      />
    </div>
  );
};

export default Card;
