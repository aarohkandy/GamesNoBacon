"""Audition data: cast, six lines, direction. No real people: every voice is described, never cloned from a person."""
CAST = {
    'Mara': "Woman, 34, soft northern English accent. Low-mid pitch, dry and slightly husky from night work. Quiet, specific, understated; holds feeling back.",
    'Teo': "Young man, 27, soft northern English accent. Light baritone with a rough edge. Quick, restless, warm, wears his heart on his sleeve.",
    'Sil': "Woman, 35, northern English accent. Warm husky alto, weathered by wind on a boat. Sharp, wry, tender underneath.",
    'Mum': "Woman, 41, warm low northern English accent, a pump fitter. Direct, plain, intimate.",
    'Voss': "Woman, 58, educated British accent, received pronunciation. Deep, measured, precise. Tired authority with old guilt under it.",
    'Oda': "Woman, 48, plain northern English accent. Warm, earthy alto, a working pump fitter and a mother. Direct, affectionate, unshowy.",
}
# Reference passages (not game dialogue) so every model can hold one voice per character.
REFERENCE = {
    'Mara': "I do the late run, mostly. Parcels, returns, the odd summons. You learn which doors stick, and you don't knock twice unless you have to.",
    'Teo': "Right, so the number two pump's knocking again. I've had the cover off twice tonight, and I'm telling you, it's the bearing. It's always the bearing.",
    'Sil': "She's an old boat, and she complains, but she gets there. Mind the lemon tree on your way past. I've only just got it to fruit.",
    'Ines': "The figures are on the second page. I would ask you to read them before you decide what kind of person wrote them.",
    'Oda': "Come here and hold this torch for me. No, lower than that. There you are. See that little wheel? That's what keeps your feet dry.",
}
# id -> speaker, exact game line, delivery direction, chatterbox (exaggeration, cfg), maya text with rare tags
LINES = {
    'mara': ('Mara', 'Teo was eighteen when she died. We said we’d listen together.',
             "She is talking to her ex, close, in a small wheelhouse at night. Quiet and matter of fact to keep from crying. A breath before the first word, a small catch on 'died', then slower on the last sentence, almost to herself.",
             (.45, .35), "<exhale> Teo was eighteen when she died. We said we'd listen together."),
    'teo': ('Teo', 'We’re down to one start on the sump. Voss wants me to open Low Bell if it fails. Just like Mum.',
            "Over a radio to his sister from the pump room. Urgent, frightened and angry, talking fast, out of breath. He stops short before 'Just like Mum', and that comes out small and bitter.",
            (.7, .4), "We're down to one start on the sump. Voss wants me to open Low Bell if it fails. <exhale> Just like Mum."),
    'sil': ('Sil', 'The inquest said your mother did it alone. My father went to his grave believing that.',
            "Close beside her friend, stunned by what she has just read. Low and careful, a pause between the two sentences, hurt and anger surfacing on 'grave'.",
            (.5, .35), "The inquest said your mother did it alone. <sigh> My father went to his grave believing that."),
    'ines': ('Ines', 'She used to sleep on my sofa after a double. There’s a burn on the arm where she dropped her cigarette.',
             "Remembering a friend she sent to die. Very soft, slow, private, a fond half smile that turns to guilt. Pauses as the memory arrives.",
             (.45, .3), "She used to sleep on my sofa after a double. <exhale> There's a burn on the arm where she dropped her cigarette."),
    'oda': ('Oda', 'My children live down there.',
            "Refusing an order, face to face with her superior. Low, steady, shaking with held fury and fear. Each word placed; 'children' breaks very slightly.",
            (.6, .35), "My children live down there."),
    'tape': ('Oda', 'Teo. If you get the chance, be an awful swimmer.',
             "Her last words, alone, water rising, knowing she will drown. Close to a whisper, breathless from cold. A long pause after her son's name, then an old family joke said with a smile through tears.",
             (.65, .3), "Teo. <sigh> <whisper> If you get the chance, be an awful swimmer."),
}
TAKES = 4
def plain(text):
    return text.replace('’', "'")
