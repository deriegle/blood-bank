// Keep the live canvas and selected vial when the user returns to the homepage.
export let landing
export function mountHome(home) {
  if (!landing) landing = home
  else if (home !== landing) home.replaceWith(landing)
}
