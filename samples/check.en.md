# Typesetting check sample
###### Edited by Polytype
## Chapter 1　Text and paragraphs
This text was written to check typesetting in Polytype. It runs through what Markdown can express. Once you have made a style, look over this sample first.[^1]
This is the second paragraph. If its first line is indented, the indent setting works. The paragraph right after a heading is not indented, so compare it with the first one.
English hyphenates in justified text. Polytype checks margins, line spacing and footnotes before anything reaches the printer, so watch how the word spacing stretches in a long line.
To break a line inside a paragraph, end it with two spaces.  
This line still belongs to the same paragraph. A `\` at the end of the line does the same.\
And so does this one.
### 1.1　Inline formatting
**Bold** (`**bold**`) and __bold__ (`__bold__`), *emphasis* (`*emphasis*`) and _emphasis_ (`_emphasis_`), ***bold emphasis*** (`***bold emphasis***`).
~~Strikethrough~~ (`~~strikethrough~~`) keeps its text. Text inside `||…||` is discarded: “Before||discarded||after” is set as “Beforeafter”. ==Marked== (`==marked==`) and ::marked:: (`::marked::`) are guides for the Ulysses editor. They do not print, so they look like plain text here.
Subscript in H~2~O (`H~2~O`) and superscript in X^2^ (`X^2^`). Short code such as `inline code` is set in a monospaced face. Code that contains a backtick goes between double ones: ``a `b` c``.
Emoji work by name, :memo: and :bulb:, or typed directly 📝. An unknown name such as :no_such_emoji: stays as written. The underscores in snake_case_name are not emphasis.
Put `\` before a sign to print the sign itself: \*not emphasis\*, \_nor this\_. It works at the start of a line too.
\# This line is not a heading
1\. This line is not a numbered list
Ulysses comments in the text ++this part does not print++ disappear in the preview and on paper.
%% This paragraph is a Ulysses comment. It does not print.
<!-- This line is an HTML comment. It does not print. -->
A break tag<br>starts the next line of the same paragraph. <b>This tag</b> is printed as typed.
### 1.2　Links
A link such as [the Polytype site](https://polytype.ink) is shown by color and underline. This one has a tooltip: [here](https://polytype.ink "The Polytype home page").
Reference links keep long addresses out of the text: [a reference link][polytype] or [Polytype][]. An address in angle brackets <https://polytype.ink> and a bare one, https://polytype.ink, both become links. So does an e-mail address, <hello@example.com>. To keep an address from becoming a link, write it as code: `https://polytype.ink`.
#### A fourth-level heading {#heading-4}
A fourth-level heading is bold and the same size as the text. `{#heading-4}` does not print; it is the target of [a link to this heading](#heading-4).
##### A fifth-level heading
The fifth level is also the size of the text. Few manuscripts go this deep, but it is here to be checked.
###### A sixth-level heading
The sixth level is set in the text as a heading as well. When there is a cover, “Edited by Polytype”, right after the title, becomes the author line.
## Chapter 2　Quotes and lists
A quotation sets off other people’s words from your own. Consecutive quoted lines are set as one block.
> Print it, and the habits the screen hid begin to show.
> How wide the margins are, how tight the lines, how heavy the headings.
>> A quotation inside a quotation moves in one more step.
> So in the end, you hold it and check. **Bold** and `code` work here too.
> — From the Polytype notes (written for this sample)
The paragraph after a quotation. This one is indented.
A bulleted list may start with `-`, `*` or `+`. Indent an item to nest it.
- Margins
  - Top and bottom
  - Inner and outer
    - The inner margin leaves room for the holes and rings
* Body: typeface, size, leading
+ Notes: rule and type size
  To continue an item on a new line, indent that line.
A numbered list counts from the number you start with. Both `.` and `)` work after the number.
3) Pour in the manuscript
4) Adjust the style
   1. Set the margins
   2. Set the type size
5) Print, bind, read
Lists can have checkboxes.
- [x] Margins checked
- [X] Notes checked
- [ ] Print on both sides and bind
In a definition list, the line with the explanation starts with `: `.

Type area
: The part of the page where the text is set.
Inner margin
: The margin on the binding side. For left-bound two-sided printing, the left of odd pages and the right of even pages.
## Chapter 3　Tables
Tables have no vertical rules: only rules above, below, and under the header. A colon in the separator row aligns each column left, centre or right.
| Setting | Value | Unit | Meaning |
| :--- | :---: | ---: | --- |
| Body size | 10.5 | pt | Size of the letters |
| Leading | 175 | % | Distance between lines, relative to the size |
| Inner margin | 37 | mm | Includes the holes and rings |
| Outer margin | 26 | mm | The open edge |
| Note size | 8 | pt | **Bold**, `code` and [links](https://polytype.ink) work here |
| Pipe | `a \| b` | – | Put a backslash before a pipe inside a cell |
The paragraph after the table. A long table runs onto the next page, and the header row is set again there.
## Chapter 4　Code
Code blocks keep their line breaks and are set in a monospaced face. Naming the language does not change how they look.
```css
paragraph {
	first-line-indent:	1em
}
```
Three tildes work in place of backticks.
~~~
heading-1 {
	font-size:	20pt
}
~~~
Four spaces at the start of a line, after an empty line, also make a code block.

    page-inset-inner:	37mm
    page-inset-outer:	26mm

The paragraph after the code.
## Chapter 5　Maths
The exponent in 100^2^ sits at the upper right of the number. A reading can sit above a word: <ruby>星座<rt>seiza</rt></ruby>.
Inline maths sits within the line. Leading, for instance, is the type size $s$ times the ratio $r$, written $s \times r$; at 10.5 pt and 175% that is $10.5 \times 1.75 \approx 18.4$ pt.
Display maths sits on its own line, centred.
$$ n = \left\lfloor \frac{W - (m_{\mathrm{in}} + m_{\mathrm{out}})}{s} \right\rfloor $$
Formulas of several lines work too.
$$
\begin{aligned}
L &= \sum_{k=1}^{N} h_k + (N-1)\,g \\
  &\le H - (m_{\mathrm{top}} + m_{\mathrm{bottom}})
\end{aligned}
$$
The paragraph after the maths. It is indented. A price like \$100 stays plain if you put `\` before the sign.
You can also write \(s \times r\) inline or display it on its own line.
\[s \times r \approx 18.4\]
## Chapter 6　Figures and notes
A figure sits in the flow of the text, with its title as a caption below.
![Figure 1　Type area and margins (sample figure)](sample:figure-1 "Type area and margins")
The paragraph after the figure. A figure is never split; if it does not fit, it moves to the next page. Note numbers sit small in the text, and the notes go to the foot of the same page.[^2]
A rule such as `---` marks a change of scene. `***`, `___` and `- - -` do the same. A short centered line is printed with a blank line above and below.
---
The last paragraph. If something bothered you along the way, change the style and pour this sample in again.

[polytype]: https://polytype.ink "Polytype"
[^1]: This is a note. Check the note size and the rule above it.
[^2]: The note goes at the foot of the page that refers to it. *Emphasis* and `code` work in notes.

    This is the second paragraph of the same note.
