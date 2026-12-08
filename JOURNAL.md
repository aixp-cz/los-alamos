# Deník experimentu

## 08. 12. 2026 – zahájení

- Téma schváleno: hratelné minišachy (Los Alamos chess, 6×6) s enginem, volitelnou silou a vizualizací uvažování.
- Proč: uživatel chtěl hratelnou věc, ne report; malá deska umožňuje okamžitý minimax v prohlížeči.
- Pravidla: 6×6 deska, bez střelců, bez rošády, bez en passant, pěšci jen o jedno pole, proměna v dámu.
- Plán: rules.js (pohyby, perft), engine.js (alfa-beta, quiescence, ID), ui.js (deska + vizualizace), testy perft + nezávislá implementace pro křížovou kontrolu.
- Ověření: perft na výchozí pozici × dvě nezávislé implementace; náhodné partie do konce; ruční kontrola známých pozic.

### Průběh

- Pravidla ověřena na Wikipedii: proměna je povolena v dámu, věž i koně (střelce ve hře nejsou); králové stojí proti sobě na d-file (d1/d6).
- Subagent dostal za úkol napsat nezávislou implementaci pravidel v Pythonu (tests/reference.py) bez znalosti mého kódu. Výsledek: perft 1–4 = 10 / 100 / 1212 / 14332.
- Moje JS implementace dala stejná čísla – dvě nezávisle napsané implementace se shodují, pravidla tedy sedí.
- 200 náhodných partií: žádný nelegální tah, žádná partie neskončila viset, všechny skončily mat / pat / 50 tahů / nedostatek materiálu.
- Engine: negamax + alfa-beta, quiescence, iterativní prohlubování, materiál + piece-square tabulky. Úrovně síly: Učeň (hloubka 2 + šum a 25 % chyb), Klubový hráč (4), Mistr (6 / 800 ms), MANIAC (2000 ms).
- Sebetest enginu proti sobě: Mistr porazil Klubového hráče 1–0 matem, se stejným hráčem remíza.
- UI otestováno živě v prohlížeči: výběr pěšce jezdce ukázal legální cíle, po tahu engine odpověděl a panel ukázal hloubky, pozice, kořenové tahy a šipky hlavní varianty.
- Co zůstalo neotestované: dialog proměny (potřeboval by sehrát pozici s pěšcem na předposlední řadě) a undo tlačítko – logika je jednoduchá, ale živý test chybí.
