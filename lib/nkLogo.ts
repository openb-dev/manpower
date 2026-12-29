// Bump ?v= when the image changes, so browsers drop their cached copy.
export const NK_LOGO_SRC = "/nk-logo.png?v=shield";

export function isNkCompany(slug?: string | null) {
  return String(slug || "").toLowerCase() === "nk";
}
