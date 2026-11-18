"""Reads each manager's holdings file and cleans it into one shared format (ISIN, name, weight, sector, country)."""
import pandas as pd

from config import (CLEAN_DIR, COUNTRY_NAMES, HOLDINGS_FILES, MAIN_FUNDS, NON_EQUITY_SECTORS,
                    RAW_HOLDINGS_DIR, SAME_COMPANY_ISINS, SECTOR_NAMES)

CLEAN_COLUMNS = ["isin", "name", "weight", "sector", "country"]


def read_raw_holdings(file_name, skip_rows):
    path = RAW_HOLDINGS_DIR / file_name
    if path.suffix in (".xlsx", ".xls"):
        return pd.read_excel(path, skiprows=skip_rows)
    return pd.read_csv(path, skiprows=skip_rows)


def standardise_labels(labels, label_map, label_type):
    unknown = sorted(set(labels.dropna()) - set(label_map))
    if unknown:
        print(f"{label_type} labels not in the map (kept as they are): {unknown}")
    return labels.map(lambda label: label_map.get(label, label))


def fill_missing_isins(holdings):
    """Look up ISINs by company name in a hand-made file, for providers that leave them out."""
    name_map_path = CLEAN_DIR / "name_map.csv"
    if not name_map_path.exists():
        return holdings
    name_to_isin = pd.read_csv(name_map_path).set_index("name")["isin"]
    holdings["isin"] = holdings["isin"].fillna(holdings["name"].map(name_to_isin))
    return holdings


def clean_holdings(raw, column_map, weight_in_percent):
    holdings = raw.rename(columns=column_map).reindex(columns=CLEAN_COLUMNS)
    empty_columns = [column for column in CLEAN_COLUMNS if holdings[column].isna().all()]
    if empty_columns:
        print(f"Columns with no data (check the column map): {empty_columns}")

    holdings["weight"] = pd.to_numeric(holdings["weight"], errors="coerce")
    if weight_in_percent:
        holdings["weight"] = holdings["weight"] / 100

    holdings = fill_missing_isins(holdings)
    is_company = holdings["isin"].notna() & ~holdings["sector"].isin(NON_EQUITY_SECTORS)
    dropped = holdings[~is_company]
    if not dropped.empty:
        print(f"Dropped {len(dropped)} rows with no ISIN or a non-company sector, "
              f"weight {dropped['weight'].sum():.2%}. Check these are cash or futures:")
        print(dropped[["name", "weight"]].head(10).to_string(index=False))
    holdings = holdings[is_company].copy()

    holdings["isin"] = holdings["isin"].str.strip().replace(SAME_COMPANY_ISINS)
    holdings["sector"] = standardise_labels(holdings["sector"], SECTOR_NAMES, "Sector")
    holdings["country"] = standardise_labels(holdings["country"], COUNTRY_NAMES, "Country")

    # Share classes of one company now share an ISIN, so add their weights together.
    holdings = (holdings.groupby("isin", as_index=False)
                .agg(name=("name", "first"), weight=("weight", "sum"),
                     sector=("sector", "first"), country=("country", "first")))

    holdings["weight"] = holdings["weight"] / holdings["weight"].sum()
    return holdings.sort_values("weight", ascending=False).reset_index(drop=True)


def save_clean_holdings(holdings, fund):
    CLEAN_DIR.mkdir(parents=True, exist_ok=True)
    holdings.to_csv(CLEAN_DIR / f"holdings_{fund}.csv", index=False)


def load_clean_holdings(fund):
    return pd.read_csv(CLEAN_DIR / f"holdings_{fund}.csv")


def load_all_clean_holdings(funds=MAIN_FUNDS):
    return {fund: load_clean_holdings(fund) for fund in funds}


def describe_holdings(holdings, top_n=10):
    top = holdings.nlargest(top_n, "weight")
    print(top[["name", "weight", "sector", "country"]].to_string(index=False))
    print(f"Holdings: {len(holdings)}  "
          f"Weights add up to: {holdings['weight'].sum():.4f}  "
          f"Top {top_n} share: {top['weight'].sum():.1%}")


if __name__ == "__main__":
    # The trackers are cleaned from the provider files. The active funds' clean files are
    # typed up by hand from their annual reports, in the same five-column format.
    for fund, details in HOLDINGS_FILES.items():
        print(f"\n{fund}")
        raw = read_raw_holdings(details["file"], details["skip_rows"])
        holdings = clean_holdings(raw, details["columns"], details["weight_in_percent"])
        save_clean_holdings(holdings, fund)
        describe_holdings(holdings)
