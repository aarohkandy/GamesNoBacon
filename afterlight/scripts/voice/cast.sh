#!/bin/bash
# The owner's casting: Maya1 (llama.cpp) and Qwen3 renders, judges and picker side by side. Restart-safe: finished takes are skipped.
cd $HOME/gamesnobacon-voices
export OMP_WAIT_POLICY=PASSIVE HF_HOME=/run/gamesnobacon-voices/hf TMPDIR=/run/gamesnobacon-voices/tmp PIP_NO_CACHE_DIR=1
W=/run/gamesnobacon-voices; M=venv-main/bin/python
B=$(dirname $(find $PWD/llama-bin -name llama-server))
SLOTS=${SLOTS:-32}
rm -rf $W/claims
OMP_NUM_THREADS=8 $M prepare.py || exit 1
# Cores 0-39 are ours: four servers of eight pinned threads, the last eight cores for the python side.
NS=${NS:-4}
for s in $(seq 0 $((NS-1))); do
  LD_LIBRARY_PATH=$B taskset -c $((8*s))-$((8*s+7)) $B/llama-server -m $W/maya1-q8.gguf --host 127.0.0.1 --port $((8091+s)) --metrics \
    --override-kv tokenizer.ggml.eos_token_id=int:128258 -np $SLOTS -c $((SLOTS*2048)) -t 8 -tb 8 --no-webui > logs/llama-server-$s.log 2>&1 &
done
for i in 0 1 2; do OMP_NUM_THREADS=2 nice -n 10 $M full.py qwen3 6 > logs/full-qwen-$i.log 2>&1 & done
for i in $(seq 0 4); do OMP_NUM_THREADS=2 nice -n 5 $M judge.py > logs/judge-$i.log 2>&1 & done
OMP_NUM_THREADS=2 $M picker.py > logs/picker.log 2>&1 &
for s in $(seq 0 $((NS-1))); do until curl -sf http://127.0.0.1:$((8091+s))/health >/dev/null; do sleep 2; done; done
echo SERVERS_UP
pids=()
for s in $(seq 0 $((NS-1))); do OMP_NUM_THREADS=2 $M maya_llama.py $((8091+s)) $SLOTS ${TAKES:-4} $s $NS >> logs/maya-llama-$s.log 2>&1 & pids+=($!); done
wait "${pids[@]}"
echo RENDER_DONE
for s in $(seq 0 $((NS-1))); do pkill -f "[p]ort $((8091+s)) "; done
wait
echo CAST_DONE
