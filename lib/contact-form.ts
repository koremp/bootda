// NEXT_PUBLIC values are shared by server pages and the client account menu.
export const CONTACT_FORM_URL = process.env.NEXT_PUBLIC_CONTACT_FORM_URL?.trim() || "";

export const contactLinkProps = {
  href: CONTACT_FORM_URL || "/contact",
  target: "_blank",
  rel: "noopener noreferrer",
} as const;
