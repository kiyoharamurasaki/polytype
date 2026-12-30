import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import test from "node:test";
import { countBreaksInParagraphs, detectManuscriptMode, normalizeManuscript, parseMarkdown } from "../src/markdown.js";
import { correctChapter } from "../tools/plurality-edits.mjs";

const html = (source, options) => parseMarkdown(source, options).blocks.map(block => block.html).join("");

test("1〜6段の見出し、装飾の #、下線式の切り替え", () => {
  const source = Array.from({ length: 6 }, (_, n) => "#".repeat(n + 1) + " 見出し ###").join("\n");
  assert.deepEqual(parseMarkdown(source).blocks.map(block => block.level), [1, 2, 3, 4, 5, 6]);
  assert.doesNotMatch(html(source), /#/u);
  assert.equal(html("見出し\n===\n段落\n---"),
    '<p>見出し</p>\n<p>===</p>\n<p>段落</p>\n<div class="paragraph-divider"></div>\n');
  assert.equal(html("見出し\n===\n", { mode: "markdown" }), "<h1>見出し</h1>\n");
});

test("Ulysses の一行一段落と CommonMark の段落、行番号、段落内の改行", () => {
  const source = ["一  ", "二\\", "三", "", "四", "五"].join("\n");
  const result = parseMarkdown(source);
  assert.deepEqual(result.blocks.map(block => block.lines), [[0, 3], [4, 5], [5, 6]]);
  assert.equal(result.blocks[0].html, "<p>一<br>\n二<br>\n三</p>\n");
  assert.match(html(source, { mode: "markdown" }), /<p>四五<\/p>/u);
  assert.equal(html("一\u2028二\u000B三\u0085四\u2029五"), "<p>一<br>\n二<br>\n三<br>\n四</p>\n<p>五</p>\n");
});

test("本文の段落区切りと Ulysses の記法から読み方を選ぶ", () => {
  assert.equal(detectManuscriptMode("# 題\n\n一行目\n二行目"), "ulysses");
  assert.equal(detectManuscriptMode("一行目\n\n二行目\nその続き"), "markdown");
  for (const syntax of ["::目印::", "||隠す||", "++作業メモ++"]) {
    assert.equal(detectManuscriptMode("初め\n\n" + syntax), "ulysses");
    assert.equal(detectManuscriptMode("初め\n\n`" + syntax + "`"), "markdown");
  }
  assert.equal(detectManuscriptMode("一行目  \n同じ段落"), "markdown");
});

test("Ulysses の読み方でも、空行の前の改行の印で段落をつなげない", () => {
  const source = "一段落目。  \n\n二段落目。\\\n\n三段落目。  \n同じ段落。";
  const paragraphs = text => parseMarkdown(normalizeManuscript(text).text).blocks.map(block => block.html);
  assert.deepEqual(paragraphs(source), ["<p>一段落目。</p>\n", "<p>二段落目。</p>\n", "<p>三段落目。<br>\n同じ段落。</p>\n"]);
});

test("太字・強調・太字の強調、語中のアンダースコア", () => {
  assert.equal(html("**一** __二__ *三* _四_ ***五*** snake_case_name"),
    "<p><strong>一</strong> <strong>二</strong> <em>三</em> <em>四</em> <em><strong>五</strong></em> snake_case_name</p>\n");
});

test("日本語の約物と隣り合う太字と強調も効き、欧文の決まりは変えない", () => {
  for (const [source, expected] of [
    ["これは**「引用」**です。**次**も", "これは<strong>「引用」</strong>です。<strong>次</strong>も"],
    ["前**太字。**後", "前<strong>太字。</strong>後"], ["*「強調」*も", "<em>「強調」</em>も"],
    ["**注意：**次", "<strong>注意：</strong>次"], ["~~「消す」~~と", "<s>「消す」</s>と"],
    ["** 空き **。", "** 空き **。"], ["foo**(bar)**baz", "foo**(bar)**baz"],
  ]) assert.equal(html(source, { mode: "markdown" }), "<p>" + expected + "</p>\n");
});

test("日本語の行をつなげても空白を残さず、欧文の行のあいだは空ける", () => {
  for (const [source, expected] of [
    ["海の話。\nその続き。", "海の話。その続き。"], ["海の**話**\n続き", "海の<strong>話</strong>続き"],
    ["an English\nline", "an English\nline"], ["日本語\nEnglish", "日本語\nEnglish"], ["한국어\n띄어쓰기", "한국어\n띄어쓰기"],
  ]) assert.equal(html(source, { mode: "markdown" }), "<p>" + expected + "</p>\n");
});

test("引用を連結し、一段ずつ入れ子にする", () => {
  const source = "> 一\n> 二\n>> 三\n> > 四\n> 五\n本文";
  assert.equal(html(source), "<blockquote>\n<p>一</p>\n<p>二</p>\n<blockquote>\n<p>三</p>\n<p>四</p>\n</blockquote>\n<p>五</p>\n</blockquote>\n<p>本文</p>\n");
  assert.equal(parseMarkdown("> 一\n> 二", { mode: "markdown" }).blocks[0].html, "<blockquote>\n<p>一二</p>\n</blockquote>\n");
});

test("箇条書き、途中から始まる番号、二字の入れ子、空白とタブの続き行", () => {
  assert.equal(html("- 一\n* 二\n+ 三"), "<ul>\n<li>一</li>\n<li>二</li>\n<li>三</li>\n</ul>\n");
  const ordered = html("先頭\n3) 一\n4) 二\n  7. 入れ子\n  8. 続く入れ子\n5. 三\n  空白の続き\n\tタブの続き\n後段");
  assert.match(ordered, /<ol start="3">[\s\S]*<ol start="7">[\s\S]*<\/ol>[\s\S]*<li>三<br>\n空白の続き<br>\nタブの続き<\/li>\n<\/ol>\n<p>後段<\/p>/u);
  assert.doesNotMatch(html("- 項目\n\n      別の段落"), /<pre>/u);
});

test("文中コード、フェンス、字下げコード、編集画面用のコードの非対応", () => {
  assert.equal(html("`code` ``a `b` c``"), "<p><code>code</code> <code>a `b` c</code></p>\n");
  const code = parseMarkdown("```js\n> 文字  \n```\n~~~\n# 文字\n~~~\n\n    一\n\t二\n\n`` 編集画面用").blocks;
  assert.deepEqual(code.map(block => block.type), ["fence", "fence", "code_block", "paragraph"]);
  assert.equal(code[0].html, "<pre><code>&gt; 文字  \n</code></pre>\n");
  assert.equal(code[2].html, "<pre><code>一\n二\n</code></pre>\n");
});

test("各種の区切りは線なしの区切りとして出す", () => {
  assert.equal(html("---\n***\n___\n- - -\n----"), '<div class="paragraph-divider"></div>\n'.repeat(5));
});

test("リンクの説明と丸括弧、相対パス、見出しへのリンク", () => {
  assert.equal(html('### 題 {#目次-1}\n[移動](#目次-1) [説明](https://example.org/a_(b) "題") [相対](../path)'),
    '<h3 id="目次-1">題</h3>\n<p><a href="#%E7%9B%AE%E6%AC%A1-1">移動</a> <a href="https://example.org/a_(b)" title="題">説明</a> <a href="../path">相対</a></p>\n');
});

test("明示リンク・参照リンクが許可リスト外のURLを持つときはリンクを作らない", () => {
  const schemes = ["ftp:", "file:", "data:", "javascript:", "//"];
  for (const scheme of schemes) {
    const source = "[文字](" + scheme + "example.org/path)";
    assert.doesNotMatch(html(source), /href=/u);
    assert.match(html(source), /\[文字\]/u);
    assert.doesNotMatch(html("[文字][ref]\n\n[ref]: " + scheme + "example.org/path"), /href=/u);
  }
  for (const destination of ["http://example.org/", "https://example.org/", "mailto:user@example.org", "#here", "./local.md", "/local/"]) {
    assert.match(html("[文字](" + destination + ")"), /href=/u);
  }
});

test("参照リンクの二方式と三種類の説明、リンクにしない文中コード", () => {
  const source = "[表示][名前] [名前][] [別][一] [別][二] <https://example.org/> <名前@例.com> https://example.org/ `https://example.org/`\n\n" +
    "[名前]: https://example.org/ \"名前\"\n[一]: https://example.org/ '一'\n[二]: https://example.org/ (二)";
  const rendered = html(source);
  assert.equal(rendered.match(/<a /gu)?.length, 7);
  assert.equal(rendered.match(/title="名前"/gu)?.length, 2);
  assert.match(rendered, /title="一"[\s\S]*title="二"/u);
  assert.match(rendered, /href="mailto:[^"]+">名前@例\.com<\/a>/u);
  assert.match(rendered, /<code>https:\/\/example\.org\/<\/code>/u);
  assert.doesNotMatch(rendered, /\[名前\]:/u);
});

test("図のパスと題を保持し、文中の画像やリンク付き画像は読み込まない", () => {
  const source = '![図](sample:figure-1 "見本")\n![](画像.png "説明の代わり")\n文中 ![小図](images/a.png)\n[![小図](images/a.png)](https://example.org/)';
  const { blocks } = parseMarkdown(source);
  assert.deepEqual(blocks.map(block => block.type), ["figure", "figure", "paragraph", "paragraph"]);
  assert.match(blocks[0].html, /data-image-path="sample:figure-1".*data-image-title="見本"/u);
  assert.match(blocks[0].html, /<figcaption>見本<\/figcaption>/u);
  assert.match(blocks[1].html, /<figcaption>説明の代わり<\/figcaption>/u);
  assert.equal(blocks[2].html, "<p>文中 ［画像：小図］</p>\n");
  assert.equal(blocks[3].html, "<p>［画像：小図］</p>\n");
  assert.doesNotMatch(html("[見本](sample:figure-1)"), /href=/u);
});

test("画像だけの行に空行なしで続く紹介は本文になる", () => {
  const picture = "![代替テキスト](画像.png)";
  const bio = "**著者紹介**  \nここは本文です。";
  const { blocks } = parseMarkdown(`${picture}  \n${bio}`, { mode: "markdown" });
  assert.deepEqual(blocks.map(block => block.lines), [[0, 1], [1, 3]]);
  assert.deepEqual(blocks.map(block => block.sourceText), [picture + "  ", bio]);
  assert.match(blocks[0].html, /<figcaption><\/figcaption>/u);
  assert.equal(blocks[1].html, "<p><strong>著者紹介</strong><br>\nここは本文です。</p>\n");
  assert.equal(html(picture + " と同じ行の本文。\n続き。", { mode: "markdown" }), "<p>［画像：代替テキスト］ と同じ行の本文。続き。</p>\n");
});

test("HTML の図と Markdown の説明を組み、図の外の出典は本文にする", () => {
  const figure = '<figure>\n<img src="図.png" alt="代替テキスト">\n<figcaption>**図の説明** と [出典](https://example.org/)[^ref]</figcaption>\n</figure>';
  const credit = "出典：原稿の資料";
  const { blocks, notes } = parseMarkdown(`${figure}\n${credit}\n\n本文の途中<br></br>続き\n\n[^ref]: 註の内容。`, { mode: "markdown" });
  assert.equal(blocks[0].type, "figure");
  assert.match(blocks[0].html, /alt="代替テキスト"/u);
  assert.match(blocks[0].html, /<figcaption><strong>図の説明<\/strong> と <a href="https:\/\/example.org\/">出典<\/a>.*data-footnote="0-1"/u);
  assert.equal(notes.get("0-1").html, "<p>註の内容。</p>\n");
  assert.equal(blocks[0].sourceText.trimEnd(), figure);
  assert.equal(blocks[1].html, `<p>${credit}</p>\n`);
  assert.match(blocks[2].html, /本文の途中<br>\n続き/u);
  assert.equal(parseMarkdown('<img src="picture.png">').blocks[0].type, "figure");
  assert.doesNotMatch(html('<img src="picture.png" onerror="x">'), /onerror|<img/u);
  assert.match(html("<script>unsafe</script> <style>unsafe</style>"), /&lt;script&gt;.*&lt;style&gt;/u);
});

test("二重括弧やリンクのルビは公開原稿側で修正する", () => {
  const source = [
    "[項目]((https://example.org/page?a=b&c=d)（補足）",
    "（[参照](https://example.org/ref)と[別の項目]((https://example.org/item_(2)))）",
    "[通常のリンク](https://example.org/item_(3))",
    "[金盾](https://example.org/)<sup>きん　じゅん</sup>",
  ].join("\n\n");
  assert.doesNotMatch(html(source), /href="https:\/\/example\.org\/page[^"]*">項目/u);
  const { blocks } = parseMarkdown(correctChapter(source, "ja/11.md"), { mode: "markdown" });
  assert.equal(blocks[0].html, '<p><a href="https://example.org/page?a=b&amp;c=d">項目</a>（補足）</p>\n');
  assert.equal(blocks[1].html, '<p>（<a href="https://example.org/ref">参照</a>と<a href="https://example.org/item_(2)">別の項目</a>）</p>\n');
  assert.equal(blocks[2].html, '<p><a href="https://example.org/item_(3)">通常のリンク</a></p>\n');
  assert.match(blocks[3].html, /<a href="https:\/\/example.org\/"><ruby>金<rt>きん<\/rt><\/ruby><ruby>盾<rt>じゅん<\/rt><\/ruby><\/a>/u);
  assert.match(html(correctChapter("1002\\=10,000件。", "ja/12.md")), /100<sup>2<\/sup>=\u200B10,000/u);
});

test("HTML の上下付きと、漢字の続きに付けたかなのルビを読む", () => {
  const rendered = html("天体観測<sup>かん そく</sup>、星座<sup>せいざ</sup>と x<sup>2</sup>、H<sub>2</sub>O");
  assert.match(rendered, /天体<ruby>観<rt>かん<\/rt><\/ruby><ruby>測<rt>そく<\/rt><\/ruby>/u);
  assert.match(rendered, /<ruby>星座<rt>せいざ<\/rt><\/ruby>と x<sup>2<\/sup>、H<sub>2<\/sub>O/u);
  assert.equal(html("<ruby>星座<rt>せいざ</rt></ruby>"), "<p><ruby>星座<rt>せいざ</rt></ruby></p>\n");
  assert.match(html('<ruby onmouseover="x">星座<rt>せいざ</rt></ruby>'), /&lt;ruby onmouseover=/u);
});

test("記号のエスケープ、HTMLを通さない、brは改行、コメント後の本文は残す", () => {
  const source = "\\*一\\* \\_二\\_ \\# \\| \\$ \\`三\\`\n\\# 先頭\n1\\. 先頭\n" +
    "一<br>二<br />三<br/>四 <b>平文</b> &lt;br&gt; `<br>`\n" +
    "<!-- 行頭 -->後ろ\n<!-- 複数行\n -->残る\n前<!-- 中\n途中 -->後\n<!-- 未完了\n# 残る見出し";
  const rendered = html(source);
  assert.match(rendered, /<p>\*一\* _二_ # \| \$ `三`<\/p>\n<p># 先頭<\/p>\n<p>1\. 先頭<\/p>/u);
  assert.equal(rendered.match(/<br>/gu)?.length, 3);
  assert.match(rendered, /&lt;b&gt;平文&lt;\/b&gt; &lt;br&gt; <code>&lt;br&gt;<\/code>/u);
  assert.match(rendered, /<p>後ろ<\/p>\n<p>残る<\/p>\n<p>前後<\/p>/u);
  assert.match(rendered, /<h1>残る見出し<\/h1>/u);
  assert.doesNotMatch(rendered, /行頭|複数行|途中/u);
});

test("Markdown の註は空行か次の註まで続き、Ulysses の註は行で区切る", () => {
  const source = "本文[^a]と次の註[^b]。\n\n[^a]: 最初の行。\n手で折った続き。\n\n    二つ目の段落。\n[^b]: 別の註。\n\n後の本文。";
  const regular = parseMarkdown(source, { mode: "markdown" });
  const ulysses = parseMarkdown(source, { mode: "ulysses" });
  assert.match(ulysses.blocks.map(block => block.html).join(""), /手で折った続き。/u);
  assert.doesNotMatch(regular.blocks.map(block => block.html).join(""), /手で折った続き|二つ目の段落/u);
  assert.match(regular.notes.get("0-1").html, /最初の行。[\s\S]*手で折った続き。[\s\S]*<p>二つ目の段落。<\/p>/u);
  assert.equal(regular.notes.get("0-2").html, "<p>別の註。</p>\n");
  assert.equal(regular.blocks.at(-1).html, "<p>後の本文。</p>\n");
  const indented = "本文[^a]。\n\n[^a]: 最初の行。\n\n    二つ目の段落。";
  assert.match(html(indented), /data-footnote/u);
  assert.equal(parseMarkdown(indented).notes.get("0-1").html, "<p>最初の行。</p>\n<p>二つ目の段落。</p>\n");
});

test("括弧の TeX 区切りは対があるときだけ組み、コードには適用しない", () => {
  const source = "本文 \\(a+b\\) と `\\(c+d\\)`。\n\n\\[x=y\\]\n\n閉じていない \\(z";
  const blocks = parseMarkdown(source, { mode: "markdown" }).blocks;
  assert.match(blocks[0].html, /class="katex"/u);
  assert.match(blocks[0].html, /<code>\\\(c\+d\\\)<\/code>/u);
  assert.match(blocks[1].html, /class="katex-display"/u);
  assert.doesNotMatch(blocks[2].html, /katex/u);
  assert.match(blocks[2].html, /\(z/u);
});

test("表の列揃えとエスケープを守り、列数不一致や表の後の本文を吸い込まない", () => {
  const source = "| 左 | 中 | 右 |\n| :--- | :---: | ---: |\n| \\|\\|普通\\|\\| | `a \\| b` | 終 |\n表の後\n縦棒 | のある本文\n---";
  const { blocks } = parseMarkdown(source);
  assert.deepEqual(blocks.map(block => block.type), ["table", "paragraph", "paragraph", "hr"]);
  assert.equal(blocks[1].html, "<p>表の後</p>\n");
  assert.match(blocks[0].html, /text-align:left[\s\S]*text-align:center[\s\S]*text-align:right/u);
  assert.match(blocks[0].html, /<td style="text-align:left">\|\|普通\|\|<\/td>/u);
  assert.match(blocks[0].html, /<code>a \| b<\/code>/u);
  assert.doesNotMatch(blocks[0].html, /<del>/u);
});

test("定義リスト、取り消し線、チェックリスト、絵文字とマーカー", () => {
  const source = "用語\n: 説明\n\n- [ ] 一\n- [x] 二\n- [X] 三\n" +
    "~~旧~~ ==印== ::マーカー:: 📝 :memo: :no_such_emoji: H~2~O X^2^";
  const rendered = html(source);
  assert.match(rendered, /<dt>用語<\/dt>\n<dd>説明<\/dd>/u);
  assert.equal(rendered.match(/☑/gu)?.length, 2);
  assert.match(rendered, /☐/u);
  assert.match(rendered, /<s>旧<\/s> 印 マーカー 📝 📝 :no_such_emoji: H<sub>2<\/sub>O X<sup>2<\/sup>/u);
  assert.doesNotMatch(rendered, /<input|<mark/u);
});

test("削除の中身を出力せず、文中コードやエスケープした縦棒は残す", () => {
  const source = "前||**消す文字**[^a]||後[^b]。\n`||コード||` \\|\\|通常\\|\\|\n[^a]: 消す注\n[^b]: 残る注";
  const result = parseMarkdown(source);
  assert.equal(result.blocks[0].html, '<p>前後\u2060<sup data-footnote="0-1">1</sup>。</p>\n');
  assert.equal(result.blocks[1].html, "<p><code>||コード||</code> ||通常||</p>\n");
  assert.doesNotMatch(html(source), /消す文字|<del>/u);
  assert.deepEqual([...result.notes.values()], [{ number: 1, html: "<p>残る注</p>\n", sourceText: "[^b]: 残る注" }]);
  assert.equal(html("前||文字||後", { mode: "markdown" }), "<p>前||文字||後</p>\n");
});

test("コード内にコメントや定義を見つけても解釈しない。脚注番号は章内で再利用する", () => {
  const source = [
    "# 第一章", "`++字++`、`<!-- 字 -->`、`[^a]` 同じ注[^a]を再度[^a]。[参照][id]",
    "[^a]: *正しい注*", '[id]: https://example.org/ "題"', "",
    "```text", "[^a]: 誤った注", "[id]: https://example.org/other", "```", "",
    "# 第二章", "同じIDの注[^a]",
  ].join("\n");
  const parsed = parseMarkdown(source);
  assert.deepEqual([...parsed.notes.keys()], ["1-1", "2-1"]);
  assert.match(parsed.notes.get("1-1").html, /<em>正しい注<\/em>/u);
  assert.equal(parsed.notes.get("2-1").number, 1);
  const rendered = parsed.blocks.map(block => block.html).join("");
  assert.match(rendered, /<code>\+\+字\+\+<\/code>、<code>&lt;!-- 字 --&gt;<\/code>、<code>\[\^a\]<\/code>/u);
  assert.doesNotMatch(rendered, /href="https:\/\/example\.org\/other"/u);
  assert.equal(rendered.match(/data-footnote="1-1"/gu)?.length, 2);
  assert.equal(rendered.match(/data-footnote=/gu)?.length, 3);
});

test("文中のTeXを先に解釈し、独立式と複数行の式、通貨のエスケープに対応", () => {
  const source = "式 $x\\_1$ と $\\{x\\}$、金額は \\$100。\n$$ n = 1 $$\n$$\nx + y\n$$";
  const parsed = parseMarkdown(source);
  assert.deepEqual(parsed.blocks.map(block => block.type), ["paragraph", "math_block", "math_block"]);
  assert.equal(parsed.blocks[0].html.match(/class="katex"/gu)?.length, 2);
  assert.match(parsed.blocks[0].html, /金額は \$100/u);
  assert.doesNotMatch(html(source), /katex-error/u);
});

test("Markdown XLのコメントと非対応の編集用記法", () => {
  const source = "%% 消す\n一++消す++二\n{文字}\n~~生ソース\n~文字~\n(fn) (img) (tbl) (toc)";
  assert.equal(html(source), "<p>一二</p>\n<p>{文字}</p>\n<p>~~生ソース</p>\n<p><sub>文字</sub></p>\n<p>(fn) (img) (tbl) (toc)</p>\n");
  assert.match(html("%% 通常の文字 ++通常の文字++", { mode: "markdown" }), /%% 通常の文字 \+\+通常の文字\+\+/u);
});

test("原稿の改行を整えてもリスト・引用・字下げコード・数式・明示的改行を維持する", () => {
  const source = "　本文\u2028続き\u000B三\u0085四\r\n段落  \r\n続き\r\n\r\n" +
    "- 一\r\n  - 二\r\n\t続き\r\n\r\n> 引用\r\n>  次\r\n\r\n    コード\t \r\n\r\n$$\r\n x\r\n$$";
  const corrected = normalizeManuscript(source);
  assert.equal(corrected.softBreaks, 3);
  assert.equal(corrected.changed, true);
  assert.match(corrected.text, /^本文\n続き\n三\n四\n段落 {2}\n続き/u);
  assert.match(corrected.text, /- 一\n  - 二\n\t続き\n\n> 引用\n>  次\n\n {4}コード\t \n\n\$\$\n x\n\$\$/u);
  assert.deepEqual(normalizeManuscript("一\n\n二", { mode: "markdown" }), {
    text: "一\n\n二", changed: false, softBreaks: 0,
  });
  assert.deepEqual(normalizeManuscript("`code\u2028code`\u2028次"), {
    text: "`code\u2028code`\n次", changed: true, softBreaks: 1,
  });
});

test("組版チェック用サンプルとPlurality序章を通常の入口で解釈する", async () => {
  const read = name => readFile(new URL("../samples/" + name, import.meta.url), "utf8");
  const check = parseMarkdown(await read("check.md"));
  assert.equal(check.blocks.filter(block => block.type === "table").length, 1);
  assert.equal(check.blocks.filter(block => block.type === "figure").length, 2);
  assert.equal(check.blocks.filter(block => block.type === "math_block").length, 3);
  assert.ok([...check.notes.values()].some(note => /同じ注の二つ目の段落/u.test(note.html)));
  assert.equal(check.notes.size, 2);
  const preface = parseMarkdown(await read("plurality-preface-ja.md"), { mode: "markdown" });
  const body = preface.blocks.filter(block => block.type === "paragraph");
  const plurality = preface.blocks.map(block => block.html).join("");
  assert.match(plurality, /<h1>複数性を見る<\/h1>/u);
  assert.equal(body.length, 9);
  assert.match(body[0].html, /^<p>インターネットの到来/u);
  assert.match(body.at(-1).html, /^<p>さあ、未来を解放/u);
  assert.equal(preface.notes.size, 1);
});

test("公開用のPluralityは全章と省略箇所の説明を収録する", async () => {
  const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");
  const manifest = JSON.parse(await read("samples/plurality-index.json"));
  const counts = { ja: 32, en: 35, de: 34 };
  const figureNotices = { ja: "この図は他社", en: "This figure contains a screenshot", de: "Diese Abbildung enthält ein Bildschirmfoto" };
  const quotationNotices = { ja: "ここにあった引用は", en: "The quotation that appeared here", de: "Das Zitat an dieser Stelle" };
  const omittedFigures = /\/(?:communitynotes\.png|worldcongress\.png|gitcoin_projectpage\.png|chatgpt_adoption\.png|6-0-A\.jpg)/u;
  const assets = new Set();

  for (const [language, chapterCount] of Object.entries(counts)) {
    const { chapters, figures } = manifest[language];
    assert.equal(chapters.length, chapterCount);
    for (const chapter of chapters) assert.match(chapter.file, /^library\/plurality-public\//u);
    for (const [reference, file] of Object.entries(figures)) {
      assert.doesNotMatch(reference, omittedFigures);
      assert.match(file, /^library\/plurality-public\/figures\//u);
      assets.add(file.split("/").at(-1));
    }
    const book = (await Promise.all(chapters.map(({ file }) => read(file)))).join("\n\n");
    assert.doesNotMatch(book, omittedFigures);
    const paragraphs = book.split(/\r?\n\r?\n/u);
    const descriptions = paragraphs.flatMap((paragraph, index) =>
      paragraph.startsWith(figureNotices[language]) ? [paragraphs[index + 1].match(/\d-\d-[A-Z]/u)?.[0]] : []);
    assert.deepEqual(descriptions, ["5-4-A", "5-6-A", "5-7-B", "6-0-A"]);
    assert.equal(book.split(/\r?\n/u).filter(line => line.startsWith(quotationNotices[language])).length, 1);
  }

  const directory = new URL("../library/plurality-public/figures/", import.meta.url);
  assert.deepEqual((await readdir(directory)).sort(), [...assets].sort());
});

test("Obsidian の埋め込みと手元の場所の画像を図にし、リンクには手元の場所を残さない", () => {
  const figures = source => parseMarkdown(source, { mode: "markdown" }).blocks.map(block => block.html).join("");
  assert.match(figures("![[図/写真 1.png|300]]"), /data-image-path="%E5%9B%B3\/%E5%86%99%E7%9C%9F%201.png" data-image-alt=""/u);
  assert.match(figures("![[a.png|説明]]"), /data-image-path="a.png" data-image-alt="説明"/u);
  assert.match(figures("![外](file:///x/a.png)"), /data-image-path="file:\/\/\/x\/a.png"/u);
  assert.doesNotMatch(figures("[外](file:///x/a.md) ![[ノート]] `![[a.png]]`"), /<a |<figure/u);
});

test("段落の中に改行がある原稿だけを見分ける", () => {
  assert.equal(countBreaksInParagraphs("---\ntitle: 題\nauthor: 名\n---\n\n# 題\n\n一段落目。\n\n- 項目\n- 項目"), 0);
  assert.equal(countBreaksInParagraphs("# 題\n\n一行目\n二行目\n三行目\n\n次の段落"), 2);
  assert.equal(countBreaksInParagraphs("> 一行目\n> 二行目"), 1);
  assert.equal(countBreaksInParagraphs("![](a.png)\n**名前**  \n紹介の文。\n\n次の段落"), 0);
});
