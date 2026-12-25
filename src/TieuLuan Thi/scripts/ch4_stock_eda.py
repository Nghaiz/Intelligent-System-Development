"""Khảo sát chuỗi giá VN30 cho Chương 4: giá kèm SMA50 và khối lượng, ACF, PACF và kiểm định ADF của FPT.

Dùng đúng tệp giá của thực nghiệm (loại phiên khối lượng 0). Chạy một luồng CPU, không dùng GPU.
"""
import json
import os
import sys
from pathlib import Path

for _k in ("OPENBLAS_NUM_THREADS", "OMP_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ[_k] = "1"

import numpy as np  # noqa: E402
import pandas as pd  # noqa: E402
from statsmodels.graphics.tsaplots import plot_acf, plot_pacf  # noqa: E402
from statsmodels.tsa.stattools import acf, adfuller, pacf  # noqa: E402

HERE = Path(__file__).resolve().parent
SRC = HERE.parents[1]
sys.path.insert(0, str(SRC / "TieuLuan Final"))
from tlf.ch4_data import PRICE_CSV, TICKERS  # noqa: E402
from tlf.plot_style import C, plt  # noqa: E402

FIGS = SRC.parent / "Report" / "TieuLuan Thi" / "figures"
METRICS = HERE.parent / "outputs" / "metrics"
SMA_DAYS = 50
LAGS_PRICE, LAGS_RET = 60, 30
plt.rcParams.update({"font.size": 10.5, "axes.titlesize": 11, "axes.labelsize": 10.5, "xtick.labelsize": 9.5,
                     "ytick.labelsize": 9.5, "legend.fontsize": 9.5})


def save(fig, name):
    fig.savefig(FIGS / f"{name}.pdf")
    plt.close(fig)
    print("->", name)


def prices():
    raw = pd.read_csv(PRICE_CSV, parse_dates=["Date"])
    return {t: raw[(raw.Ticker == t) & (raw.Volume > 0)].set_index("Date").sort_index() for t in TICKERS}


def fig_price(frames):
    """Hàng trên là giá và SMA50, hàng dưới là khối lượng trung vị theo tháng của cùng mã."""
    fig, axes = plt.subplots(2, 4, figsize=(6.9, 2.75), sharex=True, gridspec_kw={"height_ratios": [3, 1.1]})
    colors = (C["blue"], C["green"], C["orange"], C["purple"])
    ticks = pd.to_datetime(["2014-01-01", "2020-01-01", "2026-01-01"])
    for (top, low), (t, d), color in zip(axes.T, frames.items(), colors):
        top.plot(d.index, d.Close / 1000, color=color, lw=1.1)
        top.plot(d.index, d.Close.rolling(SMA_DAYS).mean() / 1000, color="black", lw=0.8)
        top.set_title(t)
        monthly = d.Volume.resample("MS").median() / 1e6
        low.bar(monthly.index, monthly, width=31, color=color, alpha=0.7, lw=0)
        low.set_xticks(ticks, ["2014", "2020", "2026"])
        low.set_ylim(0, None)
    axes[0, 0].set_ylabel("Giá\n(nghìn đồng)")
    axes[1, 0].set_ylabel("KL\n(triệu)")
    fig.align_ylabels(axes[:, 0])
    fig.tight_layout(w_pad=0.5, h_pad=0.4)
    save(fig, "ch4_stock_price")


def fig_acf(close, ret):
    fig, axes = plt.subplots(1, 3, figsize=(6.9, 2.1))
    thin = {"vlines_kwargs": {"linewidths": 0.9}, "markersize": 2}
    plot_acf(close, lags=LAGS_PRICE, ax=axes[0], title="ACF của giá", **thin)
    plot_acf(ret, lags=LAGS_RET, ax=axes[1], title="ACF của lợi suất", zero=False, **thin)
    plot_pacf(ret, lags=LAGS_RET, ax=axes[2], title="PACF của lợi suất", zero=False, method="ywm", **thin)
    axes[0].set_ylim(-0.1, 1.08)
    for ax in axes[1:]:
        ax.set_ylim(-0.08, 0.08)
    for ax in axes:
        ax.set_xlabel("Độ trễ (phiên)")
    fig.tight_layout(w_pad=0.8)
    save(fig, "ch4_acf_pacf")


def main():
    frames = prices()
    fpt = frames["FPT"]
    ret = np.log(fpt.Close).diff().dropna()
    fig_price(frames)
    fig_acf(fpt.Close, ret)
    pr, rt = (adfuller(x, autolag="AIC", result_object=False) for x in (fpt.Close, ret))
    a, p = acf(ret, nlags=LAGS_RET)[1:], pacf(ret, nlags=LAGS_RET, method="ywm")[1:]
    band = 1.96 / np.sqrt(len(ret))
    out = {"n": len(fpt), "start": f"{fpt.index[0]:%Y-%m-%d}", "end": f"{fpt.index[-1]:%Y-%m-%d}",
           "adf_price": float(pr[0]), "adf_price_p": float(pr[1]), "adf_price_lag": int(pr[2]), "crit5": float(pr[4]["5%"]),
           "adf_ret": float(rt[0]), "adf_ret_p": float(rt[1]), "adf_ret_lag": int(rt[2]),
           "acf_price_60": float(acf(fpt.Close, nlags=LAGS_PRICE)[-1]), "band": float(band),
           "acf1": float(a[0]), "acf_max": float(np.abs(a).max()), "pacf_max": float(np.abs(p).max()),
           "pacf_max_lag": int(np.abs(p).argmax() + 1), "pacf_out": int((np.abs(p) > band).sum()),
           "growth": {t: float(d.Close.iloc[-1] / d.Close.iloc[0]) for t, d in frames.items()},
           "peak": {t: f"{d.Close.idxmax():%Y-%m}" for t, d in frames.items()},
           "vol_first": {t: float(d.Volume.iloc[:250].median() / 1e6) for t, d in frames.items()},
           "vol_last": {t: float(d.Volume.iloc[-250:].median() / 1e6) for t, d in frames.items()}}
    (METRICS / "ch4_adf.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(out, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
