# Casting text shared by the Maya1 renderers: voice descriptions, mood, tags, length cap.
from audition import plain
SOS, SOH, EOH, SOA, BOS, EOT = 128257, 128259, 128260, 128261, 128000, 128009
# Descriptions for the three the owner chose are exactly the audition's.
VOICE = {
 'Mara': "Realistic female voice in her 30s with a northern British accent. Low pitch, husky timbre, quiet conversational delivery.",
 'Teo': "Realistic male voice in his 20s with a northern British accent. Medium-low pitch, rough warm timbre, fast urgent delivery.",
 'Sil': "Realistic female voice in her 30s with a northern British accent. Low-mid pitch, warm husky timbre, wry conversational delivery.",
 'Mum': "Realistic female voice in her 40s with a northern British accent. Low pitch, warm earthy timbre, direct intimate delivery.",
 'Fishwife': "Realistic female voice in her 60s with a broad northern British accent. Low pitch, raspy hearty timbre, warm delivery.",
 'Porter': "Realistic male voice in his 60s with a northern British accent. Low pitch, soft husky timbre, slow gentle delivery.",
 'Bride': "Realistic female voice in her 20s with a northern British accent. Medium-high pitch, soft timbre, hesitant delivery.",
 'Nurse': "Realistic female voice in her 20s with a northern British accent. Medium pitch, clear warm timbre, quick delivery.",
 'Old man': "Realistic male voice in his 80s with a northern British accent. Medium pitch, thin frail timbre, very slow delivery.",
 'Aboard the debt ship': "Realistic female voice in her 40s with a northern British accent. Medium pitch, hoarse timbre, urgent delivery.",
}
VOICE['Mum'] = __import__('os').environ.get('MUM_VOICE', VOICE['Mum'])
MOOD = {'q': " Quiet, close, soft.", 'n': "", 'u': " Urgent, under pressure.", 's': " Raised voice, calling out.", 'b': " Emotional, close to tears."}
MOOD_TAPE = " Breathless, whispered, saying goodbye."

def spoken(row):
    text = plain(row['text'])
    if not row['tag']:
        return text
    tag, where = row['tag']
    cut = max(text.rfind(m, 0, -2) for m in '.?!')
    return f'{text[:cut+1]} <{tag}>{text[cut+1:]}' if where == 'mid' and cut > 0 else f'<{tag}> {text}'

def prompt_text(tok, row):
    mood = MOOD_TAPE if row['text'] == 'Teo. Mara. Wake up.' else MOOD[row['level']]
    return tok.decode([SOH, BOS]) + f'<description="{VOICE[row["speaker"]]}{mood}"> {spoken(row)}' + tok.decode([EOT, EOH, SOA, SOS])

def cap(row):  # enough audio tokens for the text, not 12 seconds of silence
    return int((len(row['text'].split()) * .45 + 2.8 + (1.5 if row['tag'] else 0)) * 84)

