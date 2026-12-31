# Satzregeln

Alles, was Polytype von selbst tut, bei jedem Manuskript gleich. Wo es eine Einstellung gibt, ist sie genannt. Der Rest lässt sich noch nicht ändern.

## Wo wird die Seite umbrochen?

- Eine Überschrift mit `#` beginnt eine neue Seite. Die Fußnoten zählen dort wieder ab 1.
- Überschriften am Seitenende wandern möglichst gemeinsam mit dem folgenden Absatz auf die nächste Seite.
- Läuft ein Absatz über die Seite, wird er so geteilt, dass keine einzelne Zeile auf der nächsten Seite steht. Im Japanischen darf eine Zeile stehen bleiben, wenn sie länger als ein Drittel der Satzbreite ist. Auch wenn sonst eine große Lücke entstünde, kann eine kurze Zeile bleiben.
- Würden nur die letzten Zeilen eines Kapitels überlaufen, wird der Zeilenabstand der Seite um bis zu 4 % verringert. Dieselben 4 % können eine Überschrift und den Anfang ihres Absatzes zusammenhalten.
- Tabellen werden zwischen Zeilen, Listen zwischen Punkten geteilt. Eine fortgesetzte Tabelle wiederholt ihre Kopfzeile.
- Codeblöcke ab 13 Zeilen können zwischen zwei Zeilen auf der nächsten Seite fortgesetzt werden. Kürzere Blöcke bleiben auf einer Seite, auf der sie Platz finden.
- Oben auf der Seite entfällt der Abstand über einer Überschrift, außer bei `#`.

## Was passiert, wenn unten Platz bleibt?

Fehlt am Seitenende eine Zeile oder mehr, wird in dieser Reihenfolge Raum verteilt. Auf Seiten mit Fußnoten gilt das auch für weniger als eine Zeile, damit der Abstand über der Linie der Einstellung nahekommt. Die letzte Seite eines Kapitels bleibt, wie sie ist.

1. Zeilenabstand, bis zu 8 %.
2. Vor Überschriften und um Abbildungen, Tabellen, Zitate und Listen, jeweils bis zu einer Dreiviertelzeile.
3. Um Abbildungen, Tabellen, Zitate und Listen, bis zu einer weiteren Zeile.
4. Zwischen Listenpunkten, bis zu einer halben Zeile.
5. Bleibt noch Platz, etwas mehr Zeilenabstand, insgesamt bis zu 12 %.

Direkt nach einer Überschrift und zwischen Absätzen kommt kein Raum hinzu.

## Welche Einzüge und festen Größen gibt es?

- Beginnt oben auf einer Seite ein neuer Absatz, gilt der eingestellte Texteinzug. Absätze direkt nach einer Überschrift auf derselben Seite und Fortsetzungen von der Vorseite beginnen bündig.
- Absätze, in denen jede Zeile mit einem Zeichen wie ①②③ oder ・ beginnt, haben ebenfalls keinen Einzug. So beginnen alle Zeilen an derselben Stelle.
- Der Abstand unter `##` und `###` entspricht ihrer Schriftgröße. Ab `####` gibt es keinen Abstand darunter.
- Tabellen und Codeblöcke sind 1 pt kleiner als der Text. Die Mindestgröße beträgt normalerweise 7 pt für Tabellen und 8 pt für Codeblöcke. Ist eine Tabelle zu breit, verteilt Polytype die Spaltenbreiten neu, bricht lange URLs in den Zellen um und verkleinert bei Bedarf die Schrift weiter.
- Bildunterschriften und Quellen haben 86 % der Schriftgröße, Formeln 110 %.
- Zitate sind auf beiden Seiten um 3 em eingerückt, Listen links um 2,5 em.
- `---` druckt keine Linie, sondern lässt eine Zeile frei.

## Wie werden Abbildungen und Quellen gesetzt?

- Abbildungen sind höchstens 120 mm breit.
- Passt eine Abbildung nicht mehr auf die Seite und ist noch Platz für Text, versucht Polytype, die Abbildung um bis zu 10 % zu verkleinern. Reicht das nicht, zieht Polytype nach Möglichkeit den folgenden Text vor. Bleibt noch Platz, versucht Polytype, die Abbildung um bis zu 30 % zu verkleinern.
- Ein Absatz, der mit „Quelle:“, „Source:“ oder „出典：“ beginnt, wird als Bildquelle klein und zentriert gesetzt. Direkt nach einer Abbildung bleibt er auf derselben Seite. Nur diese drei Wörter wirken, und der Doppelpunkt ist nötig.

## Wie werden Fußnoten gesetzt?

- Fußnoten stehen unten auf der Seite mit ihrem Zeichen. Passt eine Fußnote nicht, wandert sie mit der Zeile, in der ihr Zeichen steht, auf die nächste Seite.
- Bliebe dabei eine große Lücke, geben bis zu sechs Seiten davor je ein bis drei Zeilen weiter, oder ihre Zeilen rücken um bis zu 4 % zusammen, damit die Fußnote auf einer Seite bleibt.
- Nur wenn das alles nicht reicht, läuft sie unten auf der nächsten Seite weiter.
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

## Wie entsteht das Inhaltsverzeichnis?

- Eine Liste oder kurze Zeilen unter einer Überschrift namens „Inhalt“, „Inhaltsverzeichnis“, „Contents“, „Table of Contents“, „目次“ oder „もくじ“ gelten als Inhaltsverzeichnis. Zeilen, die einer Überschrift entsprechen, erhalten deren Seitenzahl. Alte Zahlen werden ersetzt.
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
