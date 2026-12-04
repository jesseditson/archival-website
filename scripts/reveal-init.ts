// Loaded as a blocking classic script in <head>, so it is listening before the
// page's first frame. A page that arrives through a view transition is marked
// for its whole life, so the home row's entrance never replays once the
// transition ends.
addEventListener("pagereveal", (event) => {
  if ((event as Event & { viewTransition?: unknown }).viewTransition) {
    document.documentElement.dataset.arrived = "transition";
  }
});
