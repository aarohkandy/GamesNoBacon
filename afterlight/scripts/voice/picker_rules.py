# Why a take is not good enough. Shared by the picker and the report.
import re
from difflib import SequenceMatcher

def letters(heard, text):
    """Share of matching letters: names and homophones (Vos/Voss, pair/pear) pass, dropped or changed words mostly do not."""
    a, b = (re.sub(r'[^a-z0-9]', '', s.lower()) for s in (heard, text))
    return SequenceMatcher(None, a, b, autojunk=False).ratio()

def rejects(t, row):
    words = len(row['text'].split())
    why = []
    if 'error' in t: return ['error']
    if t['wer'] > (0.01 if words <= 3 else 0.13) and letters(t['heard'], row['text']) < .92: why.append('words')
    if t['clipped'] > 3: why.append('clipped')
    if t['end_db'] > -8: why.append('cut ending')
    if t['floor_db'] > -28: why.append('noise')
    if t['tight'] > words * .55 + 2.4: why.append('too long')
    if t['seconds'] > words * .8 + 5: why.append('rambles')
    if t['tight'] < words * .18: why.append('too short')
    return why

