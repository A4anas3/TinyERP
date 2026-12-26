// Keep the chat inside the visible screen when a mobile keyboard resizes or pans it.
export function trackChatViewport(element, browser = window) {
  const viewport = browser.visualViewport;
  if (!viewport) return () => {};

  function update() {
    if (browser.innerWidth >= 768) {
      element.style.removeProperty("--chat-viewport-height");
      element.style.removeProperty("--chat-viewport-top");
      delete element.dataset.keyboardOpen;
      return;
    }
    if (Math.abs(viewport.scale - 1) > 0.01) return;
    element.style.setProperty("--chat-viewport-height", `${viewport.height}px`);
    element.style.setProperty("--chat-viewport-top", `${viewport.offsetTop}px`);
    element.dataset.keyboardOpen = String(browser.innerHeight - viewport.height > 150);
  }

  update();
  viewport.addEventListener("resize", update);
  viewport.addEventListener("scroll", update);
  browser.addEventListener("resize", update);
  return () => {
    viewport.removeEventListener("resize", update);
    viewport.removeEventListener("scroll", update);
    browser.removeEventListener("resize", update);
    element.style.removeProperty("--chat-viewport-height");
    element.style.removeProperty("--chat-viewport-top");
    delete element.dataset.keyboardOpen;
  };
}
