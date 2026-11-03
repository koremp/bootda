export const extensionFlowCookie = "boot-extension-flow";

export function extensionReturnUrl(value: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return /^https:\/\/[a-p]{32}\.chromiumapp\.org\/callback$/.test(url.href)
      ? url
      : null;
  } catch {
    return null;
  }
}

export function extensionOrigin(value: string | null) {
  return !!value && /^chrome-extension:\/\/[a-p]{32}$/.test(value);
}

export function validExtensionState(value: string | null) {
  return (
    !!value &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value,
    )
  );
}
