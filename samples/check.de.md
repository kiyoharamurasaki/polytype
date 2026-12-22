# Satz-Prüfmuster
###### Herausgegeben von Polytype
## Kapitel 1　Text und Absätze
Dieser Text wurde geschrieben, um den Satz in Polytype zu prüfen. Er zeigt, was Markdown ausdrücken kann. Wenn Sie einen Stil angelegt haben, sehen Sie sich zuerst dieses Muster an.[^1]
Dies ist der zweite Absatz. Ist seine erste Zeile eingezogen, wirkt die Einzugseinstellung. Der Absatz direkt nach einer Überschrift wird nicht eingezogen; vergleichen Sie ihn mit dem ersten.
Im Blocksatz trennt das Deutsche lange Wörter. Polytype prüft Ränder, Zeilenabstand und Fußnoten, bevor etwas zum Drucker geht; achten Sie darauf, wie sich die Wortabstände in einer langen Zeile dehnen.
### 1.1　Auszeichnungen im Text
**Fett** und *Betonung*, ~~Durchgestrichen~~, H~2~O und X^2^, `inline code`, [ein Link](https://polytype.ink) stehen in einer Zeile.
Text in `||…||` entfällt im Druck. „Vorher||entfällt||nachher“ wird als „Vorhernachher“ gesetzt.
## Kapitel 2　Zitate und Listen
Ein Zitat setzt fremde Worte vom eigenen Text ab. Aufeinanderfolgende Zitatzeilen werden als ein Block gesetzt.
> Gedruckt zeigen sich Eigenheiten, die der Bildschirm verbarg.
> Wie breit die Ränder sind, wie eng die Zeilen, wie schwer die Überschriften.
> Darum prüft man am Ende mit den Händen.
Der Absatz nach dem Zitat. Er wird eingezogen.
Eine Aufzählung sieht so aus. Ein eingerückter Punkt wird verschachtelt.
- Ränder
  - Oben und unten
  - Bund- und Außensteg
- Grundtext: Schrift, Größe, Zeilenabstand
- Fußnoten: Linie und Schriftgröße
Eine nummerierte Liste zählt ab der Zahl, mit der sie beginnt.
3. Manuskript einfließen lassen
4. Stil anpassen
5. Drucken, binden, lesen

Satzspiegel
: Der Teil der Seite, auf dem der Text steht.
Bundsteg
: Der Rand auf der Bindeseite. Bei links gebundenem, beidseitigem Druck links auf ungeraden und rechts auf geraden Seiten.
## Kapitel 3　Tabellen
Tabellen haben keine senkrechten Linien, nur Linien oben, unten und unter dem Kopf. Ein Doppelpunkt in der Trennzeile richtet jede Spalte links, mittig oder rechts aus.
| Einstellung | Wert | Einheit |
| :--- | :---: | ---: |
| Papier | A4 | – |
| Schriftgröße | 10.5 | pt |
| Zeilenabstand | 175 | % |
| Bundsteg | 37 | mm |
Der Absatz nach der Tabelle. Eine lange Tabelle läuft auf die nächste Seite weiter, und die Kopfzeile wird dort wiederholt.
## Kapitel 4　Code
Codeblöcke werden in einer dicktengleichen Schrift gesetzt. [Polytype](https://polytype.ink) und `inline code` erhalten die Farbe, die Sie im Stil wählen.
```css
paragraph {
  first-line-indent: 1em
}
```
Der Absatz nach dem Code. Die Fußnotenziffer steht klein im Text.[^2]
## Kapitel 5　Formeln
Formeln im Text stehen in der Zeile. Der Zeilenabstand etwa ist die Schriftgröße $s$ mal dem Faktor $r$, also $s \times r$; bei 10,5 pt und 175 % ergibt das 10,5 × 1,75 ≈ 18,4 pt.
Abgesetzte Formeln stehen zentriert in einer eigenen Zeile.
$$ n = \left\lfloor \frac{W - (m_{\mathrm{in}} + m_{\mathrm{out}})}{s} \right\rfloor $$
Der Absatz nach der Formel. Er wird eingezogen. Ein Betrag wie \$100 bleibt normaler Text, wenn vor dem Zeichen ein `\` steht.
## Kapitel 6　Abbildungen und Fußnoten
Eine Abbildung steht im Textfluss, darunter ihre Legende.
![Abbildung 1　Satzspiegel und Ränder (Musterabbildung)](sample:figure-1 "Satzspiegel und Ränder")
Der Absatz nach der Abbildung. Eine Abbildung wird nie geteilt; passt sie nicht, rückt sie auf die nächste Seite.
---
Der letzte Absatz. Wenn Ihnen unterwegs etwas aufgefallen ist, ändern Sie den Stil und lassen Sie dieses Muster erneut einfließen.

[^1]: Dies ist eine Fußnote. Prüfen Sie ihre Größe und die Linie darüber.
[^2]: Die Fußnote steht am Fuß der Seite mit dem Verweis.
