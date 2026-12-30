import React from "react";
import type { Meta, StoryObj } from "@storybook/react-webpack5";
import { StoreProvider } from "easy-peasy";

import Stack from "./Stack";
import AnimationLayer from "../animationLayer";
import { store } from "../model/storeModel";
import { DndProvider } from "react-dnd";
import { HTML5Backend } from "react-dnd-html5-backend";

// More on how to set up stories at: https://storybook.js.org/docs/7.0/react/writing-stories/introduction
const meta = {
  title: "Decked/Stack",
  component: Stack,
  tags: ["autodocs"],
  // Docs pages show several stories at once, and the first one twice. Give each its own frame, and so its own store.
  parameters: { docs: { story: { inline: false, iframeHeight: "300px" } } },
  decorators: [
    (Story) => (
      <StoreProvider store={store}>
        <DndProvider backend={HTML5Backend}>
          <Story />
          <AnimationLayer />
        </DndProvider>
      </StoreProvider>
    )
  ]
} satisfies Meta<typeof Stack>;

export default meta;
type Story = StoryObj<typeof meta>;

// More on writing stories with args: https://storybook.js.org/docs/7.0/react/writing-stories/args
export const FullDeck: Story = {
  args: {
    name: "deck",
    spread: true,
    initialContents: "fullDeck"
  }
};

export const NoSpread: Story = {
  args: {
    name: "noSpread",
    spread: false,
    initialContents: "fullDeck"
  }
};

export const Empty: Story = {
  args: {
    name: "empty",
    initialContents: "empty"
  }
};
