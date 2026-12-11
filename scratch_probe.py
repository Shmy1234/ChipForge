from chipforge.arraysim import ArrayConfig, simulate_network
from chipforge.costmodel import analytic_features, fit_cost_model, relative_errors
from chipforge.fixture import DEFAULT_BATCH, DEFAULT_DIMS, build_fixture
from chipforge.rng import make_rng

fx = build_fixture(make_rng(1234), DEFAULT_DIMS, DEFAULT_BATCH)
cfgs = [ArrayConfig(r, c, s) for r in (2, 4, 8) for c in (2, 4, 8) for s in (128, 256, 512)]
sim = [simulate_network(c, fx.model, fx.inputs) for c in cfgs]
feat = [analytic_features(c, fx.model, 8) for c in cfgs]
obs = [float(r.cycles) for r in sim]
m = fit_cost_model(feat, obs)
print(m)
e = relative_errors(m, feat, obs)
print(max(e), sum(e) / len(e))
rng = make_rng(1234)
idx = list(range(27))
rng.shuffle(idx)
tr, ho = idx[:9], idx[9:15]
m = fit_cost_model([feat[i] for i in tr], [obs[i] for i in tr])
print(m)
e = relative_errors(m, [feat[i] for i in ho], [obs[i] for i in ho])
print(max(e), sum(e) / len(e))
