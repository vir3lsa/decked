import { toPlaymatPosition } from "./toPlaymatPosition";

const elementInPlaymat = (scale: number, left: number, top: number) => {
  const playmat = document.createElement("div");
  playmat.dataset.scale = String(scale);
  jest.spyOn(playmat, "getBoundingClientRect").mockReturnValue(new DOMRect(left, top, 100, 100));

  return playmat.appendChild(document.createElement("div"));
};

describe("toPlaymatPosition", () => {
  afterEach(() => Object.assign(window, { scrollX: 0, scrollY: 0 }));

  it("allows for the scale of the Playmat, and where it is in the viewport", () => {
    // Scrolling moves the Playmat, so its position already takes that into account.
    Object.assign(window, { scrollX: 30, scrollY: 40 });

    expect(toPlaymatPosition(elementInPlaymat(0.5, -30, -40), { x: 70, y: 60 })).toEqual({ x: 200, y: 200 });
  });

  it("gives page coordinates for something that isn't in a Playmat", () => {
    Object.assign(window, { scrollX: 30, scrollY: 40 });

    expect(toPlaymatPosition(document.createElement("div"), { x: 70, y: 60 })).toEqual({ x: 100, y: 100 });
  });
});
