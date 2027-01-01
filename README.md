# Polytype Preview

**v0.1.0 Preview**（2027-01-01）

[polytype.ink](https://polytype.ink)

好きな組版で文章を組み、画面からそのまま印刷・PDF にできる Web ツールです。
A4 のプレビューを見ながら余白・書体・行送り・見出し・脚注・ページ番号を整えられます。オードリー・タン、グレン・ワイル『Plurality』（CC0）の全文も、日本語と英語で組んで印刷できます。公開版では4つの図と序章冒頭の引用を省き、原本へのリンクを添えています。Ulysses の PDF 書き出し用スタイル（.ulss）としても書き出せます。

> Ulysses 公式とは関係のない、非公式のツールです。

## できること（予定を含む）

- 自分の原稿を流し込んで、A4・見開きのプレビューで確かめる
- 両面印刷・左綴じ（フラットファイル）向けの余白
- できたスタイル（.ulss）のダウンロード
- 今使っている .ulss を読み込んで、続きから調整
- 入っているスタイルを選んで試す、自分のスタイルに名前を付けて残す
- （将来）自分のスタイルを投稿して、ほかの人のスタイルを試す
- （将来）国立国会図書館の見開き画像を1ページずつに切り分けて、A4 に組み直して印刷する

**入れた文章や画像は、あなたのブラウザの中だけで処理し、どこにも送りません。** 組版・画像の処理・印刷・PDF 化はすべてブラウザの中で行います（連絡フォームに自分で書いて送ったものだけが、外に出ます）。

## 開発者向け

ビルドは不要です。リポジトリのルートで `python3 -m http.server --bind 127.0.0.1 8000` を実行し、[ローカルの組版画面](http://127.0.0.1:8000/index.html) を開きます。

`node tools/sync-plurality.mjs` で原本を取得し、`node tools/publish-plurality.mjs` で組版用の原稿を生成します。ローカルでは `library/plurality/print-index.json` を読み、すべての図と引用を含む版を開きます。公開版の原稿は `library/plurality-public/` に生成されます。

- 指示書：`AGENTS.md`（実装）、`CLAUDE.md`（デザイン）
- 仕様書：`docs/SPEC.md`
- デザイン：`docs/DESIGN.md`、依頼は `docs/DESIGN-REQUESTS.md`
- 決めたこと：`docs/DECISIONS.md`

## 作者

Kiyohara Murasaki

## クレジット

- サンプル・収録原稿：[Plurality](https://github.com/pluralitybook/plurality) by Audrey Tang, E. Glen Weyl and the Plurality community（CC0）。日本語訳：[plurality-japanese](https://github.com/nishio/plurality-japanese)（CC0）
- 配色：[Flexoki](https://stephango.com/flexoki) by Steph Ango（MIT License）

## ライセンス

[MIT License](LICENSE)
