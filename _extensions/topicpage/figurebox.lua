--[[
  figurebox.lua: turns a plain-markdown div into a framed figure box.

    ::: figurebox
    ### Udviklingen i antal indbyggere måned for måned
    Her kan du se den månedlige udvikling i antal indbyggere.

    {{< dstchart FOLK1AM OMRÅDE=000 Tid=* type=line >}}
    :::

  * the first header becomes the box title
  * the first paragraph becomes the intro
  * everything else is the body
  * a footer "Opdateringsdato og kilder" is added for the table the
    dstchart shortcode names (its div carries data-table); last update
    and documentation link are filled in the browser from /v1/tableinfo

  The title and intro stay ordinary markdown, so a translation tool sees
  them as text. The skins (dst-html, statgl-html) run this filter
  `at: post-quarto`, i.e. after Quarto has expanded the shortcodes.
]]

local LABELS = {
  da = {
    footer = "Opdateringsdato og kilder",
    updated = "Seneste opdatering",
    source = "Kilde",
    source_prefix = "Danmarks Statistik, Statistikbanken, tabel",
    doc = "Læs mere om kilder, metode og kvalitet i statistikdokumentationen",
  },
  en = {
    footer = "Update dates and sources",
    updated = "Last updated",
    source = "Source",
    source_prefix = "Statistics Denmark, StatBank, table",
    doc = "Read more about sources, method and quality in the documentation",
  },
}

local function esc(s)
  return (tostring(s or "")
    :gsub("&", "&amp;"):gsub("<", "&lt;"):gsub(">", "&gt;")
    :gsub('"', "&quot;"))
end

local function find_chart(blocks)
  local found
  pandoc.walk_block(pandoc.Div(blocks), {
    Div = function(d)
      if not found and d.classes:includes("dstchart") then found = d end
    end,
  })
  return found
end

-- The footer holds what is known at render time (the table id). Fields
-- marked data-fill are filled in the browser from /v1/tableinfo.
local function footer(chart, L, n)
  local a = chart.attributes
  local id = esc(a["data-table"])
  local rows = {
    '<dt>' .. esc(L.updated) .. '</dt><dd data-fill="updated">…</dd>',
  }
  table.insert(rows, '<dt>' .. esc(L.source) .. '</dt><dd>' ..
    esc(L.source_prefix) .. ' ' .. id ..
    '<span data-fill="table-text"></span></dd>')
  return pandoc.RawBlock("html", string.format([[
<details class="figurebox-footer" id="figurebox-footer-%d" data-table="%s">
<summary>%s</summary>
<dl>%s</dl>
<p data-fill="doc" hidden><a>%s</a></p>
</details>]], n, id, esc(L.footer), table.concat(rows, "\n"), esc(L.doc)))
end

function Pandoc(doc)
  local lang = pandoc.utils.stringify(doc.meta.lang or "da"):sub(1, 2)
  local L = LABELS[lang] or LABELS.da
  local n = 0

  return doc:walk({
    Div = function(div)
      if not div.classes:includes("figurebox") then return nil end
      n = n + 1

      local title, intro, body = nil, nil, pandoc.List()
      for _, b in ipairs(div.content) do
        if not title and b.t == "Header" then
          title = b
        elseif not intro and b.t == "Para" then
          intro = b
        else
          body:insert(b)
        end
      end

      local out = pandoc.List()
      -- No class on the header: Pandoc's section-divs turns a div that
      -- starts with a header into a <section> and moves the header's
      -- classes onto it. Style it as `.figurebox-inner > h3` instead.
      if title then out:insert(title) end
      if intro then
        out:insert(pandoc.Div({ intro }, pandoc.Attr("", { "figurebox-intro" })))
      end
      out:insert(pandoc.Div(body, pandoc.Attr("", { "figurebox-body" })))

      local chart = find_chart(body)
      if chart then out:insert(footer(chart, L, n)) end

      -- Outer pale frame + inner white card. The inner div starts with the
      -- header, so Pandoc makes it the <section>; the outer stays a div.
      div.content = { pandoc.Div(out, pandoc.Attr("", { "figurebox-inner" })) }
      return div
    end,
  })
end
