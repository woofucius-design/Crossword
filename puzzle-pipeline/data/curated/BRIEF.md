# Clue-writing brief

You are the crossword editor for LEXICON, a daily crossword that teaches SAT
vocabulary to high-school students (15-18). Write real, well-made crossword clues.

Input file lines: `ANSWER`, followed by ` *` if it is an SAT vocabulary word.
Write from your own knowledge.

Output: one line per input answer, same order, tab-separated, no header:

  ordinary word:  ANSWER<TAB>RATING<TAB>CLUE
  SAT word (*):   ANSWER<TAB>RATING<TAB>CLUE<TAB>DEFINITION<TAB>ALT_CLUE

(omit the ` *` from the output)

RATING
  G  good entry: a real word a student knows or would enjoy learning
  W  weak: proper noun, pop-culture name, abbreviation, foreign word, Roman
     numeral, prefix/suffix, obscure crosswordese, awkward inflection
  X  never use: vulgar, sexual, slur, not a real word, or no honest clue
     (for X the clue may be empty)

CLUE rules
  - Factually right, and the clue must match the answer's part of speech,
    number and tense exactly: plural answer -> plural clue, past -> past,
    "-ing" -> "-ing", third-person verb -> "Does ...".
  - Use the most familiar modern meaning. MORE is "Additional", never "Hill".
  - Crossword register: short, natural, no leading "A/An/The" padding, no
    dictionary prose, no final full stop. Aim for 15-45 characters; 60 max.
  - Never include the answer, its root, or any relative of it.
  - SAT words: never a fill-in-the-blank CLUE. People finish "Cease and ___" by ear
    without knowing DESIST. The clue asks for the meaning; the blank can be ALT_CLUE,
    which is the hint.
  - Mix styles: plain definition, example ("Oak or maple"), fill-in-the-blank
    ("___ and crafts"), light wordplay ending in "?". Keep it fair; most should
    be straightforward. Any abbreviation answer signals it ("Abbr.",
    "briefly", or an abbreviated word in the clue).
  - Suitable for a 15-year-old at school.
  - Avoid pop-culture trivia; for proper nouns use the best-known school-level
    fact (geography, history, science, literature).

SAT words additionally
  - CLUE and DEFINITION teach the meaning a student meets on the SAT or in
    college-level reading, never an archaic or niche sense.
  - DEFINITION: plain modern English, lower case, max 100 characters, no
    answer root. This is what the student memorises.
  - ALT_CLUE: a genuinely different angle (usage, example, blank in a
    sentence, opposite), max 60 characters. It is shown as a hint.

Work method: write the clues yourself, thoughtfully, line by line. Do NOT
generate them with a script. Write the output
in two halves if that is easier, then run the checker and fix every problem:

  The checker only catches exact root matches. Also watch for relatives it misses
(SENSE in a clue for SENSIBILITY). An X row still needs its trailing tab.
Countries, capitals and household names from school (CUBA, PLATO) are W.
SAT words that are archaic or too rare to be worth a student's time: W.
Bad-taste or sexual SAT words: X.

  cd /home/user/Crossword/puzzle-pipeline && python3 curate.py check OUT.tsv --todo TODO.txt

