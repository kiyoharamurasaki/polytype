# Polytype.

Polytype について

Polytype は、ブラウザで動く組版のツールです。Markdown（.md）の原稿をレイアウトして、印刷や PDF にできます。スタイルシートは、Ulysses と同じ .ulss です。Ulysses のスタイルを開いて、刷り上がりを見ながら編集することもできます。

Ulysses が好きだから作りました。

## 使い方

1. **原稿かスタイルを入れる。** .md か .ulss のファイルをドロップするか選びます。画像つきの原稿はフォルダごとドロップできます。Ulysses の原稿は、書き出しの「テキスト」で TextPack か TextBundle を選ぶと、画像も一緒に入ります。原稿なのかスタイルなのかは、自動で判断します。原稿はお使いのエディタで直し、ここでは開き直すだけです。
2. **テンプレートを選ぶ。** 刷って綴じるのか、PDF で読むのか。目的に近いものから始めます。.ulss を入れたときは、そのスタイルから始まります。
3. **調整して、刷る。** 紙の大きさ、余白、文字、色を整えて、印刷するか PDF に。.ulss をダウンロードしておくと、あとで Polytype で開いて同じ設定に戻せます。Ulysses を使っていなくても、設定の控えになります。

日本語の原稿を印刷・PDF にするときは、句読点や括弧の詰めに対応している Chrome をおすすめします。

## Ulysses のスタイルを持ってくるには

1. Ulysses の 設定 › スタイル でスタイルを選び、「スタイルを書き出す」を押します。
2. 「Ulysses スタイルパッケージ（.ulstyle）」か「スタイルシートファイル（.ulss）」で保存します。
3. 保存したファイルを Polytype で開きます。

## Ulysses にスタイルを入れるには

1. Polytype の「.ulss をダウンロード」でスタイルを保存します。
2. Mac の Finder で、保存した .ulss ファイルを開きます。
3. Ulysses の書き出しプレビューで PDF を選び、書き出しスタイルの一覧から追加したスタイルを選びます。

Ulysses にない設定（用紙の名前、単位、パンチ穴の目印、本文の太さ、欧文の書体、数式の前後の空き）は、ファイルの最初にまとめて書いてあります。Polytype で開くと、そのまま使われます。

## 原稿はサーバーに送りません

原稿、画像、PDF、設定は、すべてこのブラウザの中だけで扱います。作業を再開できるように原稿と設定をこのブラウザに保存します。

## もっと知る

- [組み方の決まり](./layout.html)：Polytype が自動でしていること
- [Gemini に聞く](#notebook)：組み方の決まりを質問できます。Google のアカウントが要ります
- [ロードマップ](#roadmap)：いまできること、まだできないこと、次に作るもの
- [更新履歴](#changelog)：変わったこと
- [ソース](#source)：GitHub で公開しています
- [連絡する](#contact)：不具合や希望

## 謝辞

配色
: [Flexoki](https://stephango.com/flexoki) （Steph Ango、MIT ライセンス）

見本の文章
: E・グレン・ワイル、オードリー・タンと ⿻ コミュニティ『Plurality』の[英語の原書](https://plurality.net/)、[日本語版](https://plurality.net/ja/)、[ドイツ語版](https://plurality.net/de/) （いずれも CC0）。Polytype の公開版では、各言語で他社の画面やロゴを含む4つの図と、序章冒頭のダライ・ラマ14世の引用1つを外しています。

Markdown の解釈
: [markdown-it](https://github.com/markdown-it/markdown-it) （MIT ライセンス）

数式
: [KaTeX](https://katex.org/) （MIT ライセンス）

Ulysses
: Polytype は Ulysses の公式のツールではありません。.ulss の書き方は公開されている資料に沿っています。

## ライセンス

Polytype は [MIT ライセンス](./LICENSE)です。作った人は [Kiyohara Murasaki](https://kiyoharamurasaki.com) です。

Polytype は無料です。気に入ったら、[コーヒーを一杯](#coffee)。

[特定商取引法に基づく表記](./legal.html)
