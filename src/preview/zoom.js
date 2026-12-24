/** Keep the visible area stable when zooming the preview. */
export function createZoom(view, wrap, pages, output, dimensions, navigator, modes) {
  const pixelsPerMillimeter = 96 / 25.4;
  let level = "full";
  const scale = () => {
    if (typeof level === "number") return level;
    const { width, height, spread } = dimensions();
    if (!width || !view.clientWidth || !view.clientHeight) return 1;
    const { paddingLeft, paddingRight, paddingTop, paddingBottom } = getComputedStyle(view);
    const usableWidth = view.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight);
    const usableHeight = view.clientHeight - parseFloat(paddingTop) - parseFloat(paddingBottom);
    const widthFit = usableWidth / (width * pixelsPerMillimeter * spread);
    const heightFit = usableHeight / (height * pixelsPerMillimeter);
    return Math.max(.05, level === "full" ? Math.min(widthFit, heightFit) : widthFit);
  };
  function apply() {
    const factor = scale();
    wrap.style.setProperty("--zoom-scale", factor);
    // The sheets retain their layout dimensions. Only their painted size and the scroll area change.
    const layout = getComputedStyle(pages);
    wrap.style.setProperty("--preview-width", (parseFloat(layout.width) || 0) * factor + "px");
    wrap.style.setProperty("--preview-height", (parseFloat(layout.height) || 0) * factor + "px");
    output.value = Math.round(factor * 100) + "%";
    for (const [mode, button] of Object.entries(modes)) {
      button.setAttribute("aria-pressed", String(level === mode));
    }
  }
  function set(factor, x = view.clientWidth / 2, y = view.clientHeight / 2) {
    const viewport = view.getBoundingClientRect();
    const before = pages.getBoundingClientRect();
    const left = (viewport.left + x - before.left) / Math.max(1, before.width);
    const top = (viewport.top + y - before.top) / Math.max(1, before.height);
    level = typeof factor === "number" ? Math.max(.05, Math.min(8, factor)) : factor;
    apply();
    const after = pages.getBoundingClientRect();
    view.scrollLeft += after.left + left * after.width - viewport.left - x;
    view.scrollTop += after.top + top * after.height - viewport.top - y;
    navigator();
  }
  view.addEventListener("wheel", event => {
    if (!(event.ctrlKey || event.metaKey)) return;
    event.preventDefault();
    const bounds = view.getBoundingClientRect();
    set(scale() * Math.exp(-event.deltaY * .01), event.clientX - bounds.left, event.clientY - bounds.top);
  }, { passive: false });
  view.addEventListener("dblclick", event => {
    if (event.target.closest("a")) return;
    const bounds = view.getBoundingClientRect();
    set(level === "full" ? 1 : "full", event.clientX - bounds.left, event.clientY - bounds.top);
  });
  new ResizeObserver(apply).observe(view);
  return { apply, fit: () => set("width"), full: () => set("full"), actual: () => set(1), factor: delta => set(scale() * delta) };
}
