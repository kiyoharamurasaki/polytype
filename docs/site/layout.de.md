# Satzregeln

Alles, was Polytype von selbst tut, bei jedem Manuskript gleich. Wo es eine Einstellung gibt, ist sie genannt. Der Rest lässt sich noch nicht ändern.

## Wo wird die Seite umbrochen?

- Eine Überschrift mit `#` beginnt eine neue Seite. Die Fußnoten zählen dort wieder ab 1.
- Überschriften am Seitenende wandern möglichst gemeinsam mit dem folgenden Absatz auf die nächste Seite.
- Läuft ein Absatz über die Seite, wird er so geteilt, dass keine einzelne Zeile auf der nächsten Seite steht. Im Japanischen darf eine Zeile stehen bleiben, wenn sie länger als ein Drittel der Satzbreite ist. Auch wenn sonst eine große Lücke entstünde, kann eine kurze Zeile bleiben.
- Würde nur die letzte Zeile eines Kapitels überlaufen, erhält die Seite davor eine Zeile mehr im unteren Rand, sofern die Seitenzahl dafür genug Platz lässt.
- Tabellen werden zwischen Zeilen, Listen zwischen Punkten geteilt. Eine fortgesetzte Tabelle wiederholt ihre Kopfzeile.
- Codeblöcke ab 13 Zeilen können zwischen zwei Zeilen auf der nächsten Seite fortgesetzt werden. Kürzere Blöcke bleiben auf einer Seite, auf der sie Platz finden.
- Oben auf der Seite entfällt der Abstand über einer Überschrift, außer bei `#`.

## Wie stehen die Zeilen auf gleicher Höhe?

Textzeilen stehen auf gegenüberliegenden Seiten und auf Vorder- und Rückseite eines Blatts auf gleicher Höhe.

- Eine Rasterzeile entspricht dem Zeilenabstand des Textes. Überschriften, Text, Zitate und Listen stehen auf denselben Zeilen, gezählt vom oberen Rand der Seite.
- Eine Überschrift nimmt je nach Größe eine, zwei oder mehr ganze Zeilen ein.
- Der Raum um Überschriften, Zitate und Listen beträgt ganze Zeilen. Liegt eine Einstellung dazwischen, entfällt ein Rest bis zu vier Zehntel einer Zeile, ein größerer wird zu einer ganzen Zeile. Der Abstand zwischen Absätzen wird immer aufgerundet, außer bei 0.
- Abbildungen, Tabellen, Codeblöcke und Formeln haben eigene Höhen. Der Raum um sie wird größer oder kleiner, damit der folgende Text wieder auf einer Zeile steht.
- Der Zeilenabstand ist auf allen Seiten gleich.

Bildunterschriften und Quellen, der Inhalt von Tabellen und Codeblöcken sowie Fußnoten folgen diesem Raster nicht. Eine hohe Formel im Satz verschiebt die Zeilen danach bis zum Ende des Absatzes. Ruby in der ersten Zeile einer Seite rückt diesen Absatz leicht nach unten.

## Was passiert, wenn unten Platz bleibt?

Der Platz bleibt unten auf der Seite, bei Fußnoten über der Linie. Polytype verdeckt ihn nicht durch größere Abstände bei Überschriften oder Absätzen. Der Raum über Überschriften derselben Ebene ist deshalb immer gleich.

## Welche Einzüge und festen Größen gibt es?

- Beginnt oben auf einer Seite ein neuer Absatz, gilt der eingestellte Texteinzug. Absätze direkt nach einer Überschrift auf derselben Seite und Fortsetzungen von der Vorseite beginnen bündig.
- Absätze, die mit einem Zeichen wie ①②③ oder ・ beginnen, haben keinen Einzug. So stehen alle Punkte einer Liste an derselben Stelle, ob als Zeilen eines Absatzes oder als eigene Absätze. Bei Zahlen wie „1.“ oder „(1)“ gilt das nur, wenn ein Absatz mindestens zwei solche Zeilen hat.
- Der Abstand unter `##` und `###` richtet sich nach ihrer Schriftgröße, in ganzen Zeilen. Ab `####` gibt es keinen Abstand darunter.
- Tabellen und Codeblöcke sind 1 pt kleiner als der Text. Die Mindestgröße beträgt normalerweise 7 pt für Tabellen und 8 pt für Codeblöcke. Ist eine Tabelle zu breit, verteilt Polytype die Spaltenbreiten neu, bricht lange URLs in den Zellen um und verkleinert bei Bedarf die Schrift weiter.
- Bildunterschriften und Quellen haben 86 % der Schriftgröße und einen Zeilenabstand von 1,4 (mit Ruby 1,7). Mehrere Zeilen werden etwa gleich lang umbrochen. Formeln haben 110 %.
- Zitate sind auf beiden Seiten um 3 em eingerückt, Listen links um 2,5 em.
- `---` druckt eine kurze, zentrierte Linie als Zeichen für einen Einschnitt im Text: 13 mm lang und 0,25 pt stark, mit je einer Leerzeile darüber und darunter. Direkt vor einem neuen Kapitel (`#`) und am Ende des Manuskripts erscheint keine Linie.

## Wie werden Abbildungen und Quellen gesetzt?

- Abbildungen sind höchstens 120 mm breit und mindestens 20 mm niedriger als der Satzspiegel.
- Passt eine Abbildung nicht mehr auf die Seite und ist noch Platz für Text, versucht Polytype, die Abbildung um bis zu 10 % zu verkleinern. Reicht das nicht, zieht Polytype nach Möglichkeit den folgenden Text vor. Bleibt noch Platz, versucht Polytype, die Abbildung um bis zu 30 % zu verkleinern.
- Ein Absatz, der mit „Quelle:“, „Source:“ oder „出典：“ beginnt, wird als Bildquelle klein und zentriert gesetzt. Direkt nach einer Abbildung bleibt er auf derselben Seite. Nur diese drei Wörter wirken, und der Doppelpunkt ist nötig.

## Wie werden Fußnoten gesetzt?

- Fußnoten stehen unten auf der Seite mit ihrem Zeichen. Passt eine Fußnote nicht, wandert sie mit der Zeile, in der ihr Zeichen steht, auf die nächste Seite.
- Bliebe dabei eine Lücke von mehr als eineinhalb Zeilen, geben bis zu sechs Seiten davor je ein bis drei Zeilen weiter, oder eine Seite erhält eine Zeile mehr im unteren Rand, damit die Lücke kleiner wird. Polytype sucht zuerst einen Satz mit höchstens eineinhalb Zeilen Lücke, dann mit zweieinhalb, dann mit dreieinhalb.
- Nur eine Fußnote, für die das nicht reicht, wird geteilt. Der Rest steht unten auf der nächsten Seite und wird nicht noch einmal geteilt, außer er ist länger als eine Seite.
- Wandert eine große Abbildung auf die nächste Seite, kann die Lücke über den Fußnoten größer sein.
- Bei sehr langen Manuskripten ist die Zahl der Versuche begrenzt. Danach werden die übrigen Fußnoten ohne weitere Suche geteilt.
- Eine einzelne Fußnote, die sich nicht teilen lässt und nicht auf die Seite passt, wird verkleinert.
- Ändert sich durch eine verschobene Abbildung die Reihenfolge, werden die Fußnoten im Kapitel neu nummeriert.

## Wie werden Formeln gesetzt?

- Eine Formel, die breiter als die Zeile ist, wird verkleinert.
- Den Abstand um Formeln änderst du in den Einstellungen unter „Formeln“. Die Voreinstellung beträgt 10 pt. Oben auf der Seite erhält eine Formel denselben Abstand nach oben wie eine Zeile des Fließtexts.
- Formeln in `equation`, `align` oder `gather` erhalten am rechten Rand eine Nummer: (1), (2). Ohne Nummer schreibst du ein `*` dazu, zum Beispiel `align*`.

## Wie wird japanischer Text gesetzt?

- Zwischen aufeinanderfolgenden Klammern und Satzzeichen wird der Abstand verringert.
- Zwischen japanischen Zeichen und lateinischen Buchstaben oder Ziffern kommt etwas Abstand hinzu.
- Zeilen beginnen nicht mit Satzzeichen oder kleinen Kana. Eine letzte Zeile mit nur einem Zeichen wird möglichst vermieden.
- „――“ und „……“ werden am Zeilenende nicht getrennt.
- Reißt ein langes Wort oder eine URL große Lücken in eine Zeile, wird anders umbrochen, wenn es dadurch besser wird.
- In Manuskripten mit Ruby beträgt der Zeilenabstand mindestens das 1,55-Fache der Schriftgröße.
- Haben zwei bis vier Zeichen hintereinander je eigenes Ruby, werden sie zu einem Wort verbunden und die Lesung gleichmäßig darüber verteilt.

## Wie entsteht das Inhaltsverzeichnis?

- Eine Liste oder kurze Zeilen (bis 100 Zeichen) unter einer Überschrift namens „Inhalt“, „Inhaltsverzeichnis“, „Contents“, „Table of Contents“, „目次“ oder „もくじ“ gelten als Inhaltsverzeichnis. Zeilen, die einer Überschrift entsprechen, erhalten deren Seitenzahl. Alte Zahlen werden ersetzt.
- Auch eine Liste, die nur aus Links zu Überschriften im Manuskript besteht, gilt als Inhaltsverzeichnis.
- Mit „Inhalt“ unter „Bindung“ entsteht es aus den Überschriften mit `#` und `##`, aber nur, wenn das Manuskript keines hat.

## Was steht auf der Titelseite und in der Kopfzeile?

- `title` und `author` zwischen `---`-Zeilen am Anfang des Manuskripts gelten für die Titelseite. Sonst kommt der Titel aus dem ersten `#`, der Name aus dem ersten `######` danach. Ohne `#` gilt der Dateiname. Ein langer Titel wird auf eine Zeile verkleinert oder umbrochen, wenn er sonst zu klein würde.
- Bei beidseitigem Druck folgt auf die Titelseite eine leere Seite.
- Der Kapitelname in der Kopfzeile ist der Text der Überschrift mit `#`. Auf der ersten Seite eines Kapitels fehlt er. Ist er zu lang, endet er mit „…“.

## Was ändert das Kindle-Format?

- Das Kindle-Format setzt alle Ränder auf 6 mm, einseitig und ohne Lochmarken. Kopfzeile und Seitenzahl entfallen. Mit einem anderen Format kommen die vorherigen Einstellungen zurück.

## Wie wird das Manuskript gelesen?

- Zeilenumbrüche lassen sich auf zwei Arten lesen: Jede Zeile ist ein Absatz (Ulysses), oder Leerzeilen trennen Absätze (Markdown). Polytype entscheidet nach den Zeichen und den Leerzeilen. Passt es nicht, ändere beim Manuskript „Zeilenumbrüche“.
- Bei Ulysses entfallen Leerzeilen und breite Leerzeichen am Zeilenanfang, und Umbrüche im Absatz werden zu neuen Absätzen. Deine Datei bleibt unverändert.
- Trennen Leerzeilen die Absätze, werden die Zeilen innerhalb eines Absatzes verbunden. Zwischen japanischen oder chinesischen Zeichen entsteht kein Leerraum.
- Die Sprache legst du mit `lang: ja`, `lang: en` oder `lang: de` zwischen `---`-Zeilen am Anfang des Manuskripts fest. Fehlt die Angabe, verwendet Polytype Japanisch für Manuskripte mit Hiragana oder Katakana und die Sprache der Oberfläche für alle anderen.
- HTML-Kommentare `<!-- -->` entfallen im Druck. Im Ulysses-Modus entfallen auch `%%`-Kommentare, `++Text++` und `||Gelöschtes||`. Der Inhalt von `==Markiertes==` erscheint als normaler Text.
- Von HTML werden nur Zeilenumbrüche, Hoch- und Tiefstellung, Ruby und Abbildungen gelesen. Andere Tags erscheinen so, wie sie geschrieben sind.
- Ein fehlendes Bild wird durch eine Zeile mit seinem Pfad ersetzt. Bilder von anderen Websites werden nie geladen.

## Wie wird .ulss gelesen?

- Einstellungen, die Polytype nicht kennt, werden nicht angezeigt. Beim Export bleiben sie erhalten, nur deine Änderungen kommen hinzu.
- Einstellungen, für die es in .ulss keinen Platz gibt, stehen am Anfang der Datei als Kommentare, die mit `// @polytype-` beginnen. Es sind sechs: Papiername, Einheit, Lochmarken, Schriftstärke, lateinische Schrift und der Abstand um Formeln. Polytype stellt sie beim Öffnen wieder her.
