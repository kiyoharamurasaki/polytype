# Layout rules

Everything Polytype does on its own, in the same way for every manuscript. Where a setting exists, it is named here. The rest can’t be changed yet.

## Where do pages break?

- A `#` heading starts a new page, and note numbers start again at 1.
- Headings left at the foot of a page move together to the next page with the following paragraph whenever possible.
- When a paragraph runs over the page, it is cut so that no single line is left on the next page. In Japanese, one line may stay if it is longer than a third of the measure. A short line may also stay when moving it would leave a large gap.
- When only the last few lines of a chapter would run over, the line spacing of that page is reduced by up to 4% to fit them. The same 4% may be used to keep a heading with the start of its paragraph.
- Tables break between rows and lists between items. A continued table repeats its header row.
- Code blocks of 13 or more lines can continue on the next page at a line break. Shorter blocks stay together on a page where they fit.
- A heading at the top of a page loses the space above it, except `#`.

## What if a page ends short?

When a page would end a line or more short, space is added in this order. On a page with notes, a gap of less than a line is filled too, so that the space above the rule stays close to its setting. The last page of a chapter is left as it is.

1. Line spacing, up to 8%.
2. Before headings and around figures, tables, quotes and lists, up to three quarters of a line each.
3. Around figures, tables, quotes and lists, up to one line more.
4. Between list items, up to half a line.
5. If space is still left, a little more line spacing, up to 12% in all.

No space is added right after a heading or between paragraphs.

## What are the indents and fixed sizes?

- A new paragraph at the top of a page uses the body indent setting. Polytype omits the indent when a paragraph follows a heading on the same page or continues from the previous page.
- A paragraph whose lines each start with a mark such as ①②③ or ・ is not indented either, so every line starts at the same place.
- The space below `##` and `###` equals their own text size. `####` and below have no space after them.
- Tables and code blocks are 1 pt smaller than the body, normally with a minimum of 7 pt for tables and 8 pt for code blocks. If a table is too wide, Polytype redistributes column widths, wraps long URLs within their cells, and reduces the type size further if needed.
- Captions and sources are 86% of the text size, formulas 110%.
- Quotes are indented 3 em on both sides, lists 2.5 em on the left.
- `---` prints no rule. It leaves one empty line.

## How are figures and sources set?

- Figures are at most 120 mm wide.
- When a figure is too tall for the remaining space and there is room for text, Polytype tries shrinking it by up to 10%. If it still doesn’t fit, Polytype tries placing the following text first. If space remains, it tries shrinking the figure by up to 30%.
- A paragraph that starts with “Source:”, “出典：” or “Quelle:” is set small and centered as the source of a figure. Straight after a figure, it stays on the same page. Only these three words work, and the colon is required.

## How are notes set?

- Notes go at the foot of the page that refers to them. If a note doesn’t fit, it moves to the next page together with the line that refers to it.
- If that would leave a large gap, up to six pages before it each pass on one to three lines, or set their lines up to 4% closer, so that the note stays on one page.
- A note continues on the next page only if none of this works.
- A single note that can’t be divided and doesn’t fit the page is made smaller.
- If a figure moves and the order of the notes changes, they are renumbered within the chapter.

## How are formulas set?

- A formula wider than the line is reduced to fit.
- You can change the space around formulas under “Formulas” in the settings. The default is 10 pt. A formula at the top of a page gets the same space above it as a line of body text.
- Equations written with `equation`, `align`, or `gather` are numbered at the right edge: (1), (2). To leave out the numbers, add a `*`, as in `align*`.

## How is Japanese text set?

- Space between adjoining brackets and punctuation marks is closed up.
- A little space is added between Japanese and Latin letters or digits.
- Lines don’t start with punctuation or small kana. A last line of a single character is avoided where possible.
- “――” and “……” are never split between lines.
- When a long English word or URL leaves wide gaps in a line, the line breaks are changed if that helps.
- In a manuscript with ruby, line spacing is never less than 1.55 times the text size.

## How are the contents made?

- A list or short lines under a heading named “Contents”, “Table of Contents”, “目次”, “もくじ”, “Inhalt” or “Inhaltsverzeichnis” are read as the contents. Lines that match a heading get its page number, replacing any old number.
- A list made up only of links to headings in the manuscript is read as contents too.
- If you include contents under “Binding” in the settings, they are made from the `#` and `##` headings, but only when the manuscript has none.

## What goes on the title page and in the header?

- `title` and `author` between `---` lines at the start of the manuscript are used for the title page. Otherwise the title comes from the first `#`, the author from the first `######` after it. Without a `#`, the file name is used. A long title is reduced to fit one line, or wrapped if it would become too small.
- With two-sided printing, a blank page follows the title page.
- The header at the top of a page is the text of the `#` heading. It is left out on the first page of a chapter and cut off with “…” if it is too long.

## What does Kindle paper change?

- Choosing Kindle paper sets all margins to 6 mm, one-sided, without punch hole guides. Headers and footers are left out. Choosing another paper brings your earlier settings back.

## How is the manuscript read?

- Line breaks can be read in two ways: each line is a paragraph, or blank lines separate paragraphs. A TextPack or TextBundle from Ulysses always uses the first. For .md files, Polytype decides from the markup and the blank lines. Where the two give different paragraphs, “Line breaks” appears under Body on the right, so you can change it.
- When each line is a paragraph, blank lines and full-width spaces at the start of a line are removed, and breaks inside a paragraph become new paragraphs. Your file is not changed.
- When blank lines separate paragraphs, the lines inside a paragraph are joined. No space is added between two Japanese or Chinese characters.
- Set the manuscript language with `lang: ja`, `lang: en`, or `lang: de` between `---` lines at the start. If you omit this, Polytype uses Japanese for manuscripts with hiragana or katakana and the interface language for other manuscripts.
- HTML comments `<!-- -->` are omitted from the printed page. When each line is a paragraph, `%%` comments, `++text++`, and `||deleted||` are also omitted. The text inside `==marked==` is set as ordinary text.
- Of HTML, only line breaks, superscript, subscript, ruby and figures are read. Other tags are printed as written.
- A missing image is replaced by a line naming its path. Images on other sites are never fetched.

## How is .ulss read?

- Settings that Polytype doesn’t have are not shown. They are kept when you export, and only what you changed is added.
- Settings with no place in .ulss are written at the top of the file, as comments that begin with `// @polytype-`. There are six: paper name, unit, punch hole guides, body weight, Latin font, and the space around formulas. Polytype restores them when you open the file.
