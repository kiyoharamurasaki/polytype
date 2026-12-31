# Muster zur Satzprüfung
###### Bearbeitet von Polytype
## Kapitel 1　Text und Absätze
Dieser Text dient dazu, den Satz in Polytype zu prüfen. Er zeigt, was Markdown ausdrücken kann. Wenn Sie einen Stil erstellt haben, sehen Sie sich zuerst dieses Muster an.[^1]
Dies ist der zweite Absatz. Ist seine erste Zeile eingezogen, wirkt die Einstellung für den Einzug. Der Absatz direkt nach einer Überschrift wird nicht eingezogen; vergleichen Sie ihn mit dem ersten.
Im Blocksatz werden deutsche Wörter getrennt. Lange Wörter wie Seitenrandeinstellungen, Fußnotentrennlinie und Schriftgrößenverhältnis zeigen, ob die Silbentrennung funktioniert und wie weit sich die Wortabstände dehnen.
Für einen Zeilenumbruch im Absatz setzen Sie zwei Leerzeichen ans Zeilenende.  
Diese Zeile gehört noch zum selben Absatz. Ein `\` am Zeilenende bewirkt dasselbe.\
Und auch diese Zeile gehört dazu.
### 1.1　Auszeichnungen im Text
**Fett** (`**fett**`) und __fett__ (`__fett__`), *Betonung* (`*Betonung*`) und _Betonung_ (`_Betonung_`), ***fette Betonung*** (`***fette Betonung***`).
~~Durchgestrichen~~ (`~~durchgestrichen~~`) behält den Text. Text in `||…||` entfällt: „Vor||entfällt||her“ wird als „Vorher“ gesetzt. ==Markiert== (`==markiert==`) und ::markiert:: (`::markiert::`) sind Hilfen im Editor von Ulysses. Sie werden nicht gedruckt und sehen hier wie normaler Text aus.
Tiefgestellt in H~2~O (`H~2~O`) und hochgestellt in X^2^ (`X^2^`). Kurzer Code wie `inline code` steht in einer dicktengleichen Schrift. Code mit einem Backtick steht zwischen doppelten: ``a `b` c``.
Emojis gehen mit Namen, :memo: und :bulb:, oder direkt 📝. Ein unbekannter Name wie :no_such_emoji: bleibt, wie er ist. Die Unterstriche in snake_case_name sind keine Betonung.
Mit `\` davor erscheint das Zeichen selbst: \*keine Betonung\*, \_auch das nicht\_. Das gilt auch am Zeilenanfang.
\# Diese Zeile ist keine Überschrift
1\. Diese Zeile ist keine nummerierte Liste
Kommentare aus Ulysses im Text ++dieser Teil wird nicht gedruckt++ verschwinden in der Vorschau und auf dem Papier.
%% Dieser Absatz ist ein Kommentar aus Ulysses. Er wird nicht gedruckt.
<!-- Diese Zeile ist ein HTML-Kommentar. Sie wird nicht gedruckt. -->
Ein Umbruch-Tag<br>beginnt die nächste Zeile desselben Absatzes. <b>Dieses Tag</b> wird so gedruckt, wie es dasteht.
### 1.2　Links
Ein Link wie [die Website von Polytype](https://polytype.ink) ist an Farbe und Unterstreichung zu erkennen. Dieser hat einen Hinweistext: [hier](https://polytype.ink "Die Startseite von Polytype").
Verweise halten lange Adressen aus dem Text heraus: [ein Verweis][polytype] oder [Polytype][]. Eine Adresse in spitzen Klammern <https://polytype.ink> und eine einfache, https://polytype.ink, werden beide zu Links, ebenso eine E-Mail-Adresse, <hello@example.com>. Soll eine Adresse kein Link werden, schreiben Sie sie als Code: `https://polytype.ink`.
#### Überschrift der vierten Ebene {#heading-4}
Die vierte Ebene ist fett und so groß wie der Text. `{#heading-4}` wird nicht gedruckt; es ist das Ziel für [einen Link auf diese Überschrift](#heading-4).
##### Überschrift der fünften Ebene
Auch die fünfte Ebene ist so groß wie der Text. Nur wenige Manuskripte gehen so tief, aber auch das soll geprüft werden.
###### Überschrift der sechsten Ebene
Auch die sechste Ebene wird im Text als Überschrift gesetzt. Mit Titelseite wird „Bearbeitet von Polytype“ direkt nach dem Titel zur Autorenzeile.
## Kapitel 2　Zitate und Listen
Ein Zitat hebt die Worte anderer vom eigenen Text ab. Aufeinanderfolgende Zitatzeilen bilden einen Block.
> Auf Papier zeigt sich, was der Bildschirm verborgen hat.
> Wie breit die Ränder sind, wie eng die Zeilen, wie schwer die Überschriften.
>> Ein Zitat im Zitat rückt noch eine Stufe ein.
> Darum nimmt man es am Ende in die Hand und prüft. **Fett** und `Code` gehen auch hier.
> – Aus den Notizen von Polytype (für dieses Muster geschrieben)
Der Absatz nach dem Zitat. Er wird eingezogen.
Eine Liste beginnt mit `-`, `*` oder `+`. Eingerückte Punkte werden verschachtelt.
- Ränder
  - Oben und unten
  - Innen und außen
    - Der innere Rand lässt Platz für Löcher und Ringe
* Text: Schrift, Größe, Zeilenabstand
+ Anmerkungen: Trennlinie und Schriftgröße
  Soll ein Punkt auf einer neuen Zeile weitergehen, rücken Sie diese Zeile ein.
Eine nummerierte Liste zählt ab der ersten Zahl. Nach der Zahl geht `.` oder `)`.
3) Das Manuskript einfügen
4) Den Stil anpassen
   1. Die Ränder festlegen
   2. Die Schriftgröße festlegen
5) Drucken, binden, lesen
Listen können Kästchen haben.
- [x] Ränder geprüft
- [X] Anmerkungen geprüft
- [ ] Beidseitig drucken und binden
In einer Definitionsliste beginnt die Zeile mit der Erklärung mit `: `.

Satzspiegel
: Der Teil der Seite, in dem der Text steht.
Innerer Rand
: Der Rand auf der Seite der Bindung. Bei beidseitigem Druck mit Bindung links: links auf ungeraden, rechts auf geraden Seiten.
## Kapitel 3　Tabellen
Tabellen haben keine senkrechten Linien, nur Linien oben, unten und unter dem Kopf. Ein Doppelpunkt in der Trennzeile richtet die Spalte links, mittig oder rechts aus.
| Einstellung | Wert | Einheit | Bedeutung |
| :--- | :---: | ---: | --- |
| Textgröße | 10,5 | pt | Größe der Buchstaben |
| Zeilenabstand | 175 | % | Abstand der Zeilen im Verhältnis zur Größe |
| Innerer Rand | 37 | mm | Mit Platz für Löcher und Ringe |
| Äußerer Rand | 26 | mm | Die offene Seite |
| Größe der Anmerkungen | 8 | pt | **Fett**, `Code` und [Links](https://polytype.ink) gehen auch hier |
| Senkrechter Strich | `a \| b` | – | In einer Zelle steht ein Backslash davor |
Der Absatz nach der Tabelle. Eine lange Tabelle läuft auf der nächsten Seite weiter, dort steht der Kopf noch einmal.
## Kapitel 4　Code
Codeblöcke behalten ihre Zeilenumbrüche und stehen in einer dicktengleichen Schrift. Der Name der Sprache ändert nichts am Aussehen.
```css
paragraph {
	first-line-indent:	1em
}
```
Statt Backticks gehen auch drei Tilden.
~~~
heading-1 {
	font-size:	20pt
}
~~~
Auch vier Leerzeichen am Zeilenanfang nach einer Leerzeile ergeben einen Codeblock.

    page-inset-inner:	37mm
    page-inset-outer:	26mm

Der Absatz nach dem Code.
## Kapitel 5　Formeln
Der Exponent in 100^2^ steht rechts oben an der Zahl. Eine Lesung kann über einem Wort stehen: <ruby>星座<rt>seiza</rt></ruby>.
Formeln im Text stehen in der Zeile. Der Zeilenabstand etwa ist die Schriftgröße $s$ mal dem Faktor $r$, also $s \times r$; bei 10,5 pt und 175 % sind das $10{,}5 \times 1{,}75 \approx 18{,}4$ pt.
Abgesetzte Formeln stehen mittig auf einer eigenen Zeile.
$$ n = \left\lfloor \frac{W - (m_{\mathrm{in}} + m_{\mathrm{out}})}{s} \right\rfloor $$
Auch mehrzeilige Formeln gehen.
$$
\begin{aligned}
L &= \sum_{k=1}^{N} h_k + (N-1)\,g \\
  &\le H - (m_{\mathrm{top}} + m_{\mathrm{bottom}})
\end{aligned}
$$
Der Absatz nach der Formel. Er wird eingezogen. Ein Betrag wie \$100 bleibt normaler Text, wenn vor dem Zeichen ein `\` steht.
\(s \times r\) funktioniert auch im Text oder auf einer eigenen Zeile.
\[s \times r \approx 18{,}4\]
## Kapitel 6　Abbildungen und Anmerkungen
Eine Abbildung steht im Textfluss, ihr Titel als Bildunterschrift darunter.
![Abbildung 1　Satzspiegel und Ränder (Musterabbildung)](sample:figure-1 "Satzspiegel und Ränder")
Der Absatz nach der Abbildung. Eine Abbildung wird nie geteilt; passt sie nicht, rückt sie auf die nächste Seite. Die Ziffern der Anmerkungen stehen klein im Text, die Anmerkungen am Fuß derselben Seite.[^2]
Eine Linie wie `---` markiert einen Szenenwechsel. `***`, `___` und `- - -` bewirken dasselbe. Eine kurze Linie steht in der Mitte, mit je einer freien Zeile darüber und darunter.
---
Der letzte Absatz. Wenn Ihnen etwas aufgefallen ist, ändern Sie den Stil und öffnen Sie dieses Muster noch einmal.

[polytype]: https://polytype.ink "Polytype"
[^1]: Dies ist eine Anmerkung. Prüfen Sie die Schriftgröße und die Trennlinie darüber.
[^2]: Die Anmerkung steht am Fuß der Seite, auf der sie genannt wird. *Betonung* und `Code` gehen auch hier.

    Dies ist der zweite Absatz derselben Anmerkung.
