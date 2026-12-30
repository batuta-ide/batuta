"""Gera todos os icones da Batuta a partir de marca/*.svg. Uso: python marca/icones.py (precisa de Pillow e do Chrome)."""
import glob, json, os, subprocess, tempfile
from PIL import Image
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
T = tempfile.mkdtemp()
M = os.path.join(R, "marca")
D, L, W, S = (os.path.join(R, "src/stable/resources", x) for x in ("darwin", "linux", "win32", "server"))
l = [dict(svg=f"{M}/batuta-quadro.svg", w=1024, h=1024, png=f"{T}/q.png"), dict(svg=f"{M}/batuta.svg", w=1024, h=1024, png=f"{T}/s.png")]
json.dump(l, open(f"{T}/l.json", "w"))
subprocess.run(["node", f"{M}/rasteriza.mjs", f"{T}/l.json"], check=True)
q, s = Image.open(f"{T}/q.png").convert("RGBA"), Image.open(f"{T}/s.png").convert("RGBA")
r = lambda i, n: i.resize((n, n), Image.LANCZOS)

def icns(img, para):
    img.save(para, format="ICNS", append_images=[r(img, n) for n in (16, 32, 64, 128, 256, 512) if n < img.width])
def ico(img, para):
    img.save(para, format="ICO", sizes=[(n, n) for n in (16, 20, 24, 32, 40, 48, 64, 96, 128, 256)])

# macOS: o quadro ocupa 824 de 1024, como manda o molde da Apple
base = Image.new("RGBA", (1024, 1024)); base.alpha_composite(r(q, 824), (100, 100))
icns(base, f"{D}/code.icns")
r(q, 1024).save(f"{L}/code.png"); r(q, 256).quantize(200).convert("RGBA")
xp = r(q, 128).convert("RGBA")
def xpm(img, para):
    p = img.convert("RGB").quantize(64); pal = p.getpalette()
    ch = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789+-=*"
    a, d = img.getchannel("A").load(), p.load(); n = max(p.tobytes()) + 1; w, h = img.size
    o = ['/* XPM */', 'static char *code[] = {', f'"{w} {h} {n+1} 1 ",', '"  c None",']
    o += [f'"{ch[i]} c #{pal[i*3]:02X}{pal[i*3+1]:02X}{pal[i*3+2]:02X}",' for i in range(n)]
    o += ['"' + "".join(ch[d[x, y]] if a[x, y] > 127 else " " for x in range(w)) + '"' + ("," if y < h - 1 else "") for y in range(h)]
    open(para, "w").write("\n".join(o) + "\n};\n")
xpm(xp, f"{L}/rpm/code.xpm")
for f in (f"{W}/code.ico", f"{S}/favicon.ico"): ico(r(q, 256), f)
r(q, 192).save(f"{S}/code-192.png"); r(q, 512).save(f"{S}/code-512.png")

# icones dos tipos de arquivo: a folha continua, so o canto com a marca muda
for f in glob.glob(f"{D}/*.icns"):
    if f.endswith("/code.icns"): continue
    i = Image.open(f); i.load(); i = r(i.convert("RGBA"), 512)
    # o canto direito recebe o espelho do esquerdo, que nunca tem desenho
    i.paste(i.crop((0, 365, 189, 512)).transpose(Image.FLIP_LEFT_RIGHT), (323, 365))
    i.alpha_composite(r(s, 100), (332, 378)); icns(i, f)
for f in glob.glob(f"{W}/*.ico"):
    if f.endswith("/code.ico"): continue
    i = Image.open(f); i.size = (256, 256); i = i.convert("RGBA")
    c = Image.new("RGBA", (64, 64), "#F5F6F7"); c.alpha_composite(r(s, 58), (3, 3)); i.alpha_composite(c, (150, 185)); ico(i, f)
def centro(tam, fundo, n, para, onde=None, im=q):
    c = Image.new("RGBA", tam, fundo); x = onde or ((tam[0] - n) // 2, (tam[1] - n) // 2); c.alpha_composite(r(im, n), x)
    (c if para.endswith("png") else c.convert("RGB")).save(para)
centro((70, 70), (0, 0, 0, 0), 45, f"{W}/code_70x70.png", im=q)
centro((150, 150), (0, 0, 0, 0), 64, f"{W}/code_150x150.png", (44, 25), im=q)
for f in glob.glob(f"{W}/inno-*.bmp"):
    t = Image.open(f).size; g = "big" in f
    centro(t, "#FFFFFF", int(t[0] * (.62 if g else .8)), f)
