/**
 * Who runs this Orin site. Set these at build time; nothing here is invented. Until they are set the
 * Contact page says so plainly, and the launch checklist lists it as an open item.
 */
export const OPERATOR = {
  name: import.meta.env.VITE_OPERATOR_NAME as string | undefined,
  email: import.meta.env.VITE_CONTACT_EMAIL as string | undefined,
  address: import.meta.env.VITE_OPERATOR_ADDRESS as string | undefined,
}
export const MIN_AGE = 16
