/* Section keys used in the URL: /settings?section=<key> */
export const SETTINGS_SECTION_KEYS = ['personal', 'security', 'notifications', 'account'];
export const DEFAULT_SETTINGS_SECTION = 'personal';

/** Missing or unknown ?section= → Personal Information */
export function resolveSection(value) {
  return SETTINGS_SECTION_KEYS.includes(value) ? value : DEFAULT_SETTINGS_SECTION;
}
