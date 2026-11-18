"""Tests whether a simple model can forecast market returns better than the long run average, out of sample."""
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestRegressor
from sklearn.model_selection import TimeSeriesSplit

from config import CLEAN_DIR, RANDOM_SEED, TABLES_DIR

NUM_SPLITS = 10


def load_market_history():
    """Monthly US market data with a long history, e.g. built from Robert Shiller's
    public data set. Columns: date, total_return_index, cape."""
    history = pd.read_csv(CLEAN_DIR / "sp500_monthly.csv", index_col="date", parse_dates=True)
    return history.sort_index()


def build_features_and_target(history):
    """Each row is a month end. Features only use information known by that date."""
    index_level = history["total_return_index"]
    table = pd.DataFrame(index=history.index)

    # 12-month return skipping the latest month, the usual momentum measure.
    table["momentum_12_1"] = index_level.shift(1) / index_level.shift(12) - 1
    # CAPE is lagged a month because the earnings behind it are published late.
    table["cape"] = history["cape"].shift(1)
    table["next_month_return"] = index_level.shift(-1) / index_level - 1
    return table.dropna()


def out_of_sample_r_squared(actual, model_forecast, average_forecast):
    """Above 0: the model beat the historical average. Below 0: it did worse."""
    model_errors = ((actual - model_forecast) ** 2).sum()
    average_errors = ((actual - average_forecast) ** 2).sum()
    return 1 - model_errors / average_errors


def walk_forward_forecasts(features, target, num_splits):
    """Train only on the past, test on the next block of months, then move forward."""
    splitter = TimeSeriesSplit(n_splits=num_splits)
    forecasts = []

    for train_rows, test_rows in splitter.split(features):
        model = RandomForestRegressor(n_estimators=300, max_depth=3, min_samples_leaf=20,
                                      random_state=RANDOM_SEED)
        model.fit(features.iloc[train_rows], target.iloc[train_rows])

        forecasts.append(pd.DataFrame({
            "actual": target.iloc[test_rows],
            "random_forest": model.predict(features.iloc[test_rows]),
            "historical_average": target.iloc[train_rows].mean(),
        }))
    return pd.concat(forecasts)


if __name__ == "__main__":
    table = build_features_and_target(load_market_history())
    features = table[["momentum_12_1", "cape"]]
    target = table["next_month_return"]
    print(f"Months: {len(table)} ({table.index.min():%b %Y} to {table.index.max():%b %Y})")

    forecasts = walk_forward_forecasts(features, target, NUM_SPLITS)
    r_squared = out_of_sample_r_squared(forecasts["actual"], forecasts["random_forest"],
                                        forecasts["historical_average"])

    TABLES_DIR.mkdir(parents=True, exist_ok=True)
    forecasts.to_csv(TABLES_DIR / "return_forecasts.csv", index_label="date")
    print(f"Months forecast: {len(forecasts)}")
    print(f"Out-of-sample R squared vs the historical average: {r_squared:.4f}")
    print("Random forest beat the average" if r_squared > 0 else
          "The historical average was the better forecast")
    print(f"Hit rate on direction: "
          f"{(np.sign(forecasts['random_forest']) == np.sign(forecasts['actual'])).mean():.1%}")
