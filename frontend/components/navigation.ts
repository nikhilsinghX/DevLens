// Links describe identity. Scroll coordinates stay with one history entry.
export function link(view: string, fields: Record<string, string> = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(fields))
    if (value) params.set(key, value);
  return "#" + view + (params.size ? "?" + params : "");
}
export function route() {
  const hash = location.hash.slice(1),
    mark = hash.indexOf("?");
  return {
    view: mark < 0 ? hash : hash.slice(0, mark),
    params: new URLSearchParams(mark < 0 ? "" : hash.slice(mark + 1)),
  };
}
let pending = false,
  epoch = 0;
function capture() {
  if (pending) return;
  const pane = document.querySelector("[data-source-pane]");
  const position = {
    hash: location.hash,
    y: scrollY,
    top: pane?.scrollTop || 0,
    left: pane?.scrollLeft || 0,
  };
  try {
    history.replaceState({ ...history.state, devlensPosition: position }, "");
  } catch {
    /* Keep links usable if the browser throttles writes. */
  }
}
export function navigate(hash: string, replace = false) {
  if (location.hash === hash) return;
  if (!replace) capture();
  const state = { ...history.state, devlensPosition: null };
  if (replace) history.replaceState(state, "", hash);
  else history.pushState(state, "", hash);
  epoch++;
  pending = false;
}
export function position(anchor?: string, restore = false) {
  const version = ++epoch;
  const saved = restore && history.state?.devlensPosition;
  pending = true;
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      if (version !== epoch) return;
      pending = false;
      if (saved && saved.hash === location.hash) {
        const pane = document.querySelector("[data-source-pane]");
        pane?.scrollTo(saved.left, saved.top);
        window.scrollTo(0, saved.y);
      } else if (anchor)
        document.getElementById(anchor)?.scrollIntoView({
          block: anchor === "sourceLine" ? "center" : "start",
        });
      else window.scrollTo(0, 0);
    }),
  );
}
export function listen(restore: () => void) {
  const original = history.scrollRestoration;
  history.scrollRestoration = "manual";
  let timer = 0;
  function sync() {
    clearTimeout(timer);
    epoch++;
    pending = true;
    restore();
  }
  function scroll() {
    if (pending) return;
    clearTimeout(timer);
    const version = epoch;
    timer = window.setTimeout(() => {
      if (version === epoch) capture();
    }, 100);
  }
  window.addEventListener("scroll", scroll, true);
  window.addEventListener("pagehide", capture);
  window.addEventListener("popstate", sync);
  sync();
  return () => {
    epoch++;
    pending = false;
    clearTimeout(timer);
    history.scrollRestoration = original;
    window.removeEventListener("scroll", scroll, true);
    window.removeEventListener("pagehide", capture);
    window.removeEventListener("popstate", sync);
  };
}
