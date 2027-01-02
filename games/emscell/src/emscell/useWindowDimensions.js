// Source - https://stackoverflow.com/a/36862446
// Posted by QoP, modified by community. See post 'Timeline' for change history
// Retrieved 2027-01-01, License - CC BY-SA 4.0

import { useState, useEffect } from "react";

function getWindowDimensions() {
  return {
    // Unlike innerWidth, this leaves out any vertical scrollbar.
    width: document.documentElement.clientWidth,
    height: window.innerHeight,
  };
}

export default function useWindowDimensions() {
  const [windowDimensions, setWindowDimensions] = useState(getWindowDimensions());

  useEffect(() => {
    function handleResize() {
      setWindowDimensions(getWindowDimensions());
    }

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  return windowDimensions;
}
