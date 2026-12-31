// Runs before React is loaded. jsdom has no TransitionEvent, without which React listens for the prefixed
// "webkitTransitionEnd" instead of "transitionend".
class TransitionEventStub extends Event {
  readonly propertyName: string;

  constructor(type: string, init: EventInit & { propertyName?: string } = {}) {
    super(type, init);
    this.propertyName = init.propertyName ?? "";
  }
}

Object.assign(window, { TransitionEvent: TransitionEventStub });
