import sys, numpy as np, librosa
from huggingface_hub import hf_hub_download
from safetensors.torch import load_file
sys.path.append('venv-cb/lib/python3.12/site-packages/chatterbox/models')
from voice_encoder import VoiceEncoder
ve = VoiceEncoder(); ve.load_state_dict(load_file(hf_hub_download('ResembleAI/chatterbox', 've.safetensors'))); ve.eval()
def emb(p):
    y, _ = librosa.load(p, sr=16000)
    e = ve.embeds_from_wavs([y], sample_rate=16000).mean(0)
    return e / np.linalg.norm(e)
