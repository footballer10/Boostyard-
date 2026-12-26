# Teaches the small network of src/bots/after.ts from the files written by tools/bots-learn.ts. Needs only numpy.
#   python3 tools/bots-learn.py src/bots/afternet.ts data1.bin data2.bin ...      (plannet.ts from files made with PLANS=1)
import sys, numpy as np
out, files = sys.argv[1], sys.argv[2:]
plan = 'plannet' in out
team = 'team' in out; plan = plan or 'teamplan' in out
N, A, B = (66 if plan else 59) if team else 43 if plan else 36, 32, 16
extra = 1 if team and not plan else 0        # the opponent's boost: only used with FOEBOOST=1, to see what it would bring
D = np.concatenate([np.fromfile(f, np.float32).reshape(-1, N + extra + 2) for f in files])
y, m = D[:, N + extra], D[:, N + extra + 1]
if extra and __import__('os').environ.get('FOEBOOST'): N += 1
X = D[:, :N]
test = (m.astype(int) % 7) == 0
print(len(X), 'touches, mean', y.mean(), 'spread', y.std())
mu, sd = X[~test].mean(0), X[~test].std(0) + 1e-6
Z = np.clip((X - mu) / sd, -8, 8)
Xt, yt, Xv, yv = Z[~test], y[~test], Z[test], y[test]
def r2(p, t): return 1 - ((p - t) ** 2).mean() / ((t - t.mean()) ** 2).mean()
w = np.linalg.lstsq(np.c_[Xt, np.ones(len(Xt))], yt, rcond=None)[0]
print('hand-made rating alone', np.corrcoef(X[test][:, 31], yv)[0, 1] ** 2, 'straight line fit', r2(np.c_[Xv, np.ones(len(Xv))] @ w, yv))
rng = np.random.default_rng(1)
act = lambda s: np.where(s > 0, s, 0.05 * s); dact = lambda s: np.where(s > 0, 1, 0.05)
def train(epochs, seed, wd=3e-3):
    rng = np.random.default_rng(seed)
    p = [rng.normal(0, (2 / N) ** .5, (N, A)), np.zeros(A), rng.normal(0, (2 / A) ** .5, (A, B)), np.zeros(B), rng.normal(0, .05, (B, 1)), np.zeros(1)]
    p = [q.astype(np.float32) for q in p]; M = [0 * q for q in p]; V = [0 * q for q in p]; avg = [q.copy() for q in p]; best = (-9, None); t = 0; bs = 512
    for ep in range(epochs):
        o = rng.permutation(len(Xt)); lr = 2e-3 * (0.5 + 0.5 * np.cos(np.pi * ep / epochs)) + 2e-5
        for i in range(0, len(o) - bs, bs):
            x, t1 = Xt[o[i:i + bs]], yt[o[i:i + bs], None]
            a = x @ p[0] + p[1]; ha = act(a); b = ha @ p[2] + p[3]; hb = act(b); e = (hb @ p[4] + p[5] - t1) * 2 / bs
            gb = (e @ p[4].T) * dact(b); ga = (gb @ p[2].T) * dact(a)
            G = [x.T @ ga, ga.sum(0), ha.T @ gb, gb.sum(0), hb.T @ e, e.sum(0)]; t += 1
            for k in range(6):
                M[k] = .9 * M[k] + .1 * G[k]; V[k] = .999 * V[k] + .001 * G[k] ** 2
                p[k] = p[k] - lr * (M[k] / (1 - .9 ** t) / (np.sqrt(V[k] / (1 - .999 ** t)) + 1e-8) + (wd * 10 * p[k] if k % 2 == 0 else 0))
                avg[k] = avg[k] * .998 + p[k] * .002
        f = lambda x: (act(act(x @ avg[0] + avg[1]) @ avg[2] + avg[3]) @ avg[4] + avg[5])[:, 0]
        s = r2(f(Xv), yv)
        if s > best[0]: best = (s, [q.copy() for q in avg])
    print('network', seed, 'explains', round(best[0], 4), 'last', round(s, 4), 'train', round(r2(f(Xt), yt), 4)); return best
b = max((train(int(__import__("os").environ.get("EPOCHS", "90")), s) for s in (1, 2)), key=lambda q: q[0])[1]
W1 = b[0] / sd[:, None]; b1 = b[1] - (mu / sd) @ b[0]
flat = np.concatenate([np.c_[b1, W1.T].ravel(), np.c_[b[3], b[2].T].ravel(), np.r_[b[5], b[4][:, 0]]])
open(out, 'w').write('// Made by tools/bots-learn.py. Do not edit by hand.\nexport const ' + ('T' if team else '') + ('PLAN' if plan else 'NET') + ' = new Float32Array([' + ','.join(f'{v:.3g}' for v in flat) + ']);\n')
