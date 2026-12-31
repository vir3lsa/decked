import { act, fireEvent, screen } from "@testing-library/react";
import React from "react";
import { card } from "../../test/cards";
import { startDrag } from "../../test/dnd";
import { addStack, renderWithProviders } from "../../test/render";
import { store } from "../model/storeModel";
import Card from "./Card";
import { positionMap } from "./common";

const ace = card("AS");

const face = () => screen.getByRole("img");
const box = () => face().parentElement as HTMLElement;

const renderCard = (props: Partial<React.ComponentProps<typeof Card>> = {}, name = "from") => {
  addStack(name, [ace]);
  addStack("to", []);
  return renderWithProviders(<Card id={ace.id} stack={name} {...props} />);
};

const slide = (slidingCards: string[]) =>
  act(() => store.getActions().setSlide({ animating: slidingCards.length > 0, slidingCards }));

describe("Card", () => {
  it.each(["AS", "10H", "8D", "3C", "KC"])("shows the part of the deck image for %s", (name) => {
    const { id, suit, rank } = card(name);
    const { x, y, size = 1480 } = positionMap[suit][rank];
    addStack("from", [card(name)]);

    renderWithProviders(<Card id={id} />);

    expect(face().style.backgroundImage).toContain("deck.jpg");
    expect(face().style.backgroundPosition).toBe(`${x}px ${y}px`);
    expect(face().style.backgroundSize).toBe(`${size}px auto`);
  });

  it("is positioned using the top prop", () => {
    renderCard({ top: "90px" });

    expect(box()).toHaveStyle({ top: "90px" });
  });

  it("is highlighted when it's the drop target", () => {
    renderCard({ isDropTarget: true });

    expect(face()).toHaveClass("dropTarget");
  });

  it("records where it is on the page", () => {
    jest.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(30, 40, 100, 150));
    jest.replaceProperty(window, "scrollY", 500);

    renderCard();

    expect(store.getState().cards[ace.id].position).toEqual({ x: 30, y: 540 });
  });

  describe("draggability", () => {
    it("is draggable by default", () => {
      renderCard();

      expect(box()).toHaveClass("draggable");
    });

    it("asks canDrag about the card", () => {
      const canDrag = jest.fn(() => false);

      renderCard({ canDrag });

      expect(box()).not.toHaveClass("draggable");
      expect(canDrag).toHaveBeenCalledWith(expect.objectContaining({ suit: "spades", rank: 1 }));
    });

    it("isn't draggable while something is animating", () => {
      renderCard();

      act(() => store.getActions().setAnimating(true));

      expect(box()).not.toHaveClass("draggable");
    });
  });

  describe("clicking", () => {
    it("starts sliding the card to another stack", () => {
      renderCard();

      fireEvent.click(box());

      expect(store.getState().slidingCards).toEqual([ace.id]);
      expect(store.getState().slidingToStack?.name).toBe("to");
    });

    it("does nothing if the card can't be dragged", () => {
      renderCard({ canDrag: () => false });

      fireEvent.click(box());

      expect(store.getState().slidingCards).toEqual([]);
    });

    it("does nothing while something is animating", () => {
      renderCard();
      act(() => store.getActions().setAnimating(true));

      fireEvent.click(box());

      expect(store.getState().slidingCards).toEqual([]);
    });
  });

  describe("visibility", () => {
    it("is hidden while it's being dragged", () => {
      renderCard();

      const drag = startDrag(box());

      expect(face()).toHaveStyle({ opacity: "0" });
      expect(store.getState().cards[ace.id].isDragging).toBe(true);

      drag.cancel();

      expect(store.getState().cards[ace.id].isDragging).toBe(false);
    });

    it("is hidden while another card drags it along", () => {
      renderCard();

      act(() => store.getActions().setDragging({ cardId: ace.id, dragging: true, stack: "from" }));

      expect(face()).toHaveStyle({ opacity: "0" });
    });

    it("is hidden while it's sliding", () => {
      renderCard();

      slide([ace.id]);
      expect(face()).toHaveStyle({ opacity: "0" });

      slide([]);
      expect(face()).toHaveStyle({ opacity: "1" });
    });
  });
});
