"""Build a one-page resume as .docx from a JSON spec.

Usage: <venv>/bin/python build_docx.py spec.json out.docx
Needs python-docx (install into a scratch venv: python3 -m venv venv && venv/bin/pip install python-docx).

Spec keys:
  name (str), contact (list of {text, url?}; parts with a url become links),
  format (optional: {font, size, name_size, margin_lr_in, margin_tb_in}),
  summary (optional str), experience, projects (lists of
  {company, location, title, dates, bullets}), education (list of {left, right, left2, right2}),
  skills (list of {label, items}).
"""
import json, sys
from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_TAB_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt

FONT, SIZE, NAME_SIZE = "Garamond", Pt(10.5), Pt(18)
MARGIN_LR, MARGIN_TB = Inches(0.6), Inches(0.5)
TEXT_WIDTH = Inches(8.5) - 2 * MARGIN_LR



def style_run(run, bold=False, size=SIZE):
    run.font.name = FONT
    run.font.size = size
    run.bold = bold
    rpr = run._element.get_or_add_rPr()
    fonts = rpr.find(qn("w:rFonts"))
    if fonts is None:
        fonts = OxmlElement("w:rFonts")
        rpr.insert(0, fonts)
    for attr in ("w:ascii", "w:hAnsi", "w:cs", "w:eastAsia"):
        fonts.set(qn(attr), FONT)


def tight(p, before=0, after=0):
    pf = p.paragraph_format
    pf.space_before, pf.space_after, pf.line_spacing = Pt(before), Pt(after), 1.0
    return p


def add_hyperlink(p, text, url, bold=True):
    r_id = p.part.relate_to(url, "http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink", is_external=True)
    link = OxmlElement("w:hyperlink")
    link.set(qn("r:id"), r_id)
    r = OxmlElement("w:r")
    rpr = OxmlElement("w:rPr")
    fonts = OxmlElement("w:rFonts")
    for attr in ("w:ascii", "w:hAnsi", "w:cs", "w:eastAsia"):
        fonts.set(qn(attr), FONT)
    rpr.append(fonts)
    if bold:
        rpr.append(OxmlElement("w:b"))
    color = OxmlElement("w:color"); color.set(qn("w:val"), "1155CC"); rpr.append(color)
    u = OxmlElement("w:u"); u.set(qn("w:val"), "single"); rpr.append(u)
    sz = OxmlElement("w:sz"); sz.set(qn("w:val"), str(int(SIZE.pt * 2))); rpr.append(sz)
    r.append(rpr)
    t = OxmlElement("w:t"); t.text = text; t.set(qn("xml:space"), "preserve"); r.append(t)
    link.append(r)
    p._p.append(link)


def section(doc, title):
    p = tight(doc.add_paragraph(), before=5, after=2)
    style_run(p.add_run(title), bold=True)
    ppr = p._p.get_or_add_pPr()
    bdr = OxmlElement("w:pBdr")
    bottom = OxmlElement("w:bottom")
    for k, v in (("w:val", "single"), ("w:sz", "6"), ("w:space", "1"), ("w:color", "000000")):
        bottom.set(qn(k), v)
    bdr.append(bottom)
    ppr.append(bdr)


def split_line(doc, left, right, bold_left=True, before=0):
    p = tight(doc.add_paragraph(), before=before)
    p.paragraph_format.tab_stops.add_tab_stop(TEXT_WIDTH, WD_TAB_ALIGNMENT.RIGHT)
    style_run(p.add_run(left), bold=bold_left)
    style_run(p.add_run("\t" + right))


def bullet(doc, text):
    p = tight(doc.add_paragraph(style="List Bullet"))
    p.paragraph_format.left_indent = Inches(0.25)
    p.paragraph_format.first_line_indent = Inches(-0.15)
    style_run(p.add_run(text))


def entry(doc, e):
    split_line(doc, e["company"], e["location"], before=3)
    split_line(doc, e["title"], e["dates"])
    for b in e["bullets"]:
        bullet(doc, b)


def build(spec, out):
    global FONT, SIZE, NAME_SIZE, MARGIN_LR, MARGIN_TB, TEXT_WIDTH
    fmt = spec.get("format", {})
    FONT = fmt.get("font", FONT)
    SIZE = Pt(fmt.get("size", SIZE.pt))
    NAME_SIZE = Pt(fmt.get("name_size", NAME_SIZE.pt))
    MARGIN_LR = Inches(fmt.get("margin_lr_in", 0.6))
    MARGIN_TB = Inches(fmt.get("margin_tb_in", 0.5))
    TEXT_WIDTH = Inches(8.5) - 2 * MARGIN_LR
    doc = Document()
    sec = doc.sections[0]
    sec.page_width, sec.page_height = Inches(8.5), Inches(11)
    sec.left_margin = sec.right_margin = MARGIN_LR
    sec.top_margin = sec.bottom_margin = MARGIN_TB
    normal = doc.styles["Normal"]
    normal.font.name, normal.font.size = FONT, SIZE
    nf = normal.element.get_or_add_rPr().find(qn("w:rFonts"))
    if nf is None:
        nf = OxmlElement("w:rFonts")
        normal.element.get_or_add_rPr().insert(0, nf)
    for attr in ("w:ascii", "w:hAnsi", "w:cs", "w:eastAsia"):
        nf.set(qn(attr), FONT)
    for theme_attr in ("w:asciiTheme", "w:hAnsiTheme", "w:cstheme", "w:eastAsiaTheme"):
        nf.attrib.pop(qn(theme_attr), None)

    p = tight(doc.add_paragraph()); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    style_run(p.add_run(spec["name"]), bold=True, size=NAME_SIZE)
    p = tight(doc.add_paragraph()); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    for part in spec.get("contact", []):
        text, url = part["text"], part.get("url")
        if url:
            add_hyperlink(p, text, url)
        else:
            style_run(p.add_run(text), bold=True)

    if spec.get("summary"):
        p = tight(doc.add_paragraph(), before=4)
        style_run(p.add_run(spec["summary"]))

    section(doc, "WORK EXPERIENCE")
    for e in spec["experience"]:
        entry(doc, e)
    if spec.get("projects"):
        section(doc, "PROJECTS")
        for e in spec["projects"]:
            entry(doc, e)
    section(doc, "EDUCATION")
    for ed in spec["education"]:
        split_line(doc, ed["left"], ed["right"])
        if ed.get("left2"):
            split_line(doc, ed["left2"], ed.get("right2", ""))
    section(doc, "SKILLS")
    for s in spec["skills"]:
        p = tight(doc.add_paragraph())
        style_run(p.add_run(s["label"] + ": "), bold=True)
        style_run(p.add_run(s["items"]))
    doc.save(out)


if __name__ == "__main__":
    build(json.load(open(sys.argv[1])), sys.argv[2])
