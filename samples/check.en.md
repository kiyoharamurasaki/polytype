# Typesetting check sample
###### Edited by Polytype
## Chapter 1　Text and paragraphs
This text was written to check typesetting in Polytype. It runs through what Markdown can express. Once you have made a style, look over this sample first.[^1]
This is the second paragraph. If its first line is indented, the indent setting works. The paragraph right after a heading is not indented, so compare it with the first one.
English hyphenates in justified text. Polytype checks margins, line spacing and footnotes before anything reaches the printer, so watch how the word spacing stretches in a long line.
### 1.1　Inline formatting
**Bold** and *emphasis*, ~~strikethrough~~, H~2~O and X^2^, `inline code`, [a link](https://polytype.ink) share one line.
The text inside `||…||` is discarded. “Before||discarded||after” is set as “Beforeafter”.
## Chapter 2　Quotes and lists
A quotation sets off other people’s words from your own. Consecutive quoted lines are set as one block.
> Print it, and the habits the screen hid begin to show.
> How wide the margins are, how tight the lines, how heavy the headings.
> So in the end, you hold it and check.
The paragraph after a quotation. This one is indented.
A bulleted list looks like this. Indent an item to nest it.
- Margins
  - Top and bottom
  - Inner and outer
- Body: typeface, size, leading
- Notes: rule and type size
A numbered list counts from the number you start with.
3. Pour in the manuscript
4. Adjust the style
5. Print, bind, read

Type area
: The part of the page where the text is set.
Inner margin
: The margin on the binding side. For left-bound two-sided printing, the left of odd pages and the right of even pages.
## Chapter 3　Tables
Tables have no vertical rules: only rules above, below, and under the header. A colon in the separator row aligns each column left, centre or right.
| Setting | Value | Unit |
| :--- | :---: | ---: |
| Paper | A4 | – |
| Body size | 10.5 | pt |
| Leading | 175 | % |
| Inner margin | 37 | mm |
The paragraph after the table. A long table runs onto the next page, and the header row is set again there.
## Chapter 4　Code
Code blocks are set in a monospaced face. [Polytype](https://polytype.ink) and `inline code` take the colour you pick in the style.
```css
paragraph {
  first-line-indent: 1em
}
```
The paragraph after the code. A note number sits small in the text.[^2]
## Chapter 5　Maths
Inline maths sits within the line. Leading, for instance, is the type size $s$ times the ratio $r$, written $s \times r$; at 10.5 pt and 175% that is 10.5 × 1.75 ≈ 18.4 pt.
Display maths sits on its own line, centred.
$$ n = \left\lfloor \frac{W - (m_{\mathrm{in}} + m_{\mathrm{out}})}{s} \right\rfloor $$
The paragraph after the maths. It is indented. A price like \$100 stays plain if you put `\` before the sign.
## Chapter 6　Figures and notes
A figure sits in the flow of the text, with a caption below.
![Figure 1　Type area and margins (sample figure)](sample:figure-1 "Type area and margins")
The paragraph after the figure. A figure is never split; if it does not fit, it moves to the next page.
---
The last paragraph. If something bothered you along the way, change the style and pour this sample in again.

[^1]: This is a note. Check the note size and the rule above it.
[^2]: The note goes at the foot of the page that refers to it.
