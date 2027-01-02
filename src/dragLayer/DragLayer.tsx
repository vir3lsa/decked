import React, { FunctionComponent } from "react";
import { useDragLayer, XYCoord } from "react-dnd";
import { DragPreview } from "../card";
import ItemTypes from "../dnd";
import { findStack, useStoreState } from "../model";
import "./DragLayer.css";

interface Props {
  dragMultiple?: boolean;
  scale?: number;
}

function getItemStyles(initialOffset: XYCoord | null, currentOffset: XYCoord | null, scale: number) {
  if (!initialOffset || !currentOffset) {
    return {
      display: "none",
    };
  }

  const { x, y } = currentOffset;
  // The layer is outside of the scaled Playmat, so the offset is used as it is and only the cards are scaled.
  const transform = `translate(${x}px, ${y}px) scale(${scale})`;

  return {
    transformOrigin: "0 0",
    transform,
    WebkitTransform: transform,
  };
}

const DragLayer: FunctionComponent<Props> = ({ dragMultiple = true, scale = 1 }) => {
  const { itemType, isDragging, item, initialOffset, currentOffset } = useDragLayer((monitor) => ({
    item: monitor.getItem(),
    itemType: monitor.getItemType(),
    initialOffset: monitor.getInitialSourceClientOffset(),
    currentOffset: monitor.getSourceClientOffset(),
    isDragging: monitor.isDragging()
  }));

  const cardMap = useStoreState((store) => store.cards);
  const cardStacks = useStoreState((store) => store.cardStacks);
  // Selected text, links and files can be dragged too, and there are no cards to show for those.
  if (!isDragging || itemType !== ItemTypes.CARD) {
    return null;
  }

  let cards = [item];

  if (dragMultiple) {
    const [stack, index] = findStack(cardStacks, item.id);
    cards = stack.cards.slice(index).map((card) => cardMap[card]); // Cards from index to the end (may just be one).
  }

  return (
    <div className="layerStyles">
      <div style={getItemStyles(initialOffset, currentOffset, scale)}>
        <DragPreview cards={cards} />
      </div>
    </div>
  );
};

export default DragLayer;
