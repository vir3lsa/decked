import React, {
  CSSProperties,
  FunctionComponent,
  TransitionEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState
} from "react";
import { DragPreview } from "../card";
import { SLIDE_FAST_MILLIS, SLIDE_MILLIS } from "../common/constants";
import { getSlideTarget, useStoreState } from "../model";
import "./AnimationLayer.css";

const AnimationLayer: FunctionComponent = () => {
  const slidingCards = useStoreState((state) => state.slidingCardObjs);
  const slidingToStack = useStoreState((state) => state.slidingToStack);
  const slideType = useStoreState((state) => state.slideType);
  const slideFrom = useStoreState((state) => state.slideFrom);
  const scale = useStoreState((state) => state.scale);
  const onSlideStart = useStoreState((state) => state.onSlideStart);
  const onSlideEnd = useStoreState((state) => state.onSlideEnd);
  const [style, setStyle] = useState<CSSProperties>({});
  const [trigger, setTrigger] = useState(true);
  const ref = useRef<HTMLDivElement>(null);
  const slideTime = slideType === "fast" ? SLIDE_FAST_MILLIS : SLIDE_MILLIS;

  const start = slideFrom ?? slidingCards[0]?.position ?? { x: 0, y: 0 };

  // Layout effects, so that the cards are never painted before they've been positioned.
  useLayoutEffect(() => {
    setStyle(
      slidingCards.length
        ? {
            transition: `transform ${slideTime}ms ease`,
            left: `${start.x}px`,
            top: `${start.y}px`,
            transform: "translate(0, 0)"
          }
        : {}
    );

    setTrigger(!trigger);
  }, [slidingCards.reduce((acc, card) => acc + card.id, "")]);

  useLayoutEffect(() => {
    if (slidingCards.length) {
      const target = slidingToStack ? getSlideTarget(slidingToStack, slidingCards[0].id, scale) : start;

      // Make the browser compute the starting style before we change it. Without this the two styles can be applied
      // together, in which case nothing transitions, onTransitionEnd never fires and the game locks up.
      ref.current?.getBoundingClientRect();

      setStyle({
        transition: `transform ${slideTime}ms ease`,
        left: `${start.x}px`,
        top: `${start.y}px`,
        transform: `translate(${target.x - start.x}px, ${target.y - start.y}px)`
      });

      onSlideStart?.();
    }
  }, [trigger]);

  const handleTransitionEnd = useMemo(
    () => (event: TransitionEvent<HTMLDivElement>) => {
      if (event.propertyName === "transform") {
        onSlideEnd?.();
      }
    },
    [onSlideEnd]
  );

  return (
    <div className="animationLayerStyles">
      {slidingCards.length ? (
        <div style={style} className="animation" ref={ref} onTransitionEnd={handleTransitionEnd}>
          <DragPreview cards={slidingCards} />
        </div>
      ) : undefined}
    </div>
  );
};

export default AnimationLayer;
