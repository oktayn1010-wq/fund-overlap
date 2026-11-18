"""Groups funds by how their monthly returns move, using k-means clustering, and draws the groups."""
import matplotlib.pyplot as plt
import pandas as pd
from sklearn.cluster import KMeans
from sklearn.decomposition import PCA
from sklearn.metrics import silhouette_score

from charts import save_chart
from config import (CLUSTER_FUND_TICKERS, MAIN_FUNDS, MIN_MONTHS_FOR_CLUSTERING, RANDOM_SEED,
                    TABLES_DIR)
from prices import load_price_table


def returns_by_fund(price_table, min_months):
    """One row per fund, one column per month, over a window every kept fund covers."""
    monthly_returns = price_table.pct_change(fill_method=None)
    months_available = monthly_returns.notna().sum()
    too_short = months_available[months_available < min_months].index.tolist()
    if too_short:
        print(f"Left out (fewer than {min_months} months): {too_short}")

    kept = monthly_returns.drop(columns=too_short).dropna()
    print(f"Clustering {kept.shape[1]} funds over {len(kept)} months")
    return kept.T


def standardise_each_fund(returns_table):
    """Give every fund's return series a mean of 0 and a standard deviation of 1.

    This is done along each row (fund), not each column (month), so that the
    distance between two funds depends on how closely they move together.
    """
    row_means = returns_table.mean(axis=1)
    row_stds = returns_table.std(axis=1)
    return returns_table.sub(row_means, axis=0).div(row_stds, axis=0)


def silhouette_by_k(standardised, cluster_counts):
    scores = {}
    for cluster_count in cluster_counts:
        model = KMeans(n_clusters=cluster_count, n_init=10, random_state=RANDOM_SEED)
        labels = model.fit_predict(standardised)
        scores[cluster_count] = silhouette_score(standardised, labels)
    return pd.Series(scores, name="silhouette")


def plot_clusters(standardised, labels, highlighted_funds, file_name):
    positions = PCA(n_components=2, random_state=RANDOM_SEED).fit_transform(standardised)
    fig, ax = plt.subplots(figsize=(8, 6))
    scatter = ax.scatter(positions[:, 0], positions[:, 1], c=labels, cmap="tab10", s=40)

    # Only the main funds are labelled; with ~30 funds, labelling all of them turns into a smudge.
    # outputs/tables/fund_clusters.csv lists every fund's cluster.
    for fund, (x, y) in zip(standardised.index, positions):
        if fund in highlighted_funds:
            ax.annotate(fund, (x, y), fontsize=9, fontweight="bold",
                        xytext=(4, 4), textcoords="offset points")

    ax.set_xlabel("Main pattern in returns (PCA 1)")
    ax.set_ylabel("Second pattern (PCA 2)")
    ax.set_title("Funds grouped by how their monthly returns move (main funds labelled)")
    ax.legend(*scatter.legend_elements(), title="Cluster", frameon=False)
    save_chart(fig, file_name, source="Fund prices; k-means clustering; author's calculations")


if __name__ == "__main__":
    all_funds = MAIN_FUNDS + list(CLUSTER_FUND_TICKERS)
    returns_table = returns_by_fund(load_price_table(all_funds), MIN_MONTHS_FOR_CLUSTERING)
    standardised = standardise_each_fund(returns_table)

    largest_k = min(8, len(standardised) - 1)  # silhouette needs fewer clusters than funds
    scores = silhouette_by_k(standardised, range(2, largest_k + 1))
    best_k = scores.idxmax()
    print(scores.round(3).to_string())
    print(f"Best number of clusters: {best_k}")

    model = KMeans(n_clusters=best_k, n_init=10, random_state=RANDOM_SEED)
    labels = model.fit_predict(standardised)
    clusters = pd.Series(labels, index=standardised.index, name="cluster").sort_values()

    TABLES_DIR.mkdir(parents=True, exist_ok=True)
    clusters.to_csv(TABLES_DIR / "fund_clusters.csv", index_label="fund")
    print(clusters.to_string())
    print("\nWhere the six main funds landed:")
    print(clusters.reindex(MAIN_FUNDS).to_string())

    plot_clusters(standardised, labels, MAIN_FUNDS, "fund_clusters.png")
