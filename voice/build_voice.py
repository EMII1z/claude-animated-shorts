# Builds voice/voice.wav (48 kHz mono 16-bit) + voice/words.json from the Fish Audio chunks.
# Each chunk is sped up slightly (atempo) and laid on one timeline with short gaps.
import json, os, re, subprocess
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
SR = 48000
TEMPO = 1.09
TOTAL = 60.0

CHUNKS = [
    ("Mil novecientos treinta y dos. Campion, Australia. El ejército australiano le declara la guerra... ¡a unos pájaros! Y pierde.", 0.40),
    ("La cosa empieza en serio: dos soldados, dos ametralladoras Lewis y diez mil balas. Del otro lado: veinte mil emús que se comen la cosecha de trigo. Parece una masacre.", 0.40),
    ("Pero el emú corre a cincuenta kilómetros por hora, y cuando suena el primer disparo, se reparte en todas direcciones. Las balas se acaban. Los pájaros, no. El primer día: doce emús. ¡Doce!", 0.45),
    ("¿Y si ponemos la ametralladora sobre un camión? Genial... salvo que el camión no alcanza al emú, y el tirador no consigue apuntar. En seis días: dos mil quinientas balas para cincuenta aves. La ametralladora se encasquilla más que el enemigo.", 0.35),
    ("El ejército se retira. Los emús celebran. El mayor Meredith lo intenta una vez más y lo remata: novecientos ochenta y seis emús con nueve mil ochocientos sesenta disparos. Diez balas por pájaro.", 0.40),
    ("Los granjeros recibieron la lección: mejor una cerca alta y una recompensa.", 0.40),
    ("Y así terminó la Guerra del Emú: un ejército con ametralladoras, derrotado por aves que no pueden volar. Eso sí: correr, corren muchísimo.", 0.40),
]


def read_wav(path):
    raw = open(path, "rb").read()
    i = raw.find(b"data")
    x = np.frombuffer(raw[i + 8:], dtype="<i2").astype(np.float64) / 32768.0
    return x


def write_wav(path, x):
    y = np.clip(x, -1, 1)
    pcm = (y * 32767).astype("<i2").tobytes()
    hdr = b"RIFF" + (36 + len(pcm)).to_bytes(4, "little") + b"WAVEfmt " + (16).to_bytes(4, "little") + \
        (1).to_bytes(2, "little") + (1).to_bytes(2, "little") + SR.to_bytes(4, "little") + (SR * 2).to_bytes(4, "little") + \
        (2).to_bytes(2, "little") + (16).to_bytes(2, "little") + b"data" + len(pcm).to_bytes(4, "little")
    open(path, "wb").write(hdr + pcm)


def split_words(text):
    toks = text.split()
    out = []
    for t in toks:
        core = re.sub(r"[^\wáéíóúüñÁÉÍÓÚÜÑ]", "", t)
        w = len(core) + 1.5
        if re.search(r"[,;:]", t):
            w += 2.2
        if re.search(r"\.\.\.", t):
            w += 3.0
        if re.search(r"[.?!]", t):
            w += 3.2
        out.append((core, t, w))
    return out


def main():
    N = int(TOTAL * SR)
    voice = np.zeros(N)
    words = []
    meta = []
    t = None
    for i, (text, gap) in enumerate(CHUNKS, 1):
        src = os.path.join(HERE, "chunks", f"c{i}.wav")
        dst = os.path.join(HERE, "chunks", f"c{i}_fast.wav")
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", src, "-af", f"atempo={TEMPO}", "-ac", "1", "-ar", str(SR), "-c:a", "pcm_s16le", dst], check=True)
        x = read_wav(dst)
        t0 = gap if t is None else t + gap
        s0 = int(round(t0 * SR))
        voice[s0:s0 + len(x)] += x[: max(0, N - s0)]
        d = len(x) / SR
        # word timings: proportional to weighted length, 60 ms lead-in / 80 ms tail gutter
        ws = split_words(text)
        tot = sum(w for _, _, w in ws)
        cur = t0 + 0.05
        span = d - 0.10
        for core, raw, w in ws:
            wd = span * w / tot
            if core:
                words.append({"w": core, "raw": raw, "s": round(cur, 3), "e": round(cur + wd, 3), "chunk": i})
            cur += wd
        meta.append({"chunk": i, "start": round(t0, 3), "end": round(t0 + d, 3), "text": text})
        t = t0 + d
    # small fade out at the end of the voice
    peak = np.abs(voice).max()
    voice = voice * (0.89 / max(peak, 1e-6))
    write_wav(os.path.join(HERE, "voice.wav"), voice)
    json.dump(words, open(os.path.join(HERE, "words.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    json.dump({"total": TOTAL, "chunks": meta, "words": words}, open(os.path.join(HERE, "timeline.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("voice end:", round(t, 2), "s; words:", len(words))
    for m in meta:
        print(f"c{m['chunk']}: {m['start']:6.2f} - {m['end']:6.2f}  ({m['end']-m['start']:.2f}s)  {m['text'][:50]}")
    # sentence starts inside chunks (for shot timing)
    for wd in words:
        if wd["raw"][-1] in ".?!…" or "..." in wd["raw"]:
            print(f"  {wd['s']:6.2f}  … {wd['raw']}")


if __name__ == "__main__":
    main()
