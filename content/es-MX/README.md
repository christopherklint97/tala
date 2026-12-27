# Mexican Spanish: the first 120 sentences

A speaking course for an adult who starts from zero and wants to talk with family in Mexico. There are 120 sentences to practise and 40 test sentences that are never practised.

**These sentences were drafted by a computer and checked against sources. No native speaker has approved them.** The checks show that people in Mexico say these words together. They don't show that a sentence fits the moment or has the right tone. If you are from Mexico and something sounds off, please open an issue. Your ear counts for more than our numbers.

| File                            | Holds                                                                                                                                        |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `course.json`                   | Name, topics, voices, the speech model and a link to an outside course                                                                       |
| `sentences.json`                | The course. The order of the list is the order of teaching. `forms` is there when the words depend on who speaks: the app shows all of them. |
| `tests.json`                    | 40 new combinations of taught words, for testing only                                                                                        |
| `stories.json`                  | Short stories in taught words, with the few new words explained                                                                              |
| `voices.json`                   | The two voices, and which sentences only one of them can say                                                                                 |
| `sounds.json`, `sounds/`        | The sound of every sentence and story, made by `../../scripts/make-sounds.py`                                                                |
| `speech-test.json`              | 20 sentences for the speech test page                                                                                                        |
| `../../evidence/es-MX.json`     | What was searched and found for each sentence, what was dropped and why                                                                      |
| `rules.json`                    | What the check script must know about this language                                                                                          |
| `../../scripts/check-course.ts` | Checks every course folder: `bun run check:content`                                                                                          |

Ids never change and are never used again for another sentence.

## The result

|               | Strong | Fair | Weak |
| ------------- | ------ | ---- | ---- |
| 120 sentences | 84     | 36   | 0    |
| 40 tests      | 18     | 22   | 0    |

## Do the same for another language

### 1. Build the path

1. Choose who the learner talks to and where. Here: family, at home, in Mexico.
2. Start with what a first talk needs: hello, how are you, thanks. Put rescue phrases early ("sorry?", "slower, please", "how do you say it?"), so the learner can stay in the talk.
3. Give each sentence exactly one new thing, and say which in `new`:
   - `word`: a new word
   - `form`: a new form of a known word, such as _tienes_ after _tengo_
   - `phrase`: a few words learned as one piece, such as _por favor_
   - `pattern`: known words used in a new way
4. Show a pattern alone first, then next to the ones it gets mixed up with. _Tengo mucho sueño_ comes before _Tengo mucha hambre_.
5. Bring every word back later, in any form. List those that don't come back in `rules.json`, with the reason.
6. Decide who is spoken to, and write it in `register`. Here it is _tú_ for family, _ustedes_ for any group, and _usted_ once, early, because a learner will meet older relatives. The notes say where _usted_ changes the sentence.
7. Write English that leads to that one sentence. Where other answers are just as good, list them in `accept`.

### 2. Find sources

Use speech first: film subtitles and transcribed interviews. Use the web only to compare. Every source must come from the country you teach. Respect robots.txt and terms, and don't get around blocks. Search the sources, but never copy a sentence from them. Short set phrases will turn up in them anyway.

For this course:

- **Films**: Spanish subtitles of 192 films made in Mexico, 1.4 million words, from [OpenSubtitles through OPUS](https://opus.nlpl.eu/datasets/OpenSubtitles). Films made together with another Spanish-speaking country, dubbed films and films with Spain-only forms were left out.
- **Interviews**: 108 conversations recorded in Mexico City from 1997 to 2007, 1.3 million words, from the [Corpus sociolingüístico de la Ciudad de México](https://lef.colmex.mx/investigaciones/corpus-sociolinguistico/) (El Colegio de México).
- **Web**: 29,003 pages from .mx addresses in [mC4](https://huggingface.co/datasets/allenai/c4), about 15 million words. Never used for a verdict.

`evidence/es-MX.json` also lists the sources that could not be reached.

### 3. Judge each sentence

Search for the whole sentence, for the sentence with one word swapped, and for its parts. Search for what else people might say, too. "Common" means at least 5 times in at least 3 different films or interviews.

- **Strong**: the whole sentence is common, or the same sentence with exactly one word swapped is. _Tengo sueño_ passes because _tengo_ + _hambre, sueño, sed, frío…_ is common.
- **Fair**: the whole sentence is rare or was not found, but every two neighbouring words are common together, or are common once a similar word is swapped in (_estoy, está, estamos…_ + _platicando_). A sentence in two parts is fair when each part passes.
- **Weak**: anything less. Rewrite it or drop it.

Then read a few of the places where it was found. A count can't tell you that _provecho_ in an interview means "benefit" and not "enjoy your meal".

### 4. Read it again as a strict editor

Read the whole list aloud and mark what sounds like a textbook or a translation. Check each mark against the sources. The marks and decisions are under `editorFlags`. One sentence changed: _Quiero un poquito más_ can sound blunt at somebody's table, so it became _¿Me das un poquito más?_

### 5. Run the check

`check-course.ts` looks for more than one new thing, words in tests that were never taught, words that don't come back, long sentences, forms from another country, missing accents and marks, and duplicates. It also fails when a sentence was changed after its evidence was collected.

## What this can't tell you

- Whether a sentence is warm, cold, funny or odd in a certain moment.
- How it should sound. The two voices are made by a computer. We checked that a speech model understands them, not that they sound like Mexico to somebody from there.
- Whether the notes on manners are right. They were written from general knowledge, and only the word choices were counted.
- How people speak outside Mexico City and outside films. About half of the films are from before 2000.

## Stories

`stories.json` holds 17 short stories, 193 lines in all, to read and hear at the same time. **They were drafted by a computer and checked against the same sources as the sentences. No native speaker has approved them.**

**How they were written.** Each story names the sentence it comes after. It uses only words taught up to there, five first names and at most three new words, which are translated. Each new word appears at least twice. Something small goes wrong or turns out differently at the end, so there is a reason to read on. A line is one or two short sentences that can be saved and practised alone. No line shows a test sentence. The one near match is _Estás en tu casa_, which sentence `s101` already teaches.

**How they were checked.** Every line was judged by the rule above.

|           | Strong | Fair | Weak |
| --------- | ------ | ---- | ---- |
| 193 lines | 23     | 170  | 0    |

Most lines are only fair because most have two parts, and the exact two parts are seldom found together. Weak lines were rewritten. The counts, and the choices between two ways to say something, are under `stories` in `evidence/es-MX.json`.

**What this can't tell you.** The check looks at one line at a time. It can't show that an answer fits the line before it, that a joke is funny in Mexico, or that people would talk this simply. The stories use very few words on purpose, so real family talk is faster and richer than this.

## Licence

Sentences, stories, tests, notes, evidence and sound files: [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The sources keep their own licences, and no text from them is included beyond the short phrases searched for.
