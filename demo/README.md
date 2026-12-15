# The demo: from a blank page to a DST topic page

The magic trick: build the page in plain Quarto, watch the components
work, then change **one line** and the page turns into a stat.gl page, and
one more line turns it into a DST page.

Each stage file is the *finished* state of that step. Type along live, and
if something goes wrong, jump with `stage.sh`.

## Setup (once, before the talk)

```bash
demo/stage.sh 1                     # makes ~/dst-talk-demo and renders
cd ~/dst-talk-demo && quarto preview
```

Leave `quarto preview` running in its own terminal. It re-renders whatever
file you save, so after `stage.sh N` (or your own typing) the browser
updates. Use the terminal, not the editor's Preview button: Positron and
VS Code start it with `--no-watch-inputs` on one file, and then a change
to `index.qmd` while you look at a news post (or the other way round)
never shows. Set `DEMO_WORK=/some/folder` to use another folder.

No network on stage? Open the page with `?offline` at the end of the URL.
The numbers then come from the recorded answers in the extension
(`assets/offline.json`). The page looks the same; the browser console says
`OFFLINE` for each request. Without `?offline` the fallback kicks in by
itself when the API can't be reached.

## The stages

| Stage | File | What you type |
|---|---|---|
| 1 | `01-blank.qmd` | Nothing: a title. Plain Quarto. |
| 2 | `02-extension.qmd` | `quarto add emilmalta/dst-talk-quarto`; open `_extensions/`. Page unchanged. |
| 3 | `03-keyboxes.qmd` | `{{< keybox FOLK1AM >}}`: a live number. Then the 100+ box with `aggregate="sum"`. |
| 4 | `04-figurebox.qmd` | `::: figurebox`, a `###` heading, a sentence, `{{< dstchart FOLK1AM >}}`. |
| 5 | `05-graphs.qmd` | Three more boxes: `BEFOLK2` (since 1901), age (`tid=(1) type=column`), kommuner (`type=map`). |
| 6 | `06-news.qmd` | Three posts in `news/`, each a few lines with a live keybox or chart; a `listing:` of `news` and `::: {#nyheder}`. |
| 7a | (stage 6) | **The trick:** `format: statgl-html` in the page. |
| 7b | (stage 6) | **Again:** `format: dst-html`. |

```bash
demo/stage.sh 7a     # any of 1 2 3 4 5 6 7a 7b
```

Stages 6 → 7a → 7b differ by one line:

![Stage 6, plain html](../docs/img/demo-06-plain-html.png)
![Stage 7a, statgl-html](../docs/img/demo-07a-statgl.png)
![Stage 7b, dst-html](../docs/img/demo-07b-dst.png)

### Gotchas while typing

- Leave a blank line between text and a shortcode. (The extension copes
  without one, but the markdown reads better.)
- Without `tid=(1)`, the age and kommune charts get both a varying age
  (or area) and a varying time, and draw one line per age.
- The `listing:` needs a website project: `project: type: website` in
  `_quarto.yml`. `project/_quarto.yml` has it from stage 1.
- The format is in the page, so only the topic page flips. To flip the
  posts too, put `format:` in `_quarto.yml` instead and take it out of the
  page; a format in the page wins.
- With `lang: da`, keep `date-format: "D.M.YYYY"`. Danish long dates
  ("10. december") start like a numbered list and break the listing.
- No spaces in file names: `news/ urban.qmd` becomes `news/%20urban.html`.

## What's what

- **Components** (`_extensions/topicpage`): the shortcodes, the JS that
  calls the API and draws, and a neutral stylesheet. They work in any
  format, which is why stages 3–6 already show real numbers and charts.
- **Skins** (`_extensions/statgl`, `_extensions/dst`): a theme, the
  figure box frame and footer, and the chart colours. Nothing else.
- `project/_quarto.yml`: the demo's project file (website, title, navbar,
  the demo banner, Danish). `project/news/`: the three news posts.

## Talking points

- **Stage 3:** the number isn't in the file. The browser asks
  api.statbank.dk when the page opens. Open the console: `LIVE ...`.
- **Stage 4:** the figure box is plain markdown, a heading and a
  paragraph. A translation tool sees ordinary text.
- **Stage 5:** the map is the same shortcode with `type=map`. Every
  variable you leave out is summed (the whole country, both sexes).
- **Stage 6:** a news post is just a qmd. Its numbers aren't typed in;
  they come from the API like the topic page's.
- **Stage 7:** the content didn't change. The format is the only
  difference, so one team can maintain the look for every page.

## Before the talk

- `stage.sh 2` runs the real `quarto add emilmalta/dst-talk-quarto`. On a
  shaky network, run it once beforehand, or use `DEMO_LOCAL=1 stage.sh 2`
  to copy the extensions from this checkout instead.
- Re-record the offline answers the day before, so they match today's
  numbers: `python3 tools/record_offline.py`.
