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

Leave `quarto preview` running in its own terminal. It re-renders when
`index.qmd` changes, so after `stage.sh N` (or your own typing) the browser
updates. Set `DEMO_WORK=/some/folder` to use another folder.

No network on stage? Open the page with `?offline` at the end of the URL.
The numbers then come from the recorded answers in the extension
(`assets/offline.json`). The page looks the same; the browser console says
`OFFLINE` for each request. Without `?offline` the fallback kicks in by
itself when the API can't be reached.

## The stages

| Stage | File | What you show | Format |
|---|---|---|---|
| 1 | `01-blank.qmd` | A title and a paragraph. Plain Quarto. | `html` |
| 2 | `02-extension.qmd` | `quarto add emilmalta/dst-talk-quarto`; open `_extensions/`. Page unchanged. | `html` |
| 3 | `03-keyboxes.qmd` | `{{< keybox FOLK1AM OMRÅDE=000 >}}`: a live number. Then the 100+ box with `aggregate=sum`. | `html` |
| 4 | `04-figurebox.qmd` | `::: figurebox` with a `###` heading, a paragraph and `{{< dstchart FOLK1AM OMRÅDE=000 Tid=* >}}`. Scroll, it draws itself. | `html` |
| 5 | `05-graphs.qmd` | The rest of the topic page: since 1901 (`BEFOLK2`), by age (`type=column`), by kommune (`type=map`). | `html` |
| 6 | `06-news.qmd` | Three short posts in `nyheder/`, each with its own live keybox or chart, listed with a stock `listing: type: grid`. | `html` |
| 7a | (stage 6) | **The trick:** `format: statgl-html` in `_quarto.yml`. The posts change too. | stat.gl |
| 7b | (stage 6) | **Again:** `format: dst-html`. | DST |

```bash
demo/stage.sh 7a     # any of 1 2 3 4 5 6 7a 7b
```

The format lives in `_quarto.yml`, not in `index.qmd`, so one line changes
every page. A `format:` in a page would win over it.

Stages 6 → 7a → 7b differ by that one line:

![Stage 6, plain html](../docs/img/demo-06-plain-html.png)
![Stage 7a, statgl-html](../docs/img/demo-07a-statgl.png)
![Stage 7b, dst-html](../docs/img/demo-07b-dst.png)

## What's what

- **Components** (`_extensions/topicpage`): the shortcodes, the JS that
  calls the API and draws, and a neutral stylesheet. They work in any
  format, which is why stages 3–6 already show real numbers and charts.
- **Skins** (`_extensions/statgl`, `_extensions/dst`): a theme, the
  figure box frame and footer, and the chart colours. Nothing else.
- `project/_quarto.yml`: the demo's project file (website, title, navbar,
  the demo banner, the format). `project/nyheder/`: the three invented
  news posts.

## Talking points

- **Stage 3:** the number isn't in the file. The browser asks
  api.statbank.dk when the page opens. Open the console: `LIVE ...`.
- **Stage 4:** the figure box is plain markdown, a heading and a
  paragraph. A translation tool sees ordinary text.
- **Stage 5:** the map is the same shortcode with `type=map`.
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
