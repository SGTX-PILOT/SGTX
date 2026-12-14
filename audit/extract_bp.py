#!/usr/bin/env python3
"""Lightweight streaming extractor for Word document.xml -> markdown-ish text."""
import re
import sys

W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"

import xml.etree.ElementTree as ET

path = sys.argv[1] if len(sys.argv) > 1 else "bp_extract/word/document.xml"
out_path = sys.argv[2] if len(sys.argv) > 2 else "blueprint_full.txt"

def para_text(p):
    parts = []
    for t in p.iter():
        tag = t.tag
        if tag == W + "t":
            parts.append(t.text or "")
        elif tag == W + "tab":
            parts.append("\t")
        elif tag == W + "br":
            parts.append(" ")
    return "".join(parts)

def para_style(p, ppr):
    if ppr is None:
        return None
    ps = ppr.find(W + "pStyle")
    if ps is not None:
        return ps.get(W + "val")
    return None

def is_numbered(ppr):
    if ppr is None:
        return False
    return ppr.find(W + "numPr") is not None

def walk_body(body, out):
    for child in body:
        tag = child.tag
        if tag == W + "p":
            ppr = child.find(W + "pPr")
            style = para_style(child, ppr)
            txt = para_text(child).strip()
            if not txt:
                continue
            prefix = ""
            if style:
                s = style.lower()
                if "heading1" in s or s == "title":
                    prefix = "# "
                elif "heading2" in s:
                    prefix = "## "
                elif "heading3" in s:
                    prefix = "### "
                elif "heading4" in s:
                    prefix = "#### "
                elif "heading" in s:
                    prefix = "##### "
                elif "listparagraph" in s or "list" in s:
                    prefix = "- "
            if not prefix and is_numbered(ppr):
                prefix = "- "
            out.write(prefix + txt + "\n\n")
        elif tag == W + "tbl":
            # process table rows
            out.write("\n[TABLE]\n")
            for tr in child.findall(W + "tr"):
                cells = []
                for tc in tr.findall(W + "tc"):
                    ctext = " ".join(para_text(p).strip() for p in tc.findall(W + "p") if para_text(p).strip())
                    cells.append(ctext)
                out.write("| " + " | ".join(cells) + " |\n")
            out.write("[/TABLE]\n\n")

tree = ET.parse(path)  # 19MB is fine
root = tree.getroot()
body = root.find(W + "body")
with open(out_path, "w", encoding="utf-8") as out:
    walk_body(body, out)
print("done")
