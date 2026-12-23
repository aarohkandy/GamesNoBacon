#!/bin/bash
# llama.cpp (official repo, MIT) preallocates its cache, unlike transformers on CPU. Build and convert Maya1.
set -ex
cd $HOME/gamesnobacon-voices
W=/run/gamesnobacon-voices; export HF_HOME=$W/hf TMPDIR=$W/tmp PIP_NO_CACHE_DIR=1
# Official release binaries (no compiler on this box) plus the matching source tree for the converter.
TAG=b13638
curl -fsSL -o $W/llama.tar.gz https://github.com/ggml-org/llama.cpp/releases/download/$TAG/llama-$TAG-bin-ubuntu-x64.tar.gz
echo "62c807f09f4450e346cbd288115e13950ff49f4ff8ad6bf86650ed4eb7aa09e4  $W/llama.tar.gz" | sha256sum -c
rm -rf llama-bin; mkdir -p llama-bin; tar xzf $W/llama.tar.gz -C llama-bin
rm -rf llama.cpp; git clone -q --depth 1 --branch $TAG https://github.com/ggml-org/llama.cpp
venv-main/bin/pip install -q ./llama.cpp/gguf-py sentencepiece
SNAP=$(ls -d $W/hf/hub/models--maya-research--maya1/snapshots/*/ | head -1)
venv-main/bin/python llama.cpp/convert_hf_to_gguf.py $SNAP --outtype q8_0 --outfile $W/maya1-q8.gguf > logs/llama-convert.log 2>&1
echo LLAMA_READY
