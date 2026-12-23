# name: source and cut. bvh=(100STYLE style, movement); cmu=(trial, start s, end s)
# len = loop length range in seconds; move = travel direction in body space (left = +X); curl = finger curl (L, R)
F, B, L, R = (0, 0, 1), (0, 0, -1), (1, 0, 0), (-1, 0, 0)
CLIPS = {
    # Afterlight
    "idle":        dict(bvh=("Neutral", "ID"), loop=True, len=(7, 10)),
    "idle_heavy":  dict(bvh=("Depressed", "ID"), loop=True, len=(6, 10)),
    "walk":        dict(bvh=("Neutral", "FW"), loop=True, len=(.9, 2.6), move=F),
    "walk_slow":   dict(bvh=("Depressed", "FW"), loop=True, len=(1.1, 3.2), move=F),
}
