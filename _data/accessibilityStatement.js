import { readFile } from "node:fs/promises";

const SOURCE = ".github/ACCESSIBILITY.md";
const TITLE = /^# .+\n+/;

// The page layout prints its own h1, so the statement is passed along
// without the title GitHub shows
export default async function () {
  const markdown = await readFile(SOURCE, "utf8");
  if (!TITLE.test(markdown)) {
    throw new Error(`${SOURCE} must start with a level 1 heading`);
  }
  return markdown.replace(TITLE, "");
}
