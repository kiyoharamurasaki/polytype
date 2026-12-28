// 見本用。文はここ、言語は ?lang=en、明るい表示は ?theme=light でも開ける
import { playSetting } from "../../../src/welcome-setting.js";
import { mountHeaderPreferences } from "../../../src/header-preferences.js";
const words = {
  ja: {
    lead: "書いた文章を|本のように組んで|紙に刷る、|無料のツールです。\nブラウザで|開くだけで|使えます。",
    drop: ".md か .ulss をここにドロップ", chooseFile: "ファイルを選ぶ", paste: "貼り付け",
    try: "原稿がなければ『Plurality』で試す",
    what: "Markdown（.md）の原稿をレイアウトして、印刷や PDF にできます。Ulysses のスタイル（.ulss）を、刷り上がりを見ながら編集することもできます。",
    why: "十年ほど Ulysses で書いてきて、その Ulysses が好きだから作りました。",
    howTitle: "使い方",
    how1: "原稿かスタイルを入れる。", how2: "テンプレートを選ぶ。", how3: "余白や文字を整えて、刷る。",
    freeTitle: "無料です",
    free: "登録もいりません。原稿・画像・設定は、このブラウザの中だけで扱います。サーバーには送りません。",
    privacy: "原稿・画像・設定はサーバーに送りません", repo: "ソースを見る（GitHub）", about: "Polytype について・謝辞",
    md: "# 玉山からの眺め\n\n> 婆娑之洋、美麗之島、\n> 公民之國、在花之中[^63]。",
  },
  en: {
    lead: "A free tool that lays out your writing like a book, ready to print. It runs in your browser.",
    drop: "Drop a .md or .ulss file here", chooseFile: "Choose a file", paste: "Paste",
    try: "No manuscript? Try Plurality",
    what: "Lay out Markdown (.md) for print or PDF, or edit Ulysses styles (.ulss) with a live preview of the printed page.",
    why: "I made Polytype because I love Ulysses, where I’ve been writing for about ten years.",
    howTitle: "How to use it",
    how1: "Open a manuscript or a style.", how2: "Choose a template.", how3: "Adjust the margins and type, then print.",
    freeTitle: "It’s free",
    free: "No account needed. Your manuscript, images and settings stay in this browser. They are never sent to a server.",
    privacy: "Your manuscript, images and settings are never sent to a server", repo: "View source on GitHub", about: "About Polytype",
    md: "# A View From Yushan\n\n> Swirling ocean, beautiful islands;\n> A transcultural republic of citizens.[^TROC]",
  },
  de: {
    lead: "Ein kostenloses Werkzeug, das deine Texte wie ein Buch setzt und druckfertig macht. Es läuft im Browser.",
    drop: ".md- oder .ulss-Datei hier ablegen", chooseFile: "Datei wählen", paste: "Einfügen",
    try: "Kein Manuskript? Probier es mit Plurality",
    what: "Du kannst Markdown (.md) für Druck und PDF gestalten oder Ulysses-Stile (.ulss) mit einer Druckvorschau bearbeiten.",
    why: "Seit rund zehn Jahren schreibe ich in Ulysses. Ich mag Ulysses, deshalb habe ich Polytype entwickelt.",
    howTitle: "So geht’s",
    how1: "Manuskript oder Stil öffnen.", how2: "Vorlage wählen.", how3: "Ränder und Schrift anpassen und drucken.",
    freeTitle: "Kostenlos",
    free: "Du brauchst kein Konto. Manuskript, Bilder und Einstellungen bleiben in diesem Browser. Sie werden nie an einen Server gesendet.",
    privacy: "Manuskript, Bilder und Einstellungen werden nie an einen Server gesendet", repo: "Quellcode auf GitHub ansehen", about: "Über Polytype",
    md: "# Ausblick vom Yu Shan\n\n> \"Wirbelnder Ozean, wunderschöne Inseln;\n> eine transkulturelle Republik von Bürger:innen.[^TROC]\"",
  },
};
const query = new URLSearchParams(location.search);
let language = words[query.get("lang")] ? query.get("lang") : "ja";
let theme = query.get("theme") === "light" ? "light" : "dark";
const update = mountHeaderPreferences(document.getElementById("header-preferences"), {
  changeTheme() { theme = theme === "dark" ? "light" : "dark"; show(); },
  changeLanguage(chosen) { language = chosen; show(); play(); },
});
function show() {
  document.documentElement.lang = language;
  document.documentElement.dataset.theme = theme;
  update(language, theme);
  for (const el of document.querySelectorAll("[data-t]")) el.textContent = words[language][el.dataset.t];
  document.querySelector(".welcome-lead").replaceChildren(...words[language].lead.split("\n").map(line => {
    const row = document.createElement("span");
    const parts = line.split("|");
    row.append(...(parts.length === 1 ? parts : parts.map(part => { const s = document.createElement("span"); s.textContent = part; return s; })));
    return row;
  }));
  document.querySelector(".welcome-paper").src = "../../../src/images/page-" + language + ".png";
  const md = document.getElementById("md");
  md.replaceChildren(...words[language].md.split(/(^[#>]|\[\^\w+\])/m).map(part => {
    if (!/^([#>]|\[\^\w+\])$/.test(part)) return part;
    const mark = document.createElement("i"); mark.textContent = part; return mark;
  }));
}
const play = () => playSetting(document.querySelector(".welcome-picture"), language);
show();
play();
document.querySelector(".mock-again").addEventListener("click", play);
