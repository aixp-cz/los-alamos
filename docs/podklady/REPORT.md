# Report: Los Alamos – minišachy s viditelným myšlením

## Co jsem si vybral a proč

Po několika odmítnutých tématech jsem se držel signálu: forma musí být něco hratelného, ne „přečtu / nasimuluju / napíšu report". Vybral jsem **Los Alamos chess** – historickou variantu šachů na desce 6×6, kterou v roce 1956 hrál počítač MANIAC I. Malá deska znamená, že engine zvládne slušnou hloubku přímo v prohlížeči, takže uvažování je vidět okamžitě.

## Co vzniklo

Samostatná hratelná aplikace v `los-alamos/`:

- `index.html` – hratelné v prohlížeči, hrajete bílými proti počítači.
- `rules.js` – pravidla Los Alamos: 6×6, bez střelců, pěšci jen o jedno pole, žádná rošáda ani en passant, proměna v dámu / věž / koně.
- `engine.js` – negamax s alfa-beta, quiescence, iterativní prohlubování, materiál + piece-square hodnocení.
- `ui.js` – ovládání desky a panel „Myšlení enginu".
- `tests/perft.js` – perft testy a 200 náhodných partií.
- `tests/reference.py` – nezávislá kontrolní implementace pravidel (napsal ji subagent).

## Síla a vizualizace myšlení

Čtyři úrovně: Učeň (hloubka 2, záměrný šum a 25 % chyb), Klubový hráč (4), Mistr (6 / 800 ms), MANIAC (2000 ms). Po každém tahu enginu panel ukáže:

- souhrn (hloubka, počet prohledaných pozic, čas, zvolený tah, hodnocení),
- tabulku po hloubkách (pozice, kolik větví alfa-beta odřízla, nejlepší tah, hodnocení),
- sparkline vývoje nejlepšího hodnocení s hloubkou,
- sloupce hodnocení pro kořenové tahy (od nejlepšího po nejhorší; „≤" značí tah, který prořezání jen ohraničilo),
- šipky hlavní varianty přímo na desce (první tři půltahy).

## Co nefungovalo / limity

- Hodnocení je jednoduché (materiál + pozice), takže v klidných pozicích engine často vybírá neutrální tah pěšcem – silnější hodnocení by chtělo mobilitu a strukturu pěšců.
- Tříkrát zopakovaná pozice se netrestá (chybí detekce remízy trojím opakováním); řeší se jen 50 tahů a nedostatek materiálu.
- Dialog proměny a tlačítko Zpět nejsou živě otestované (chybí sehrání pozice s pěšcem na předposlední řadě).
- Vše je bez ukládání partie – zavřením prohlížeče hra zmizí.

## Ověření

- Perft 1–4 z výchozí pozice: 10 / 100 / 1212 / 14332 – shodné v obou nezávislých implementacích.
- 200 náhodných partií bez nelegálního tahu, všechny skončily.
- Engine proti sobě: Mistr porazil Klubového hráče matem.

## Co bych dělal v další hodině

Ladil bych hodnocení pozice (mobilita, bezpečnost krále), přidal book koncovek a detekci trojího opakování, otestoval proměnu a undo a doplnil režim „engine proti enginu" s grafem, jak síla soupeřů ovlivňuje výsledek.
