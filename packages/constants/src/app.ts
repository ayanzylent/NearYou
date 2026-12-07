const name = "NearYou";
const slug =
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "app";

/** Centralized application identity and derived display/API labels shared across web and server. */
export const appConstants = Object.freeze({
  name,
  slug,
  tagline: "Meet someone nearby",
  description: "A thoughtful introduction. A real connection. Meet someone nearby.",
  apiTitle: `${name} API`,
  homeAriaLabel: `${name} home`,
  staffHomeTooltip: `${name} staff home`,
});
