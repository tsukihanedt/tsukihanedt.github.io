#!/usr/bin/env python3
"""Generate the lightweight, no-JS bookshelf from the same sources as the 3D reader."""
from pathlib import Path
from html import escape
import json
root=Path(__file__).resolve().parents[1]
books=[
 ('novel-story.json','read-dragon.html','完结'),
 ('novel-sequel.json','read-tide.html','完结'),
 ('novel-series3.json','read-north.html','连载'),
]
data=[(json.loads((root/src).read_text(encoding='utf-8')),out,tag) for src,out,tag in books]
def page(title,body):
 return f'''<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#f4ebdc"><title>{escape(title)} · 月羽书柜</title><link rel="stylesheet" href="bookshelf.css?v=1"></head>
<body><main class="reader-shell">{body}</main></body></html>\n'''
head='<nav class="topnav" aria-label="书柜导航"><a href="./">← 回小窝</a><a href="bookshelf.html">月羽书柜</a></nav>'
cards=[]
for book,out,tag in data:
 title=escape(book['title']);count=len(book['chapters'])
 cards.append(f'<li><a class="book-card" href="{out}"><span class="book-mark" aria-hidden="true">☾</span><span><strong>{title}</strong><small>{tag} · {count} 章</small></span><span aria-hidden="true">→</span></a></li>')
(root/'bookshelf.html').write_text(page('书柜',head+'<header><p class="eyebrow">MOON LIBRARY</p><h1>月羽书柜</h1><p>选一本书，直接阅读。无需等待三维场景加载。</p></header><ul class="book-list">'+''.join(cards)+'</ul>'),encoding='utf-8')
for book,out,tag in data:
 chapters=book['chapters'];toc=[];sections=[]
 for i,ch in enumerate(chapters,1):
  title=escape(ch['title']);anchor=f'chapter-{i}'
  toc.append(f'<li><a href="#{anchor}">{title}</a></li>')
  paras=''.join('<p>'+escape(t.strip())+'</p>' for t in ch['body'].splitlines() if t.strip())
  nav='<nav class="chapter-nav" aria-label="章节导航">'
  if i>1:nav+=f'<a href="#chapter-{i-1}">← 上一章</a>'
  nav+='<a href="#contents">目录</a>'
  if i<len(chapters):nav+=f'<a href="#chapter-{i+1}">下一章 →</a>'
  nav+='</nav>'
  sections.append(f'<section class="chapter" id="{anchor}"><h2>{title}</h2>{paras}{nav}</section>')
 body=head+f'<header><p class="eyebrow">MOON LIBRARY · {tag}</p><h1>{escape(book["title"])}</h1></header>'
 body+='<details id="contents" open><summary>章节目录</summary><ol class="toc">'+''.join(toc)+'</ol></details>'
 body+=''.join(sections)
 (root/out).write_text(page(book['title'],body),encoding='utf-8')
