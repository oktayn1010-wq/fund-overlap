"""Shared chart helpers: saving a chart with its source line, and drawing a heatmap."""
import matplotlib

matplotlib.use("Agg")  # save charts to files without opening a window
import matplotlib.pyplot as plt

from config import CHART_COLOURS, CHART_DPI, CHARTS_DIR

plt.rcParams.update({
    "font.family": "sans-serif",
    "font.size": 10,
    "axes.titlesize": 12,
    "axes.titleweight": "bold",
    "axes.spines.top": False,
    "axes.spines.right": False,
    "axes.prop_cycle": matplotlib.cycler(color=CHART_COLOURS),
})


def save_chart(fig, file_name, source):
    fig.text(0.01, 0.01, f"Source: {source}", fontsize=8, color="grey")
    fig.tight_layout(rect=(0, 0.03, 1, 1))
    CHARTS_DIR.mkdir(parents=True, exist_ok=True)
    fig.savefig(CHARTS_DIR / file_name, dpi=CHART_DPI)
    plt.close(fig)


def plot_heatmap(matrix, title, file_name, source, as_percent=True):
    fig, ax = plt.subplots(figsize=(7, 6))
    lowest_value = min(0, matrix.values.min())  # correlations can be negative
    image = ax.imshow(matrix.values, cmap="Blues", vmin=lowest_value, vmax=1)
    ax.set_xticks(range(len(matrix.columns)), matrix.columns, rotation=45, ha="right")
    ax.set_yticks(range(len(matrix.index)), matrix.index)

    for row in range(len(matrix.index)):
        for column in range(len(matrix.columns)):
            value = matrix.iloc[row, column]
            label = f"{value:.0%}" if as_percent else f"{value:.2f}"
            text_colour = "white" if value > 0.6 else "black"
            ax.text(column, row, label, ha="center", va="center", color=text_colour, fontsize=9)

    ax.set_title(title)
    fig.colorbar(image, ax=ax, shrink=0.8)
    save_chart(fig, file_name, source)
