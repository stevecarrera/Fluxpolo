// One place for the contact address. Pure module: the build-time prerender imports it too.
export const CONTACT_EMAIL = "stevegcarrera@gmail.com";
export const CONTACT_MAILTO = `mailto:${CONTACT_EMAIL}`;
export const CONTACT_GMAIL_URL = "https://mail.google.com/mail/?view=cm&to=" + encodeURIComponent(CONTACT_EMAIL);
export const CONTACT_LABEL = "Contact Steve";
export const CONTACT_SUBTITLE = "Questions about FluxPolo? Email Steve and he will get back to you.";
