// Refresh on return, with no interval running while the tab is hidden.
export function visiblePoll(refresh: () => void, delay: number) {
  let timer: number | undefined;
  function schedule() {
    window.clearInterval(timer);
    if (!document.hidden) timer = window.setInterval(refresh, delay);
  }
  function resume() {
    schedule();
    if (!document.hidden) refresh();
  }
  schedule();
  document.addEventListener("visibilitychange", resume);
  return () => {
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", resume);
  };
}
