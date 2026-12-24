/** Stands for the site root in generated HTML, because the way there is different on every page. An address from there follows. */
export const SITE_ROOT = '\uE000';

export const SITE_ADDRESS = /\uE000([^"'?#]*)/g;

/** "./" after it starts an address from the page itself, which is not known while a text is drawn. */
export const PAGE_ADDRESS = /\uE000\.\/([^"'?#\\]*)/g;
