import { act, render } from "@testing-library/react";
import { StoreProvider } from "easy-peasy";
import React, { ReactElement, ReactNode } from "react";
import { DndProvider } from "react-dnd";
import { HTML5Backend } from "react-dnd-html5-backend";
import { store } from "../src/model/storeModel";

const Providers = ({ children }: { children?: ReactNode }) => (
  <StoreProvider store={store}>
    <DndProvider backend={HTML5Backend}>{children}</DndProvider>
  </StoreProvider>
);

// For components that would normally be inside a Playmat.
export const renderWithProviders = (ui: ReactElement) => render(ui, { wrapper: Providers });

export const addStack = (name: string, cards: ICard[], stack: Partial<IStack> = {}) => {
  act(() => {
    store.getActions().addStack({
      stack: { name, position: { x: 0, y: 0 }, spread: false, ...stack, cards: cards.map((card) => card.id) },
      cards
    });
  });
};
