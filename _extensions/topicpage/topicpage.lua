--[[
  topicpage.lua: shortcodes for statistics topic pages.

    {{< keybox  FOLK1AM OMRÅDE=000 title="Befolkningstallet i Danmark" >}}
    {{< dstchart FOLK1AM OMRÅDE=000 Tid=* type=line >}}
    {{< sblink  FOLK1AM >}}

  The shortcodes fetch nothing. They write markup with the query in data-*
  attributes; assets/topicpage.js asks api.statbank.dk for the numbers
  when the reader opens the page (the API allows cross-origin requests).

  So the Lua side only has to:
    1. split the shortcode arguments into options and table variables
    2. write the placeholder HTML (with any text we already know, so the
       page reads fine before, or without, the data)
    3. attach the JS + Chart.js dependency

  One file holds all three shortcodes (a shortcode file returns a table of
  name = function).
]]

-- Shortcode options. Every other key=value is a table variable.
local OPTIONS = {
  title = true, unit = true, aggregate = true, type = true, exclude = true,
  sort = true, top = true, height = true, href = true, lang = true,
  subtitle = true,
}

local function esc(s)
  return (tostring(s or "")
    :gsub("&", "&amp;"):gsub("<", "&lt;"):gsub(">", "&gt;")
    :gsub('"', "&quot;"))
end

local function str(x)
  if x == nil then return nil end
  local s = pandoc.utils.stringify(x)
  if s == "" then return nil end
  return s
end

local function fail(msg)
  msg = "[topicpage] " .. msg
  quarto.log.error(msg)
  os.exit(1)
end

local function add_js()
  quarto.doc.add_html_dependency({
    name = "topicpage",
    version = "0.1.2",
    scripts = { "assets/chart.umd.min.js", "assets/topicpage.js" },
    -- the components' neutral look; a skin (dst-html, statgl-html)
    -- styles the same classes on top
    stylesheets = { "assets/topicpage-base.css" },
    -- copied next to the scripts; topicpage.js fetches them: the map
    -- geometry for type=map, and recorded API answers for offline use
    resources = { "assets/kommuner.topo.json", "assets/offline.json" },
  })
end

local function doc_lang(kwargs, meta)
  local l = str(kwargs.lang) or (meta and str(meta.lang)) or "da"
  l = l:sub(1, 2)
  if l ~= "en" then l = "da" end -- the API speaks da and en
  return l
end

-- {OMRÅDE = "000", Tid = "*"} as JSON. Values keep DST's own syntax:
-- 000,101 / * / 1* / >=100 / (1) = latest / (-n+40) = latest 40.
local function query_json(kwargs)
  local q = {}
  local n = 0
  for k, v in pairs(kwargs) do
    if not OPTIONS[k] then
      q[k] = str(v) or ""
      n = n + 1
    end
  end
  if n == 0 then return "{}" end
  return pandoc.json.encode(q)
end

local LINK = {
  da = "Hent flere tal i Statistikbanken (%s)",
  en = "Get more figures in StatBank Denmark (%s)",
}

-- The link works without JS; the JS only adds the table's name to the text.
local function sblink_html(id, lang)
  return string.format(
    '<a class="sblink" data-table="%s" href="https://www.statistikbanken.dk/%s">%s</a>',
    esc(id), esc(id), esc(string.format(LINK[lang], id)))
end

-- ---------------------------------------------------------------- keybox

local function keybox(args, kwargs, meta)
  local id = str(args[1]) or fail("keybox needs a table id")
  add_js()
  local title = str(kwargs.title)
  local tag, href = "div", ""
  if str(kwargs.href) then
    tag, href = "a", ' href="' .. esc(str(kwargs.href)) .. '"'
  end
  local opt = ""
  for _, k in ipairs({ "aggregate", "unit" }) do
    if kwargs[k] ~= nil and str(kwargs[k]) ~= nil then
      opt = opt .. string.format(' data-%s="%s"', k, esc(str(kwargs[k])))
    end
  end

  return pandoc.RawBlock("html", string.format([[
<%s class="keybox is-loading"%s data-table="%s" data-query="%s" data-lang="%s"%s%s>
  <div class="keybox-title">%s</div>
  <div class="keybox-value"><span class="keybox-number">&nbsp;</span><span class="keybox-unit"></span></div>
  <div class="keybox-period">&nbsp;</div>
</%s>]], tag, href, esc(id), esc(query_json(kwargs)), doc_lang(kwargs, meta),
    title and "" or " data-auto-title", opt,
    esc(title or id), tag))
end

-- -------------------------------------------------------------- dstchart

local function dstchart(args, kwargs, meta, raw_args, context)
  local id = str(args[1]) or fail("dstchart needs a table id")
  local ctype = str(kwargs.type) or "line"
  if ctype ~= "line" and ctype ~= "column" and ctype ~= "bar" and
      ctype ~= "map" then
    fail("dstchart type must be line, column, bar or map, not " .. ctype)
  end
  add_js()
  local lang = doc_lang(kwargs, meta)
  local title = str(kwargs.title)
  local height = tonumber(str(kwargs.height)) or
    (ctype == "bar" and tonumber(str(kwargs.top)) and
      (28 * tonumber(str(kwargs.top)) + 80)) or
    (ctype == "map" and 560) or 450

  local html = string.format([[
<div class="dstchart-title"%s>%s</div>
<div class="dstchart-subtitle">%s</div>
<div class="dstchart-canvas" style="height:%dpx">
  <canvas role="img" aria-label="%s"></canvas>
  <div class="dstchart-status" role="status">%s</div>
</div>
<p class="dstchart-more">%s</p>]],
    title and "" or " data-auto-title", esc(title or id),
    esc(str(kwargs.subtitle) or ""), height, esc((title or "") .. " (" .. id .. ")"),
    lang == "en" and "Loading figures from StatBank Denmark…" or
      "Henter tal fra Statistikbanken…",
    sblink_html(id, lang))

  -- A Div (not raw HTML) so the figurebox filter can read data-table when
  -- it builds the "Opdateringsdato og kilder" footer.
  -- Keys spelled with "data-": Pandoc writes a bare key such as `type`
  -- or `lang` as a real HTML attribute, and only prefixes unknown ones.
  local attrs = {
    ["data-table"] = id,
    ["data-query"] = query_json(kwargs),
    ["data-type"] = ctype,
    ["data-lang"] = lang,
  }
  for _, k in ipairs({ "aggregate", "exclude", "sort", "top" }) do
    if str(kwargs[k]) then attrs["data-" .. k] = str(kwargs[k]) end
  end
  if str(kwargs.subtitle) then attrs["data-fixed-subtitle"] = "true" end

  -- Inside a paragraph (no blank line before the shortcode) a Div would
  -- lose its attributes, so write the wrapper as raw HTML instead
  if context == "inline" then
    local keys, attr_html = {}, ""
    for k in pairs(attrs) do keys[#keys + 1] = k end
    table.sort(keys)
    for _, k in ipairs(keys) do
      attr_html = attr_html .. string.format(' %s="%s"', k, esc(attrs[k]))
    end
    return pandoc.RawInline("html", string.format(
      '<div class="dstchart is-loading"%s>%s</div>', attr_html, html))
  end

  return pandoc.Div({ pandoc.RawBlock("html", html) },
    pandoc.Attr("", { "dstchart", "is-loading" }, attrs))
end

-- ---------------------------------------------------------------- sblink

local function sblink(args, kwargs, meta)
  local id = str(args[1]) or fail("sblink needs a table id")
  add_js()
  return pandoc.RawInline("html", sblink_html(id, doc_lang(kwargs, meta)))
end

return {
  keybox = keybox,
  dstchart = dstchart,
  sblink = sblink,
}
