"""
Build a curated air-quality Parquet from the OpenAQ open-data S3 archive.

This script is the third loader path documented in the README — it
downloads real OpenAQ measurements for the curated stations in
src/data/locations.ts and writes a single Parquet file you can host on a
CDN (or commit to the example) and load via DuckDB's `read_parquet`.

It uses DuckDB itself (Python bindings) as the workhorse, so the schema
matches what the WASM loader produces.

Usage:
    uv run scripts/build_openaq_dataset.py --out air_quality.parquet --months 12

Notes:
  - The OpenAQ bucket is partitioned by location_id/year/month with one
    .csv.gz file per day. We let DuckDB glob those via httpfs.
  - The `--limit-stations` flag is handy for smoke tests.
  - Stations with no openaqLocationId in locations.ts are skipped.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from datetime import date, datetime, timedelta
from pathlib import Path

try:
    import duckdb
except ImportError:
    sys.stderr.write(
        "duckdb is required. Install with `uv add duckdb` or `pip install duckdb`.\n"
    )
    sys.exit(1)

LOCATIONS_TS = Path(__file__).resolve().parent.parent / "src/data/locations.ts"


def parse_locations_ts() -> list[dict]:
    """Extract STATIONS array from locations.ts.

    The file is hand-edited TypeScript, not JSON, so we use a forgiving
    regex parser that pulls out each station literal. Good enough for
    the curated list we maintain.
    """
    text = LOCATIONS_TS.read_text()
    block = re.search(
        r"export const STATIONS:\s*readonly Station\[\]\s*=\s*\[(.*?)\];",
        text,
        re.DOTALL,
    )
    if not block:
        raise RuntimeError("Could not find STATIONS in locations.ts")
    body = block.group(1)
    out: list[dict] = []
    for entry in re.finditer(r"\{(.*?)\}", body, re.DOTALL):
        d: dict = {}
        for kv in re.finditer(
            r"(\w+)\s*:\s*(\[[^\]]*\]|'[^']*'|-?\d+\.?\d*)", entry.group(1)
        ):
            key, raw = kv.group(1), kv.group(2).strip()
            if raw.startswith("'"):
                d[key] = raw[1:-1]
            elif raw.startswith("["):
                d[key] = [int(x) for x in re.findall(r"-?\d+", raw)]
            else:
                d[key] = float(raw) if "." in raw else int(raw)
        out.append(d)
    return out


def month_range(months: int) -> list[tuple[int, int]]:
    today = date.today()
    out: list[tuple[int, int]] = []
    for i in range(months):
        d = (today.replace(day=1) - timedelta(days=1)) if i else today
        d = d.replace(day=1)
        for _ in range(i):
            d = (d - timedelta(days=1)).replace(day=1)
        out.append((d.year, d.month))
    return list(reversed(out))


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--out", default="air_quality.parquet", help="Output parquet path"
    )
    parser.add_argument(
        "--months", type=int, default=12, help="Months of history to pull"
    )
    parser.add_argument(
        "--limit-stations",
        type=int,
        default=None,
        help="Cap stations (smoke test)",
    )
    args = parser.parse_args()

    stations = parse_locations_ts()
    stations = [s for s in stations if "openaqLocationId" in s]
    if args.limit_stations:
        stations = stations[: args.limit_stations]
    if not stations:
        sys.stderr.write(
            "No stations have openaqLocationId set in locations.ts. Edit the file and add IDs.\n"
        )
        return 1

    print(f"Pulling {args.months} months of OpenAQ data for {len(stations)} stations…")
    con = duckdb.connect()
    con.execute("INSTALL httpfs; LOAD httpfs;")
    con.execute(
        """
        CREATE TABLE measurements (
            station_id INTEGER,
            station_name VARCHAR,
            city VARCHAR,
            country VARCHAR,
            region VARCHAR,
            longitude DOUBLE,
            latitude DOUBLE,
            ts TIMESTAMP,
            pollutant VARCHAR,
            unit VARCHAR,
            value DOUBLE
        );
        """
    )

    months = month_range(args.months)

    for s in stations:
        oid = s["openaqLocationId"]
        urls = []
        for year, month in months:
            urls.append(
                f"https://openaq-data-archive.s3.amazonaws.com/records/csv.gz/locationid={oid}/year={year}/month={month:02d}/*.csv.gz"
            )
        url_list = ", ".join(f"'{u}'" for u in urls)
        try:
            con.execute(
                f"""
                INSERT INTO measurements
                SELECT
                    {s['id']} AS station_id,
                    '{s['name'].replace("'", "''")}' AS station_name,
                    '{s['city'].replace("'", "''")}' AS city,
                    '{s['country']}' AS country,
                    '{s['region']}' AS region,
                    {s['lon']} AS longitude,
                    {s['lat']} AS latitude,
                    datetime::TIMESTAMP AS ts,
                    parameter AS pollutant,
                    units AS unit,
                    value::DOUBLE AS value
                FROM read_csv([{url_list}],
                              union_by_name=true,
                              ignore_errors=true,
                              header=true);
                """
            )
            n = con.execute(
                f"SELECT count(*) FROM measurements WHERE station_id = {s['id']}"
            ).fetchone()[0]
            print(f"  {s['name']:<30} {n:>10,} rows")
        except Exception as e:  # noqa: BLE001
            print(f"  {s['name']:<30} FAILED: {e}")

    out_path = Path(args.out)
    con.execute(
        f"COPY measurements TO '{out_path}' (FORMAT PARQUET, COMPRESSION ZSTD);"
    )
    total = con.execute("SELECT count(*) FROM measurements").fetchone()[0]
    print(f"\nWrote {out_path} — {total:,} rows")
    return 0


if __name__ == "__main__":
    sys.exit(main())
