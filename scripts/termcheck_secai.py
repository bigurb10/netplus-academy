# Coverage checker for the SecAI pack: independent checks that the pack's text covers what the exam and the
# references say it should, while the pack stays original.
#   CHECK 2 - every bullet in the CY0-001 objectives (1.1 to 4.3) (must be zero misses).
#   CHECK 3 - every acronym on the objectives' acronym list has a glossary key (must be zero misses).
#   CHECK 4 - the ten OWASP 2025 LLM Top 10 names appear in the pack.
#   CHECK 1 - the study guide's chapter section titles (TOC levels 2 to 4), triaged by hand.
# Usage: python scripts/termcheck_secai.py (run from the repo root).
import re, pathlib, sys, fitz
sys.stdout.reconfigure(encoding="utf-8", errors="replace")

PACK = pathlib.Path(__file__).resolve().parent.parent / "courses" / "secai"
SRC = pathlib.Path("E:/CERT GUIDES/COMPTIA SECAI+")
BOOK_PDF = next(SRC.glob("*Study Guide*.pdf"))

raw = " ".join(p.read_text(encoding="utf-8") for p in PACK.glob("*.js"))

UK = [(r"\banalogue", "analog"), (r"\bcatalogue", "catalog"), (r"colour", "color"),
      (r"behaviour", "behavior"), (r"\bmetre", "meter"), (r"analys", "analyz"),
      (r"organis", "organiz"), (r"standardis", "standardiz"), (r"utilis", "utiliz"),
      (r"prioritis", "prioritiz"), (r"\bprogramme", "program"), (r"anonymis", "anonymiz")]

def stem(w):
    if len(w) > 4 and w.endswith("ies"):
        return w[:-3] + "y"
    if len(w) > 4 and w[-3:] in ("ses", "xes", "zes") or len(w) > 5 and w[-4:] in ("ches", "shes"):
        return w[:-2]
    if len(w) > 3 and w.endswith("s") and not w.endswith("ss"):
        return w[:-1]
    return w

def norm(s):
    s = s.lower().replace("\u2019", "'").replace("\u00a0", " ")
    for a, b in UK:
        s = re.sub(a, b, s)
    s = re.sub(r"[^a-z0-9 ]+", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return " ".join(stem(w) for w in s.split())

NTEXT = " " + norm(raw) + " "

def has(term):
    t = norm(term)
    return (" " + t + " ") in NTEXT if len(t) >= 2 else True

STOP = set("and the of in for a an to with as vs on or by at from how what is its their this that are be".split())
def words_missing(term):
    return [w for w in norm(term).split() if w not in STOP and len(w) > 2 and not has(w)]

def report(label, terms):
    miss = ["%s  [absent: %s]" % (t, ", ".join(g)) for t in sorted(terms) if (g := words_missing(t))]
    print("%s entries %d, entries with an absent content word %d:" % (label, len(terms), len(miss)))
    print("\n".join("  " + t for t in miss))
    print()

obj = (SRC / "objectives.txt").read_text(encoding="utf-8").splitlines()
start = next(i for i, l in enumerate(obj) if l.startswith("1.1 Compare"))
acr = next(i for i, l in enumerate(obj) if l.startswith("CompTIA SecAI+ Acronym List"))

# ---------------------------------------------------------------- CHECK 2
HEADER = re.compile(r"(copyright|comptia secai\+|certification exam objectives|exam objectives document|^\d+\.\d+$|^cy0-001|all rights reserved|^page \d+)", re.I)
terms2 = []
prev = ""
for line in obj[start:acr]:
    t = line.strip().strip("\u25aa\u2022\uf0a7\uf0b7\u00b7").strip()
    # An objective sentence can wrap: its tail starts lower-case and ends with a period.
    if not t or re.match(r"^\d\.\d ", t) or HEADER.search(t) or (re.match(r"^[a-z]", t) and t.endswith(".")):
        continue
    # "Long form (ACR) rest": check the long form and the acronym form ("ACR rest") as separate terms.
    m = re.match(r"^(.*?)\s*\(([^)]+)\)\s*(.*)$", t)
    if m:
        terms2 += [(m.group(1) + " " + m.group(3)).strip(), (m.group(2) + " " + m.group(3)).strip()]
    else:
        terms2.append(t)
terms2 = list(dict.fromkeys(terms2))
miss2 = [t for t in terms2 if not has(t)]
# A bullet is a true miss when one of its content words appears nowhere in the pack. A bullet whose exact
# wording differs (a slash, an expanded acronym, a heading word order) but whose words are all present is
# listed separately for a hand check against the lesson for its objective.
true2 = [t for t in miss2 if words_missing(t)]
near2 = [t for t in miss2 if not words_missing(t)]
print("CHECK 2 objective bullets %d, true misses %d:" % (len(terms2), len(true2)))
print("\n".join("  %s  [absent: %s]" % (t, ", ".join(words_missing(t))) for t in true2) if true2 else "  none")
print("CHECK 2 wording differs, every word present (hand-checked) %d:" % len(near2))
print("\n".join("  " + t for t in near2))
print()

# ---------------------------------------------------------------- CHECK 3
keys = set(re.findall(r'^\s*"([^"]+)":\s*\{', (PACK / "acronyms.js").read_text(encoding="utf-8"), re.M))
lines = [l.strip() for l in obj[acr:] if l.strip()]
d = lines.index("DEFINITION") + 1 if "DEFINITION" in lines else 0
acros = [l for l in lines[d:] if re.match(r"^[A-Z][A-Za-z0-9/&+.\-]{0,11}$", l) and l.upper() == l
         and l not in ("ACRONYM", "DEFINITION", "EQUIPMENT", "SOFTWARE", "HARDWARE")]
miss3 = [a for a in acros if a not in keys]
print("CHECK 3 objective acronyms %d, without a glossary key %d:" % (len(acros), len(miss3)))
print("  " + (", ".join(miss3) if miss3 else "none"))
print()

# ---------------------------------------------------------------- CHECK 4
OWASP25 = ["Prompt Injection", "Sensitive Information Disclosure", "Supply Chain", "Data and Model Poisoning",
           "Improper Output Handling", "Excessive Agency", "System Prompt Leakage", "Vector and Embedding Weaknesses",
           "Misinformation", "Unbounded Consumption"]
miss4 = [t for t in OWASP25 if not has(t)]
print("CHECK 4 OWASP 2025 LLM Top 10 names %d, misses %d: %s" % (len(OWASP25), len(miss4), ", ".join(miss4) or "none"))
print()

# ---------------------------------------------------------------- CHECK 1
book = fitz.open(str(BOOK_PDF))
DROP = re.compile(r"(introduction|conclusion|summary|references|further reading|self-assessment|questions|answer key|index|glossary|contents|contributors|preface|^part |^chapter \d+$|who should read|organization of this book|table of contents|figures|tables|examples|acknowledgments|bibliography|appendix|exam essentials|review questions|answers to|assessment test)", re.I)
titles = set()
for level, title, page in book.get_toc():
    t = re.sub(r"\s+", " ", title.replace("\u00a0", " ")).strip()
    t = re.sub(r"^(chapter \d+:?\s*|\d+(\.\d+)*\s+)", "", t, flags=re.I)
    if 2 <= level <= 4 and 3 < len(t) <= 90 and not DROP.search(t):
        titles.add(t)
report("CHECK 1 study guide section titles", titles)
