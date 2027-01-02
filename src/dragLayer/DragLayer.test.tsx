import { act, fireEvent } from "@testing-library/react";
import React from "react";
import { card, renderedName } from "../../test/cards";
import { createDataTransfer, startDrag } from "../../test/dnd";
import { addStack, renderWithProviders } from "../../test/render";
import { store } from "../model/storeModel";
import Stack from "../stack";
import DragLayer from "./DragLayer";

const renderLayer = (dragMultiple?: boolean, scale?: number) => {
  addStack("column", [card("KH"), card("QS"), card("JD")], { spread: true });

  const { container } = renderWithProviders(
    <>
      <Stack name="column" spread />
      <DragLayer dragMultiple={dragMultiple} scale={scale} />
    </>
  );

  return Array.from(container.querySelectorAll(".nudgeBox"));
};

const preview = () => document.querySelector<HTMLElement>(".layerStyles > div");
const previewCards = () => Array.from(document.querySelectorAll(".layerStyles .card")).map(renderedName);

describe("DragLayer", () => {
  it("shows nothing when nothing is being dragged", () => {
    renderLayer();

    expect(preview()).toBeNull();
  });

  it("shows the dragged card along with those on top of it", () => {
    const [, queen] = renderLayer();

    startDrag(queen);

    expect(previewCards()).toEqual(["QS", "JD"]);
  });

  it("shows only the dragged card when dragMultiple is false", () => {
    const [, queen] = renderLayer(false);

    startDrag(queen);

    expect(previewCards()).toEqual(["QS"]);
  });

  it("ignores selected text being dragged", () => {
    renderLayer();

    const drag = startDrag(document.body, undefined, ["text/plain"]);

    expect(preview()).toBeNull();
    // These drags aren't ended by "dragend", only by dropping.
    drag.drop(document.body);
  });

  it("ignores something being dragged in from outside the page", () => {
    renderLayer();

    const dataTransfer = createDataTransfer(["Files"]);

    fireEvent.dragEnter(document.body, { dataTransfer });

    expect(preview()).toBeNull();

    // Drag back out again, so that the drag doesn't carry on into the next test.
    fireEvent.dragLeave(document.body, { dataTransfer });
    act(() => void jest.runOnlyPendingTimers());
  });

  it("follows the pointer", () => {
    jest.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(100, 50, 100, 150));
    const [king] = renderLayer();
    const drag = startDrag(king, { x: 110, y: 60 });

    drag.over(document.body, { x: 160, y: 90 });

    expect(preview()?.style.transform).toBe("translate(150px, 80px) scale(1)");
  });

  it("scales the cards without scaling the distance they've moved", () => {
    jest.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(100, 50, 100, 150));
    const [king] = renderLayer(true, 0.5);
    const drag = startDrag(king, { x: 110, y: 60 });

    drag.over(document.body, { x: 160, y: 90 });

    expect(preview()?.style.transform).toBe("translate(150px, 80px) scale(0.5)");
  });

  it("goes away when the drag ends", () => {
    const [king] = renderLayer();
    const drag = startDrag(king);

    drag.cancel();

    expect(preview()).toBeNull();
    expect(Object.values(store.getState().cards).filter((c) => c.isDragging)).toEqual([]);
  });
});
