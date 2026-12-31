import { act, fireEvent } from "@testing-library/react";

export const createDataTransfer = (types: string[] = []) => ({
  dropEffect: "none",
  effectAllowed: "all",
  types,
  files: [],
  setData: () => {},
  getData: () => "",
  setDragImage: () => {}
});

interface Point {
  x: number;
  y: number;
}

// Drags an element using the same native events that the HTML5 backend listens for in a browser.
// Cards have no data types of their own. Give some to drag something the browser knows about, such as selected text.
export function startDrag(source: Element, from: Point = { x: 0, y: 0 }, types: string[] = []) {
  const dataTransfer = createDataTransfer(types);
  // jsdom has no DragEvent, and a plain Event would have no coordinates, so build the events from MouseEvent.
  const fire = (type: string, target: Element, point: Point) => {
    const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: point.x, clientY: point.y });
    Object.defineProperty(event, "dataTransfer", { value: dataTransfer });
    fireEvent(target, event);
  };
  // react-dnd only takes note of the pointer once per frame.
  const nextFrame = () => act(() => void jest.advanceTimersByTime(20));

  fire("dragstart", source, from);
  nextFrame();

  const over = (target: Element, point: Point = from) => {
    fire("dragenter", target, point);
    fire("dragover", target, point);
    nextFrame();
  };

  const end = () => {
    fire("dragend", source, from);
    nextFrame();
  };

  const drop = (target: Element, point: Point = from) => {
    over(target, point);
    fire("drop", target, point);
    end();
  };

  return { over, drop, cancel: end };
}
