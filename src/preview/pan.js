export function bindPaperNavigation(view, zoom) {
  const doc = view.ownerDocument;
  const down = new Set();
  let drag;
  let suppressClick = false;

  const isOpen = () => !view.closest("[hidden]") && !doc.querySelector("dialog[open]");
  const isEditing = target => target.isContentEditable || target.closest?.("input, textarea, select");
  const panKey = event => event.code === "Space" ? "space" : event.key === "Shift" ? "shift" : "";
  const refreshCursor = () => view.toggleAttribute("data-pan-ready", down.size > 0);
  const zoomIn = () => zoom.factor(1.25);
  const shortcuts = new Map([["+", zoomIn], ["=", zoomIn], ["-", () => zoom.factor(.8)], ["0", zoom.full], ["1", zoom.actual]]);

  doc.addEventListener("keydown", event => {
    if (!isOpen() || event.defaultPrevented || event.isComposing || isEditing(event.target)) return;
    const key = panKey(event);
    if (key && !event.metaKey && !event.ctrlKey && !event.altKey) {
      if (key === "space" && event.target.closest?.("button, a, summary, [role=button]")) return;
      if (key === "space") event.preventDefault();
      down.add(key);
      refreshCursor();
      return;
    }
    if (!event.metaKey || event.ctrlKey || event.altKey) return;
    const action = shortcuts.get(event.key);
    if (action) {
      event.preventDefault();
      action();
    }
  });
  doc.addEventListener("keyup", event => {
    down.delete(panKey(event));
    refreshCursor();
  });

  view.addEventListener("pointerdown", event => {
    if (drag) return;
    suppressClick = false;
    if (!isOpen() || event.button !== 0 || event.pointerType === "touch" ||
        (!down.has("space") && !event.shiftKey) || isEditing(event.target)) return;
    event.preventDefault();
    suppressClick = true;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, left: view.scrollLeft, top: view.scrollTop };
    view.setPointerCapture(drag.id);
    view.setAttribute("data-panning", "");
  });
  view.addEventListener("pointermove", event => {
    if (drag?.id !== event.pointerId) return;
    view.scrollLeft = drag.left + drag.x - event.clientX;
    view.scrollTop = drag.top + drag.y - event.clientY;
  });
  function stopDrag() {
    if (!drag) return;
    if (view.hasPointerCapture(drag.id)) view.releasePointerCapture(drag.id);
    drag = undefined;
    view.removeAttribute("data-panning");
  }
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    view.addEventListener(type, event => {
      if (drag?.id === event.pointerId) stopDrag();
    });
  }
  view.addEventListener("click", event => {
    if (!suppressClick || !event.detail) return;
    suppressClick = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);

  function reset() {
    stopDrag();
    down.clear();
    refreshCursor();
  }
  doc.defaultView.addEventListener("blur", reset);
  return reset;
}
