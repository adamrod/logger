const icon = (paths) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`;

export const EDIT_ICON = icon('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>');

export const TRASH_ICON = icon('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>');

export const REMOVE_ICON = icon('<path d="M6 6l12 12M18 6L6 18"/>');

export const CHEVRON_ICON = icon('<path d="M9 6l6 6-6 6"/>');

export const ADD_ICON = icon('<path d="M12 5v14M5 12h14"/>');

export const SKIP_ICON = icon('<path d="M7 12h10"/>');

const CLOUD = '<path d="M18 10h-1.3A7.5 7.5 0 1 0 9 19.5h9a4.75 4.75 0 0 0 0-9.5z"/>';

export const CLOUD_ICON = icon(CLOUD);

export const CLOUD_CHECK_ICON = icon(`${CLOUD}<path d="M8.5 13.5l2.5 2.5 4-4.5"/>`);

export const CLOUD_ALERT_ICON = icon(`${CLOUD}<path d="M11.5 9v4M11.5 16v.01"/>`);

export const CHECK_ICON = icon('<path d="M5 12.5l4.5 4.5L19 7.5"/>');
