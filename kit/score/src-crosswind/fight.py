"""What the three fight pieces share. Each piece is one fixed form played by three line-ups of the band:
quiet, contact, last. Same bars and tempo, so the player can cross-fade between them mid-phrase."""

# quiet and last carry nothing above this (footstep clicks live at 2-5 kHz); contact has that band pulled down
LAYER = {
    'quiet': dict(lufs=-26, ceiling=1400, bitrate='64k'),
    'contact': dict(lufs=-18, carve=10, bitrate='96k'),
    'last': dict(lufs=-23, ceiling=1900, bitrate='64k'),
}


def spans(chords, most=2):
    """[(first bar, bars, chord)]: held parts change when the harmony does, never across it."""
    out = []
    for i, sym in enumerate(chords):
        if out and out[-1][2] == sym and out[-1][1] < most:
            out[-1][1] += 1
        else:
            out.append([i, 1, sym])
    return out


def pieces(prefix, build):
    out = {}
    for layer, how in LAYER.items():
        def run(layer=layer, how=how, stem=prefix + layer):
            build(layer).done(stem, rt=2.0, **how)
        out[prefix + layer] = run
    return out
