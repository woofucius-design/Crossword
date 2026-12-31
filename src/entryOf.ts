/** The script a page of the site starts from. Its name changes with every deploy. */
export const entryOf = (html: string): string | undefined => /entry-[0-9a-f]+\.js/.exec(html)?.[0];
