# Layout rules

Everything Polytype does on its own, in the same way for every manuscript. Where a setting exists, it is named here. The rest can’t be changed yet.

## Where do pages break?

- A `#` heading starts a new page, and note numbers start again at 1.
- Headings left at the foot of a page move together to the next page with the following paragraph whenever possible.
- When a paragraph runs over the page, it is cut so that no single line is left on the next page. In Japanese, one line may stay if it is longer than a third of the measure. A short line may also stay when moving it would leave a large gap.
- When only the last line of a chapter would run over, the page before it takes one more row from the bottom margin, unless that comes too close to the page number.
- Tables break between rows and lists between items. A continued table repeats its header row.
- Code blocks of 13 or more lines can continue on the next page at a line break. Shorter blocks stay together on a page where they fit.
- A heading at the top of a page loses the space above it, except `#`.

## How do lines align?

Lines of text stand at the same height on facing pages, and on both sides of a sheet.

- One row is the line spacing of the body text. Headings, body text, quotes and lists stand on the same rows, counted from the top of the page.
- A heading takes one, two or more whole rows, depending on its size.
- The space around headings, quotes and lists is a whole number of rows. If a setting falls between two, a remainder of up to four tenths of a row is dropped and a larger one becomes a full row. Space between paragraphs, unless it is 0, is always rounded up.
- Figures, tables, code blocks and formulas have heights of their own. The space around them grows or shrinks to bring the next text back to a row.
- Line spacing never changes from page to page.

Captions and sources, the insides of tables and code blocks, and notes don’t follow the rows. A tall formula within a sentence moves the lines after it until the paragraph ends. Ruby on the first line of a page lowers that paragraph slightly.

## What if a page ends short?

The space stays at the foot of the page, or above the rule on a page with notes. Polytype never hides it by widening the space around headings or paragraphs, so the space above headings of the same level is always the same.

## What are the indents and fixed sizes?

- A new paragraph at the top of a page uses the body indent setting. Polytype omits the indent when a paragraph follows a heading on the same page or continues from the previous page.
- A paragraph that starts with a mark such as ①②③ or ・ is not indented, so the items of a list start at the same place, whether they are lines of one paragraph or separate paragraphs. For numbers such as “1.” or “(1)”, this applies only when a paragraph has two or more such lines.
- The space below `##` and `###` is based on their own text size, in whole rows. `####` and below have no space after them.
- Tables and code blocks are 1 pt smaller than the body, normally with a minimum of 7 pt for tables and 8 pt for code blocks. If a table is too wide, Polytype redistributes column widths, wraps long URLs within their cells, and reduces the type size further if needed.
- Captions and sources are 86% of the text size, with a line spacing of 1.4 (1.7 with ruby). When they need more than one line, the lines are made about equally long. Formulas are 110%.
- Quotes are indented 3 em on both sides, lists 2.5 em on the left.
- `---` prints a short centered rule that marks a break in the text: 13 mm long and 0.25 pt thick, with one empty line above and below. No rule is printed just before a new chapter (`#`) or at the end of the manuscript.

## How are figures and sources set?

- Figures are at most 120 mm wide, and at least 20 mm lower than the text area.
- When a figure is too tall for the remaining space and there is room for text, Polytype tries shrinking it by up to 10%. If it still doesn’t fit, Polytype tries placing the following text first. If space remains, it tries shrinking the figure by up to 30%.
- A paragraph that starts with “Source:”, “出典：” or “Quelle:” is set small and centered as the source of a figure. Straight after a figure, it stays on the same page. Only these three words work, and the colon is required.

## How are notes set?

- Notes go at the foot of the page that refers to them. If a note doesn’t fit, it moves to the next page together with the line that refers to it.
- If that would leave a gap of more than one and a half lines, up to six pages before it each pass on one to three lines, or a page takes one more row from the bottom margin, to make the gap smaller. Polytype looks for a layout with a gap of up to one and a half lines, then two and a half, then three and a half.
- Only a note that needs a larger gap than that is divided, and the rest goes at the foot of the next page. The rest is not divided again unless it is longer than a page.
- When a large figure moves to the next page, the gap above the notes can be larger.
- In a very long manuscript, the number of tries is limited. Beyond that, the remaining notes are divided without looking further.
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
- When two to four characters in a row each have their own ruby, they are joined into one word and the reading is spread evenly over it.

## How are the contents made?

- A list or short lines (up to 100 characters) under a heading named “Contents”, “Table of Contents”, “目次”, “もくじ”, “Inhalt” or “Inhaltsverzeichnis” are read as the contents. Lines that match a heading get its page number, replacing any old number.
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
