"""Gera os temas da Batuta a partir dos temas 2026 do editor. Uso: python marca/temas.py <pasta do vscode>. Os tons neutros ganham um fio do azul da marca e o azul vira roxo."""
import colorsys, json, os, re, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def le(f):
    s = open(f).read(); s = re.sub(r'("(?:[^"\\]|\\.)*")|//[^\n]*|/\*.*?\*/', lambda m: m[1] or "", s, flags=re.S); return json.loads(re.sub(r",(\s*[}\]])", r"\1", s))
def tinge(c, escuro):
    h = c.lstrip("#"); h = "".join(x * 2 for x in h) if len(h) in (3, 4) else h; a = h[6:]; r, g, b = (int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)); H, L, S = colorsys.rgb_to_hls(r, g, b)
    if max(r, g, b) - min(r, g, b) < .06:
        if escuro and L < .42: H, S = .652, .20
        elif not escuro and .86 < L < .995: H, S = .70, .35
        else: return c
    elif .50 < H < .62 and S > .25: H = .714; S = min(.85, S + (.28 if escuro else -.12)); L = (max(.68, L) if L > .42 else L + .06) if escuro else L + .12
    else: return c
    return "#" + "".join(f"{round(x * 255):02X}" for x in colorsys.hls_to_rgb(H, L, S)) + a.upper()
M = {"button.background": "#764DF0", "button.border": "#764DF0", "button.foreground": "#FFFFFF", "badge.background": "#764DF0", "badge.foreground": "#FFFFFF", "activityBarBadge.background": "#764DF0", "activityBarBadge.foreground": "#FFFFFF", "quickInputList.focusBackground": "#764DF0"}
E = {**M, "button.hoverBackground": "#8560F5", "editorCursor.foreground": "#FFC53D", "terminalCursor.foreground": "#FFC53D", "tab.activeBorderTop": "#FFC53D", "activityBar.activeBorder": "#FFC53D", "textLink.foreground": "#A78BFA", "textLink.activeForeground": "#BBA5FC", "focusBorder": "#8B6CF7B3", "disabledForeground": "#6E6C86", "input.placeholderForeground": "#7D7B96", "progressBar.background": "#FFC53D", "editor.selectionBackground": "#4B35A0AA", "terminal.selectionBackground": "#4B35A0AA"}
C = {**M, "button.hoverBackground": "#653BE0", "editorCursor.foreground": "#5B2FE0", "terminalCursor.foreground": "#5B2FE0", "tab.activeBorderTop": "#764DF0", "activityBar.activeBorder": "#764DF0", "textLink.foreground": "#5B2FE0", "textLink.activeForeground": "#4A22C4", "focusBorder": "#764DF0", "progressBar.background": "#764DF0"}
for de, para, nome, tipo, x in (("2026-dark", "batuta-escuro", "Batuta Escuro", "dark", E), ("2026-light", "batuta-claro", "Batuta Claro", "light", C)):
    t = le(f"{sys.argv[1]}/extensions/theme-defaults/themes/{de}.json"); cores = {k: tinge(v, tipo == "dark") if isinstance(v, str) else v for k, v in t["colors"].items()}
    json.dump({"$schema": "vscode://schemas/color-theme", "name": nome, "type": tipo, "include": f"../../theme-defaults/themes/{de}.json", "colors": {k: v for k, v in {**cores, **x}.items() if v != t["colors"].get(k)}}, open(f"{R}/extensoes/batuta-agentes/themes/{para}.json", "w"), indent="\t")
