#!/usr/bin/env python3
"""Floor names of the appraisal list → levels of a building section (CityMETER · Condominium, scripts/build-data.py).

    python3 -I scripts/floor_labels.py --cases        # prints the worked cases as JSON (tests/floor-labels.test.js)

A level is a number that puts the floors of one building in order:
  1, 2, 3 …      the numbered floors
  0.5            the ground floor under floor 1 (ล่าง · G · Ground · กราวน์ · เสมอพื้น)
  n + 0.5        what stands between two numbered floors: 12A (it stands where 13 would), a mezzanine (ลอย · M · เอ็ม)
  -1, -2 …       basements, first one first · -0.5 half a floor down
  890            the attic (ใต้หลังคา) · 900 the roof (ดาดฟ้า)

The list writes one floor in many ways and several floors in one name (“25,26”, “1-6”, “ใต้ดินB2-B1,ล่าง,1-5”). A name is
read inside its own building (`Building`), because three of them mean nothing alone:
  P1, P2 …       a parking floor. It is the numbered floor the building otherwise lacks (P2–P4 under floor 5), and a
                 basement only when the name says so or when the building has a floor of that number too.
  ลอย            the mezzanine above the floor it is named with somewhere in the building, else above floor 1.
  Podium         the floor under the one it is named with (“Podium,6”).
A number more than twice the floor below it (“315” over floor 30) is a slip of the list, not a floor.
What no rule reads stays out of the levels and is listed as it stands (“ชั้นที่ระบุไม่ได้”), never dropped and never guessed.
House and unit numbers inside a floor name are removed: they are not floors, and they are not published. Pure functions.
"""
import json
import re
import sys

ROOF, ATTIC, GROUND, MEZZANINE = 900.0, 890.0, 0.5, 1.5
THAI_DIGITS = str.maketrans('๐๑๒๓๔๕๖๗๘๙', '0123456789')
TYPOS = [('ั้้', 'ั้'), ('ััี', 'ั้'), ('้้', '้'), ('ัั้', 'ั้'), ('ชั้ลอย', 'ชั้นลอย'), ('ใตัดิน', 'ใต้ดิน'), ('ใตดิน', 'ใต้ดิน'),
         ('ดาดพ้า', 'ดาดฟ้า'), ('ดาษฟ้า', 'ดาดฟ้า'), ('เบสเม้นส์', 'ใต้ดิน'), ('เบสเมนท์', 'ใต้ดิน'), ('ช้น', 'ชั้น'), ('Grond', 'Ground'), ('เอ๊กซ์', 'เอ็กซ์')]
# Where a floor name says which side or view it prices (the list's own words): kept beside the price, never a floor.
SIDE = re.compile(r'(?:ด้าน|ฝั่ง)[^\s,()/|-]+')
HOUSE = re.compile(r'(?:เลขที่|ห้อง(?=\s*[A-Z]*\d))\s*[A-Z]*[\d/,\- ]*\d|\d+/\d+(?:\s*-\s*\d+/\d+)?')


def tidy(label):
    """A floor name with its stray spaces, Thai digits and known misspellings settled."""
    s = str(label or '').translate(THAI_DIGITS).replace('|', ' ').replace('\u200b', '').strip()
    for wrong, right in TYPOS:
        s = s.replace(wrong, right)
    return re.sub(r'\s+', ' ', s)


def public_name(label):
    """The floor name as it may be shown: without house or unit numbers."""
    s = HOUSE.sub('', tidy(label))
    return re.sub(r'\(\s*\)', '', re.sub(r'\s+', ' ', s)).strip(' ,-()') if s != '(อาคารเดียว)' else ''


def _strip_words(t):
    t = t.strip().strip('.').strip()
    t = re.sub(r'^(?:สำนักงาน|พื้นที่จอดรถยนต์|จอดรถ)\s*(?=ชั้น)', '', t)
    while True:
        s = re.sub(r'^(?:ชั้นที่|ชั้น|ที่|ช\.|Floor)\s*', '', t).strip().strip('.').strip()
        if s == t:
            break
        t = s
    t = re.sub(r'^แบบ\s*\S*$', '', t)
    t = re.sub(r'(?<=\d)\s*แบบ\s*\S+$', '', t)
    return re.sub(r'(?<=\d)\s*(?:ห้องเครื่องลิฟต์|ห้องเครืองลิฟต์|ดาดฟ้า|ห้อง\S*)$', '', t).strip()


def _one(t):
    """One floor name → a level, ('P', n, half) for a parking floor, ('ลอย',) or ('PODIUM',) for the building to settle, or None."""
    t = _strip_words(t)
    if not t:
        return None
    m = re.fullmatch(r'(\d{1,3})', t)
    if m:
        return float(m[1])
    m = re.fullmatch(r'(\d{1,3})\s*(?:\.\d|ครึ่ง|(?:ชั้น)?ลอย|เอ็ม|M|m)', t)          # 7.5 · 19ลอย · 6เอ็ม
    if m:
        return float(m[1]) + 0.5
    m = re.fullmatch(r'(\d{1,3})\s*(?:A|เอ)\s*(?:M|เอ็ม)', t)                         # the mezzanine of 12A
    if m:
        return float(m[1]) + 0.75
    m = re.fullmatch(r'(\d{1,3})\s*(?:A|a|เอ|ก|เอ็กซ์|X|x|R|B|บี|C|D|T)\.?', t)        # 12A · 12เอ็กซ์ · 12ก · 5B
    if m:
        return float(m[1]) + 0.5
    m = re.fullmatch(r'(?:L|แอล)\s*(\d{1,3})\s*([A-Ca-c])?', t)                       # L12 · แอล12
    if m:
        return float(m[1]) + (0.5 if m[2] else 0)
    if re.fullmatch(r'(?:ล่าง|พื้นดิน|พื้น|G|g|จี|GF|กราวด์|กราวน์|กราวน์พลาซ่า|พื้นล่าง|ระดับพื้นดิน|เสมอพื้น|Ground|Upper Ground|UG|UGL|ยูจี|L|แอล|โถง|ลอบบี้)', t):
        return GROUND
    m = re.fullmatch(r'(?:M|เอ็ม|ลอย)\s*(\d{1,2})', t)                                 # M2: the mezzanine above floor 2
    if m:
        return float(m[1]) + 0.5
    if re.fullmatch(r'(?:ลอย|M|เอ็ม|mezzanine|เมซซานีน)', t, re.I):
        return ('ลอย',)
    if re.fullmatch(r'(?:ใต้หลังคา|ห้องใต้หลังคา)', t):
        return ATTIC
    if re.fullmatch(r'(?:ดาดฟ้า(?: ?1)?|ดาดฟ้าส่วนบุคคล|หลังคา|roof ?floor|roof|rooftop|R|อาร์)', t, re.I):
        return ROOF
    if re.fullmatch(r'(?:ลอยใต้ดิน|ใต้ดินครึ่งชั้น|ระดับ-?\s*1\.20M?|1\.20M)', t):
        return -0.5
    m = re.fullmatch(r'(?:P|พี)\s*(\d{1,2})\s*(A|B|เอ|บี)?', t, re.I)
    if m:
        return ('P', float(m[1]), 0.5 if m[2] and m[2].upper() in ('B', 'บี') else 0.0)
    m = re.fullmatch(r'(?:ใต้ดิน|ใต้อาคาร|ใต้ถุน|ห้องใต้ดิน|กึ่งใต้ดิน|ต่ำกว่าพื้นดิน|ต่ำกว่าพื้น|Basement|LG|LGL|แอลจี|B|บี)\s*(?:B|บี|P|พี|ชั้นที่|ชั้น|ที่)?\s*(\d)?\s*(?:A|B|เอ|บี|โลว์เวอร์กาว)?', t, re.I)
    if m:
        return -float(m[1] or 1)
    return None


class Building:
    """The floor names of one building of a record: `read(label)` → (levels, part, placed)."""

    def __init__(self, labels):
        self.numbered, self.over, self.podium = set(), None, None
        after_12 = False
        for label in labels:
            for t in re.split(r'[,()]|(?<!ใต้ดิน)-|/|และ', tidy(label)):
                v = _one(t)
                after_12 = after_12 or v == 12.5
                if isinstance(v, float) and v >= 1 and v == int(v) and v < ATTIC:
                    self.numbered.add(v)
            tokens = [_one(x) for x in re.split(r',|และ', tidy(label))]
            for a, b in zip(tokens, tokens[1:]):
                if isinstance(a, float) and 1 < a < ATTIC and b == ('ลอย',):
                    self.over = max(self.over or 0, a)
            m = re.search(r'Podium,\s*(\d{1,2})', tidy(label), re.I)
            if m:
                self.podium = float(m[1]) - 1
        self.no_13 = after_12 and 13.0 not in self.numbered
        order = sorted(self.numbered)
        self.slips = {b for a, b in zip(order, order[1:]) if a >= 10 and b > 2 * a}

    def settle(self, v, explicit_basement=False, before=None):
        """A name only the building can settle → its level."""
        if v == ('ลอย',):
            above = before if isinstance(before, float) and 1 < before < ATTIC else self.over
            return above + 0.5 if above else MEZZANINE
        if isinstance(v, tuple) and v[0] == 'P':
            n = v[1]
            return -n if explicit_basement or n in self.numbered else n + v[2]
        return v

    def read(self, label):
        s = tidy(label)
        if s in ('', '(อาคารเดียว)'):
            return [], '', False
        s = HOUSE.sub('', s).strip()
        alt = re.sub(r'(?<=[\dAเอลย])\s*\(\s*(?:\d{1,3}|P\d+[A-B]?(?:,\s*P\d+[A-B]?)*|12\s*เอ|12A|13)\s*\)', '', s)   # 10(9): the list's own second numbering
        s = re.sub(r'^(G|ดาดฟ้า|P\d+)\s*\((?:\d{1,2}|P\d+[A-B]?)\)', r'\1', alt)
        part = ''
        m = re.search(r'\(([^)]*)\)?', s)
        if m:
            part = m[1].strip()
            inner = _one(part)
            rest = (s[:m.start()] + ' ' + s[m.end():]).strip(' )')
            if not rest and inner is not None:
                s, part = part, ''
            else:
                s = rest
        sides = SIDE.findall(s)
        if sides:
            part = ' '.join([part, *sides]).strip()
            s = SIDE.sub(' ', s).strip()
        if 'รอบอาคาร' in s:
            part = f'{part} รอบอาคาร'.strip()
            s = s.replace('บริเวณรอบอาคาร', '').replace('รอบอาคาร', '').strip(' ,')
        s = re.sub(r'(\d)\s*ชั้นใต้ดิน', lambda x: 'ใต้ดิน' + x[1] + 'ชั้น', s)
        s = re.sub(r'ใต้ดิน\s*(\d)\s*ชั้น(?!\s*\d)', lambda x: ','.join(f'ใต้ดิน{k}' for k in range(1, int(x[1]) + 1)), s)       # “ใต้ดิน 3 ชั้น”
        s = re.sub(r'(\d{1,2})\s*ควบ\s*(\d{1,2})', r'\1,\2', s)
        s = s.replace('ถึง', '-').replace('–', '-').replace('—', '-').replace('~', '-')
        s = re.sub(r'ระดับ\s*-\s*1\.20M\.?', 'ลอยใต้ดิน', s).replace('จอดรถลอยใต้ดิน', 'ลอยใต้ดิน')
        s = re.sub(r'(?:และ|กับ|&|/|\+|;)', ',', s)
        s = re.sub(r'(?<=[\dA-Zก-๙])\s*(?=ชั้นP|ชั้นพี)', ',', s) if re.search(r'\dชั้นP', s) else s
        s = re.sub(r'(?<=\d)\s+(?=ชั้น)', ',', s)
        deep = bool(re.match(r'^(?:ชั้น)?ใต้ดิน\s*(?:P|พี)', s))
        out, ok = [], True
        if re.fullmatch(r'G,A,B,C', s):            # letters for floors 1–3 of one building: only the ground floor reads
            return [GROUND], part, False
        for token in [x.strip() for x in s.split(',') if x.strip()]:
            if re.fullmatch(r'(?:ชั้น)?podium', token, re.I) and self.podium:
                out.append(self.podium)
                continue
            ends = [x.strip() for x in re.split(r'\s*-\s*', token) if x.strip()]
            low = bool(re.match(r'^(?:ชั้น)?ใต้ดิน', token))
            before = out[-1] if out else None
            if len(ends) == 1:
                v = self.settle(_one(ends[0]), deep or low, before)
                if v is None:
                    words = [self.settle(_one(x), deep, before) for x in ends[0].split(' ')]
                    if len(words) > 1 and all(isinstance(x, float) for x in words):
                        out += words
                        continue
                    ok = False
                else:
                    out.append(v)
            elif len(ends) in (2, 3):
                a = self.settle(_one(ends[0]), deep or low, before)
                b = self.settle(_one(ends[-1]), deep, a if isinstance(a, float) else before)
                if not isinstance(a, float) or not isinstance(b, float):
                    ok = False
                    continue
                lo, hi = min(a, b), max(a, b)
                out.append(lo)
                if hi < ATTIC:
                    k = int(lo) + 1 if lo >= 0 or lo == int(lo) else 0
                    while k < hi:
                        if k and k > lo:
                            out.append(float(k))
                        k += 1
                out.append(hi)
            else:
                ok = False
        if self.no_13 and 13.0 in out and len(out) > 1:       # “10-16” in a building whose floor after 12 is 12A
            out = [12.5 if v == 13 else v for v in out]
        kept = sorted({v for v in out if v not in self.slips})
        return kept, part, ok and bool(kept) and len(kept) == len(set(out))


# Worked cases: [the names of the building, the name read, its levels, its part, whether every piece of it reads].
CASES = [
    (['12A'], '12A', [12.5], '', True), (['25,26'], '25,26', [25, 26], '', True), (['1-6'], '1-6', [1, 2, 3, 4, 5, 6], '', True),
    ([], 'B1,B2,ล่าง,1-5', [-2, -1, 0.5, 1, 2, 3, 4, 5], '', True), ([], 'ชั้นใต้ดิน-ชั้นที่1', [-1, 1], '', True),
    ([], '7,ชั้นลอย', [7, 7.5], '', True), ([], 'ลอย', [1.5], '', True), (['6,7,ชั้นลอย'], 'ลอย', [7.5], '', True),
    ([], '1(ด้านหน้า)', [1], 'ด้านหน้า', True), ([], '10(9)', [10], '', True), ([], '32(35),33(36)', [32, 33], '', True),
    ([], 'ใต้ดินB2-B1,ล่าง,1-5', [-2, -1, 0.5, 1, 2, 3, 4, 5], '', True), ([], 'รอบอาคารและ1', [1], 'รอบอาคาร', True),
    ([], '2(ด้านทะเล)', [2], 'ด้านทะเล', True), ([], '1,2,ดาดฟ้า', [1, 2, 900], '', True), ([], '12เอ(12)', [12.5], '', True),
    ([], '13(12เอ)', [13], '', True), ([], 'แอล12', [12], '', True), ([], 'แอล3-แอล6B', [3, 4, 5, 6, 6.5], '', True),
    ([], '19ลอย', [19.5], '', True), ([], '7,7.5', [7, 7.5], '', True), ([], 'Ground', [0.5], '', True),
    ([], 'ต่ำกว่าพื้น,เสมอพื้น,1,2', [-1, 0.5, 1, 2], '', True), (['ชั้นPodium,6'], 'Podium', [5], '', True),
    ([], 'Podium', [], '', False), ([], 'ชั้น2,3ห้อง999/1', [2, 3], '', True), ([], '4 เลขที่999/2', [4], '', True),
    (['P2-P4', '5', '6'], 'P2-P4', [2, 3, 4], '', True), (['1', '2', '3', 'P1'], 'P1', [-1], '', True),
    (['ล่าง-P6', '7', '8'], 'ล่าง-P6', [0.5, 1, 2, 3, 4, 5, 6], '', True), ([], 'ใต้ดินP1-P4', [-4, -3, -2, -1], '', True),
    ([], 'ใต้ดิน3ชั้นและชั้น1', [-3, -2, -1, 1], '', True), ([], '2ควบ3', [2, 3], '', True), ([], '23เอ็ม-24', [23.5, 24], '', True),
    ([], 'สำนักงานชั้น12เอ', [12.5], '', True), ([], 'ใต้หลังคา', [890], '', True), ([], '', [], '', False),
    ([], '(อาคารเดียว)', [], '', False), ([], 'รอบอาคาร', [], 'รอบอาคาร', False), ([], 'ชั้นสระว่ายน้ำ', [], '', False),
    (['12A', '14'], '11-14', [11, 12, 12.5, 14], '', True), (['13', '12A'], '12-14', [12, 13, 14], '', True),
    (['29', '30'], '315', [], '', False), (['2'], '36', [36], '', True),
]


def check():
    """[(building, name, read, wanted)] of the worked cases that do not read as they should."""
    wrong = []
    for names, label, levels, part, placed in CASES:
        got = Building([*names, label]).read(label)
        want = ([float(x) for x in levels], part, placed)
        if got != want:
            wrong.append((names, label, got, want))
    return wrong


if __name__ == '__main__':
    wrong = check()
    print(json.dumps({'cases': len(CASES), 'wrong': wrong}, ensure_ascii=False))
    sys.exit(1 if wrong else 0)
