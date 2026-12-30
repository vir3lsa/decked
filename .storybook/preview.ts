import type { Preview } from "@storybook/react-webpack5";
import { store } from "../src/model/storeModel";

const preview: Preview = {
  // The store is shared by every story, so start each one from a clean state.
  beforeEach: () => {
    store.getActions().clearStore();
  },
  parameters: {
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/,
      },
    },
  },
};

export default preview;
