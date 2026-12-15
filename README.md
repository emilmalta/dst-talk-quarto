# dst-talk-quarto

Quarto extensions and a stage-by-stage demo for a talk at Statistics
Denmark (DST) on 18 December 2026: a statistics topic page built from plain
markdown, with numbers and charts fetched live from the open StatBank API.

> **Demo only.** Not affiliated with or endorsed by Danmarks Statistik or
> Grønlands Statistik. The looks imitate their sites for the talk; the
> news items are invented.

![The demo page in the DST-like look](docs/img/demo-07b-dst.png)

## Install

```bash
quarto add emilmalta/dst-talk-quarto
```

This installs three extensions:

| Extension | Gives you |
|---|---|
| `topicpage` | the components: `keybox`, `dstchart`, `sblink` (any format) |
| `statgl` | `format: statgl-html`, the stat.gl look |
| `dst` | `format: dst-html`, a DST-like look |

The components work in plain `format: html` with a neutral look. A skin
adds its theme, the figure box frame with its "Opdateringsdato og kilder"
footer, and its chart colours. Switching look is one line of YAML.

## Components

```markdown
::: keyboxes
{{< keybox FOLK1AM OMRÅDE=000 title="Befolkningstallet i Danmark" >}}

{{< keybox FOLK1AM ALDER=">=100" aggregate=sum >}}
:::

::: figurebox
### Udviklingen i antal indbyggere
Her kan du se den månedlige udvikling.

{{< dstchart FOLK1AM OMRÅDE=000 Tid=* >}}
:::

{{< dstchart FOLK1AM ALDER=* exclude=IALT Tid=(1) type=column >}}
{{< dstchart FOLK1AM OMRÅDE=* Tid=(1) type=map >}}
{{< sblink FOLK1AM >}}
```

- The first argument is a StatBank table. Every other `KEY=value` is a
  table variable, in the API's own syntax: `000,101`, `*`, `>=100`, `(1)`
  (latest period), `(-n+12)` (latest 12). Variables you leave out are
  eliminated, which usually gives the total.
- **keybox** shows one number. The time defaults to the latest period. If
  the query gives several numbers, it says so, unless you add
  `aggregate=sum`. Options: `title`, `unit`, `href`.
- **dstchart** varies at most two variables: time (or the first) on the x
  axis, the other as series. The time defaults to all periods. Options:
  `type=line|column|bar|map`, `title`, `subtitle`, `exclude`,
  `sort=asc|desc`, `top`, `height`, and `aggregate=sum` (one line, summed
  over everything but time). `type=map` draws the 99 kommuner.
- **figurebox** is a div: the first heading is its title, the first
  paragraph its intro, the rest its body. Plain text, so translation tools
  see it.

Charts draw when they scroll into view and respect reduced motion.

## The demo

`demo/` holds the talk's stages, each the finished state of one step: a
blank page, `quarto add`, key figures, a figure box, all the topic page's
charts and the map, three news posts, then `statgl-html`, then `dst-html`.

```bash
demo/stage.sh 1          # stages: 1 2 3 4 5 6 7a 7b
cd ~/dst-talk-demo && quarto preview
```

See [demo/README.md](demo/README.md) for the run order and talking points.
This repo is also a small site of its own (`befolkning/`); run
`quarto preview` here to see it.

## Offline

If the API can't be reached, the JS falls back to recorded answers in
`_extensions/topicpage/assets/offline.json`. Add `?offline` to the URL to
use them only. The console logs `LIVE` or `OFFLINE` for each request.
Refresh the recording with:

```bash
python3 tools/record_offline.py
```

## Credits

- Data: Danmarks Statistik, [Statistikbanken](https://www.statistikbanken.dk),
  through the open API at `api.statbank.dk`.
- Charts: [Chart.js](https://www.chartjs.org) 4.4.7, MIT licence (header
  kept in `chart.umd.min.js`).
- Kommune boundaries: Geodatastyrelsen and Danske Kommuner (DAGI), via
  [ok-dk/dagi](https://github.com/ok-dk/dagi), simplified by
  `tools/build_kommuner.py`.
- The stat.gl look follows Grønlands Statistik's own site styles.

Code: MIT, see [LICENSE](LICENSE).
