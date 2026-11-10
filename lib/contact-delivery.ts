type ContactDelivery =
  | { provider: "formspree"; formId: string }
  | { provider: "gmail"; appPassword: string };

export function getContactDelivery(): ContactDelivery | undefined {
  const provider = process.env.CONTACT_EMAIL_PROVIDER?.trim() || "formspree";

  if (provider === "gmail") {
    const appPassword = process.env.CONTACT_GMAIL_APP_PASSWORD?.replace(
      /\s/g,
      "",
    );
    return appPassword ? { provider, appPassword } : undefined;
  }

  if (provider === "formspree") {
    const formId = process.env.CONTACT_FORMSPREE_FORM_ID?.trim();
    if (formId && /^[a-z0-9]+$/i.test(formId)) return { provider, formId };
  }
}
