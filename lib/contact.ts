export const SUPPORT_EMAIL = "boot.da.good.job@gmail.com";
export const CONTACT_SUBJECT_LIMIT = 100;
export const CONTACT_MESSAGE_LIMIT = 1000;
export const CONTACT_EMAIL_LIMIT = 254;

export function getContactFormId() {
  const id = process.env.CONTACT_FORMSPREE_FORM_ID?.trim();
  return id && /^[a-z0-9]+$/i.test(id) ? id : undefined;
}
