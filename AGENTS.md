# AGENTS.md

このリポジトリで作業するエージェント（主に Codex）への指示書です。作業を始める前に必ず全部読んでください。

## プロジェクトの概要

サイト名は **Polytype**。**好きな組版で文章を組み、画面からそのまま印刷・PDF にできる Web ツール**を作ります。
もとは Ulysses の PDF 書き出し用スタイル（.ulss）を日本語向けに調整するツールで、その機能（.ulss の書き出し・読み込み）は出力の一つとして残します。Ulysses 公式とは無関係の非公式ツールです。

- 利用者は画面左の設定を変えて、右の A4 プレビュー（見開き・自動ページ分け）で確かめる
- 自分の原稿を流し込める。既定の原稿はオードリー・タン、グレン・ワイル『Plurality』（CC0）
- **『Plurality』を章ごと・言語ごとに選んで、好きな組版で印刷できる**（多言語版があるので多言語の組版に対応する）
- 画面から印刷・PDF 保存できる。Ulysses 用には .ulss をコピー／ダウンロードできる
- 既存の .ulss を読み込んで、続きから調整できる
- みんなのスタイルをプリセットとして選べ、投稿フォームから自分のスタイルを投稿できる
- オープンソースのコミュニティ（Plurality の翻訳者・読者、Ulysses ユーザー）への貢献を意図している
- 将来：国立国会図書館の見開き画像を1ページずつ切り分け、A4 に組み直して印刷する機能（`docs/SPEC.md` 12章）

**大原則：利用者の原稿・画像・PDF・設定はサーバーに上げない。** 処理はすべてブラウザの中で行う（`docs/SPEC.md` の P章）。例外は投稿フォームで利用者が送信したスタイルだけ。これに反する実装（外部への送信、アクセス解析で内容を送るなど）は、どんな理由でもしない。

**動く版の入口は `index.html` です。** ローカルで配信してブラウザで確認し、機能の仕様は `docs/SPEC.md` と `docs/MARKDOWN.md` を参照してください。

## 役割分担（重要）

このプロジェクトは **Codex と Claude の分業** で進めます。

| 担当 | 範囲 |
|---|---|
| **Codex（あなた）** | JavaScript のロジック全般、HTML の構造、データ、テスト、GitHub Actions、Cloudflare Worker、ビルド・デプロイ設定 |
| **Claude** | 見た目のデザイン全般：`src/styles/` 以下の CSS、配色・書体・余白・レイアウト・コンポーネントの見た目、`docs/DESIGN.md` |

Codex が守ること：

1. **見た目は決めない。** 新しい UI 部品を作るときは、意味の通る HTML と `docs/DESIGN.md` に書かれたクラス名を使い、機能に最低限必要な CSS だけを書く（表示／非表示、スクロール、プレビュー用紙の寸法など）。色・書体・角丸・影・余白の調整はしない。
2. **CSS は `src/styles/` のファイルに置く。** JS の中に見た目のスタイルを書かない（プレビューの用紙・本文の組版は例外。これは機能そのものなので `src/preview/` で扱ってよい）。
3. **デザインが必要になったら記録する。** 新しい画面や部品を足したら、`docs/DESIGN-REQUESTS.md` に「何の部品か・状態（hover/disabled/error など）・置き場所」を1項目ずつ追記する。Claude がそれを見てデザインする。
4. **Claude が書いた CSS を書き換えない。** 機能上どうしても必要な変更は最小限にし、`docs/DESIGN-REQUESTS.md` に理由を書く。

## 技術方針

- **ビルドなし。** 素の HTML + ES Modules + CSS。npm の依存は原則入れない（テスト用の Playwright だけは可）。例外：数式の KaTeX（MIT）と、Markdown の解釈に使う markdown-it（MIT）とそのプラグインは、配布用ファイルをリポジトリに同梱して使う（`vendor/katex/`、`vendor/markdown-it/`。CDN から読まない。版を固定し、ライセンス全文を `THIRD_PARTY_NOTICES.md` に載せる。足すプラグインは `docs/MARKDOWN.md` の「解釈器」の節にあるものだけ）。GitHub Pages にそのまま置けば動く形にする。
- **すべてブラウザ内で完結。** 原稿やスタイルをサーバーに送らない（投稿フォームで利用者が明示的に送る場合だけ例外）。
- **UI の文言は日本語。** コード・コメント・コミットメッセージは英語でも日本語でもよい。
- 保存は `localStorage`（try/catch で包む。使えなくても動くこと）。
- 公開先は GitHub Pages、投稿の受け口だけ Cloudflare Workers（Phase 3）。

## ディレクトリ構成（目標）

```
/index.html                 公開ページ（エントリ）
/src/app.js                 起動・各モジュールの結線
/src/settings.js            設定項目の定義（キー・型・範囲・既定値・ラベル）とプリセット
/src/ulss/generate.js       設定 → .ulss テキスト
/src/ulss/parse.js          .ulss テキスト → 設定（読み込み機能）
/src/markdown.js            原稿（Markdown の一部）→ ブロック列
/src/preview/paginate.js    ブロック列 → ページ（自動ページ分け・脚注配置）
/src/preview/zoom.js        拡大縮小
/src/print/                 画面からの印刷・PDF
/src/storage.js             localStorage の読み書き
/src/styles/tokens.css      デザイントークン（Claude 担当）
/src/styles/app.css         画面のスタイル（Claude 担当）
/styles/                    共有スタイル集（*.ulss と index.json）※Phase 2
/library/plurality/          『Plurality』の原稿（CC0、取り込みスクリプトで作る。Phase 2）
/tools/                     取り込みスクリプトなど
/samples/                   テスト原稿（print-test.md など）
/tests/                     node:test のテスト、Playwright の確認スクリプト
/worker/                    Cloudflare Worker（Phase 3）
/.github/workflows/         Actions（Phase 2〜3）
/docs/                      仕様書・設計メモ
```

## 作業の進め方

フェーズの詳細と受け入れ条件は `docs/SPEC.md` にあります。**フェーズは順番に進め、各フェーズの受け入れ条件をすべて満たしてから次へ進んでください。**

- Phase 1：試作品をモジュールに分けて移植し、画面からの印刷と .ulss のダウンロードを足す（作者が自分のスタイルを作りながら GUI を検証する段階）
- Phase 2：『Plurality』の取り込みと多言語の組版
- Phase 3：共有スタイル集とプリセット一覧
- Phase 4：投稿フォーム、Cloudflare Worker、承認フロー
- Phase 5：公開前の仕上げ

## 確認方法

- `node --test tests/` が通ること（.ulss の生成と読み込みの往復、Markdown の解釈など）
- Markdown の解釈は markdown-it で行い、Ulysses 特有の書き方は自前の小さなプラグインで足す（`docs/MARKDOWN.md` の「解釈器」）。表の全項目と「試作品の既知の問題」をテストで押さえること。書き方を足したり変えたりしたら、表と `samples/check.md` も一緒に直す
- ローカルで `python3 -m http.server` などで配信し、ブラウザで `index.html` を開いて動作を確かめる
- プレビューのページ分けを変えたら、Playwright のスクリプトでサンプル原稿のページ数と各ページの先頭の文字を確かめる

## やってはいけないこと

- 著作権のある文章をサンプルやテストに入れない。使ってよいのは『Plurality』（CC0）、パブリックドメインの文章、自作の文章だけ。自作の文章でも、既存の文章（辞書・百科事典の定義など）の言い回しをなぞらない。『Plurality』の日本語は人が訳した版を使い、機械翻訳の版（`japanese-auto`）は使わない。
- Ulysses の付属スタイル（Swiss Knife など）の本文をそのままコピーしない。生成するひな形は `docs/SPEC.md` の方針どおり自前で書く。
- 秘密の値（GitHub のトークンなど）をリポジトリやフロントエンドのコードに入れない。
- 利用者の原稿・画像・PDF・設定を外部に送らない（P章）。新しい通信先を足すときは、Content Security Policy と `docs/DECISIONS.md` を更新し、作者に確認する。
- 「Ulysses 公式」と誤解される名前・表記・ロゴを使わない。

## 未確定のこと

`docs/SPEC.md` の「未確認事項」を見てください。Ulysses 側の挙動で確かめていないものがあります。推測で実装したところは、コードにコメントを残し、`docs/SPEC.md` の該当項目に追記してください。
