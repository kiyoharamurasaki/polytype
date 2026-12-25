# 英語・ドイツ語の文言の見直し案

2026-12-25 の[「英語とドイツ語の画面の言葉」](DESIGN-REQUESTS.md#英語とドイツ語の画面の言葉2026-12-25claude-から-codex-へ)で決定した内容に置き換わりました。

2026-12-22 に組版画面の共通文言と About の全文を確認。以下は既存の文言への提案。今回追加した部品には、同じ用語で文言を入れている。

| 場所 | 英語案 | ドイツ語案 | 理由 |
|---|---|---|---|
| 開始画面の機能 | Lay out Markdown (.md) for PDF · Edit Ulysses styles (.ulss) with a live preview | Markdown (.md) für PDF setzen · Ulysses-Stile (.ulss) mit Live-Vorschau bearbeiten | 二つの機能を同じ調子の動詞で示す |
| ドロップと貼り付け | Drop a manuscript or style here · You can also paste with ⌘V or Ctrl+V. Polytype detects the format. | Manuskript oder Stil hier ablegen · Auch per ⌘V oder Strg+V. Polytype erkennt das Format. | .txt と .ulstyle も読める。Windows の操作も分かる |
| 本を試す | Typeset Plurality | Plurality setzen | 同梱の本を開く操作が分かる |
| 原稿メニュー | Open another manuscript · View source text · Close manuscript | Anderes Manuskript öffnen · Originaltext anzeigen · Manuskript schließen | 書類を閉じる操作と、メニューを閉じる操作を区別できる |
| 表示とページ送り | Table of contents · Fit width · Show guides · Previous spread / Next spread | Inhaltsverzeichnis · An Breite anpassen · Hilfslinien anzeigen · Vorherige Doppelseite / Nächste Doppelseite | 操作名と読み上げの文言をそろえる。スマホと片面1ページの表示では page / Seite |
| 書体と揃え | Font family · Weight · Justified / Left-aligned | Schriftfamilie · Schriftschnitt · Blocksatz / Linksbündig | 書体、太さ、揃えを明確に区別できる。Schriftgrad、Zeilenabstand、Einzug、Innen、Außen は現行を推奨 |
| 綴じ方 | Unbound / Punch holes on the left | Ohne Bindung / Linke Lochung | とじ方と位置が分かる短い選択肢にする |
| 注と罫線 | Footnotes and separator · Separator length · Separator thickness | Fußnoten und Trennlinie · Linienlänge · Linienstärke | Notes と rule だけでは意味が広い |
| 印刷 | Print / Save as PDF · Specific pages · In the print dialog, choose “Save as PDF”. For double-sided printing, flip on the long edge. | Drucken / Als PDF speichern · Bestimmte Seiten · Wählen Sie im Druckdialog „Als PDF speichern“. Beim beidseitigen Druck an der langen Kante wenden. | ボタンと印刷画面で行う操作を具体的に示す |
| 終了 | End session · Delete and finish · Your manuscript and images will be deleted from this browser. | Sitzung beenden · Löschen und beenden · Manuskript und Bilder werden aus diesem Browser gelöscht. | 何を消すかを明示する。現在の “Remove what this browser holds” は範囲が広すぎる |
| 終了画面の題 | See you. | Bis bald. | 日本語は「またね。」 |
| 終了画面（設定を残す） | Your manuscript and images are all cleared. | Manuskript und Bilder sind vollständig gelöscht. | 消したものだけを一行で表示 |
| 終了画面（設定も消す） | Your manuscript, images and style settings are all cleared. | Manuskript, Bilder und Stileinstellungen sind vollständig gelöscht. | スタイルの設定も消した場合 |
| About の導入 | Polytype is a browser-based typesetting tool. Lay out Markdown for print or PDF, or preview and edit Ulysses styles. | Polytype ist ein Satzwerkzeug für den Browser. Setzen Sie Markdown-Texte für Druck oder PDF und bearbeiten Sie Ulysses-Stile mit einer Druckvorschau. | 製品の二つの使い方を簡潔に示す |
| About の使い方 | Open a manuscript or style. Choose a template or a saved style. Adjust the layout, then print or save a PDF. | Öffnen Sie ein Manuskript oder einen Stil. Wählen Sie eine Vorlage oder einen gespeicherten Stil. Passen Sie den Satz an und drucken Sie oder speichern Sie ein PDF. | スタイル保存の追加と「和文 Binder」1件への変更に合わせる |
| About の Ulysses | Import a style from Ulysses | Einen Ulysses-Stil importieren | 見出しを短くそろえる。操作手順の .ulstyle と .ulss の区別は現行を推奨 |
| プライバシーと謝辞 | Your manuscript stays in this browser · About Polytype and credits · Source text and editions | Ihr Manuskript bleibt in diesem Browser · Über Polytype und Danksagung · Buch und Ausgaben | ブラウザ内保存と全文の収録に合わせる。謝辞の著者・ツール名・ライセンス名は現行を推奨 |
| コーヒー | Polytype is free. If you find it useful, you can buy its author a coffee. | Polytype ist kostenlos. Wenn es Ihnen hilft, können Sie dem Autor einen Kaffee spendieren. | リンクが決まったときに使える控えめな案 |

エラー表示、ファイル名、作者、用紙形式、数値単位の文言も確認。エラーの現行文は失敗した操作を特定できるので、継続して使える。
